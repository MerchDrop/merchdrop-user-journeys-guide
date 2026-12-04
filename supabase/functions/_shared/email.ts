import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SITE_URL } from "./auth.ts";

export const FROM_ADDRESS = Deno.env.get("ORDER_EMAIL_FROM") || "MerchDrop <noreply@merchdrop.live>";

export const escapeHtml = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]!));

export const formatMoney = (n: unknown, currency = "NGN") => {
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(Number(n) || 0);
  } catch {
    return `${currency} ${Number(n || 0).toFixed(2)}`;
  }
};

// deno-lint-ignore no-explicit-any
type Order = Record<string, any>;

export interface OutboxEmailParams {
  to: string;
  template: string;
  subject: string;
  html: string;
  dedupeKey?: string;
  relatedOrderId?: string | null;
}

interface OutboxRow {
  id: string;
  recipient: string;
  subject: string;
  html: string;
  attempts: number;
  max_attempts: number;
}

const BACKOFF_MINUTES = [2, 10, 30, 120, 360];

export async function deliverOutboxRow(sb: SupabaseClient, row: OutboxRow): Promise<boolean> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const nextAttempts = (row.attempts ?? 0) + 1;

  if (!apiKey) {
    const errMsg = "Missing RESEND_API_KEY";
    console.error("Outbox delivery skipped:", row.id, errMsg);
    const delayMin = BACKOFF_MINUTES[Math.min(nextAttempts - 1, BACKOFF_MINUTES.length - 1)];
    await sb
      .from("email_outbox")
      .update({
        status: "failed",
        attempts: nextAttempts,
        last_error: errMsg,
        next_attempt_at: new Date(Date.now() + delayMin * 60_000).toISOString(),
      })
      .eq("id", row.id);
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: [row.recipient],
        subject: row.subject,
        html: row.html,
      }),
    });

    if (res.ok) {
      let providerId: string | null = null;
      try {
        const body = await res.json();
        providerId = body?.id ?? null;
      } catch {
        // non-json ok
      }
      await sb
        .from("email_outbox")
        .update({
          status: "sent",
          attempts: nextAttempts,
          sent_at: new Date().toISOString(),
          provider_message_id: providerId,
          last_error: null,
        })
        .eq("id", row.id);
      return true;
    }

    const errText = `${res.status}: ${await res.text()}`.slice(0, 1000);
    console.error("Resend delivery failed", row.id, errText);
    const delayMin = BACKOFF_MINUTES[Math.min(nextAttempts - 1, BACKOFF_MINUTES.length - 1)];
    await sb
      .from("email_outbox")
      .update({
        status: "failed",
        attempts: nextAttempts,
        last_error: errText,
        next_attempt_at: new Date(Date.now() + delayMin * 60_000).toISOString(),
      })
      .eq("id", row.id);
    return false;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("Resend network error", row.id, errMsg);
    const delayMin = BACKOFF_MINUTES[Math.min(nextAttempts - 1, BACKOFF_MINUTES.length - 1)];
    await sb
      .from("email_outbox")
      .update({
        status: "failed",
        attempts: nextAttempts,
        last_error: errMsg.slice(0, 1000),
        next_attempt_at: new Date(Date.now() + delayMin * 60_000).toISOString(),
      })
      .eq("id", row.id);
    return false;
  }
}

/**
 * Queue an email in `email_outbox` (deduplicated by `dedupeKey`) and attempt immediate delivery.
 * Returns `queued` (true if queued or already deduped) and `sent` (true if immediately delivered).
 */
export async function enqueueEmail(
  sb: SupabaseClient,
  params: OutboxEmailParams,
): Promise<{ queued: boolean; sent: boolean; id?: string }> {
  const recipient = String(params.to ?? "").trim().toLowerCase();
  if (!recipient) return { queued: false, sent: false };

  if (params.dedupeKey) {
    const { data: existing } = await sb
      .from("email_outbox")
      .select("id, status")
      .eq("dedupe_key", params.dedupeKey)
      .maybeSingle();
    if (existing) {
      return { queued: true, sent: existing.status === "sent", id: existing.id };
    }
  }

  const { data: inserted, error } = await sb
    .from("email_outbox")
    .insert({
      recipient,
      template: params.template,
      subject: params.subject,
      html: params.html,
      dedupe_key: params.dedupeKey ?? null,
      related_order_id: params.relatedOrderId ?? null,
      status: "pending",
    })
    .select("id, recipient, subject, html, attempts, max_attempts")
    .single();

  if (error) {
    // Handle concurrent unique constraint race on dedupe_key
    if (params.dedupeKey && error.code === "23505") {
      return { queued: true, sent: false };
    }
    console.error("Failed to enqueue email:", params.template, error.message);
    return { queued: false, sent: false };
  }

  const sent = await deliverOutboxRow(sb, inserted as OutboxRow);
  return { queued: true, sent, id: inserted.id };
}

/** Convenience wrapper returning true if delivered immediately. Never throws. */
export async function enqueueAndSendEmail(sb: SupabaseClient, params: OutboxEmailParams): Promise<boolean> {
  try {
    const res = await enqueueEmail(sb, params);
    return res.sent;
  } catch (err) {
    console.error("enqueueAndSendEmail error:", err);
    return false;
  }
}

export async function processOutboxBatch(sb: SupabaseClient, limit = 50): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  const nowIso = new Date().toISOString();
  const { data: rows, error } = await sb
    .from("email_outbox")
    .select("id, recipient, subject, html, attempts, max_attempts")
    .in("status", ["pending", "failed"])
    .lte("next_attempt_at", nowIso)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error || !rows?.length) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows as OutboxRow[]) {
    if ((row.attempts ?? 0) >= (row.max_attempts ?? 5)) continue;
    const ok = await deliverOutboxRow(sb, row);
    if (ok) sent++;
    else failed++;
  }
  return { processed: rows.length, sent, failed };
}

export async function getAdminAlertEmails(sb: SupabaseClient): Promise<string[]> {
  const envEmail = Deno.env.get("ADMIN_ALERT_EMAIL")?.trim();
  if (envEmail) {
    return envEmail.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  }

  const { data: roles } = await sb
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin")
    .eq("status", "active");

  const ids = (roles ?? []).map((r) => r.user_id).filter(Boolean);
  if (!ids.length) return [];

  const { data: profiles } = await sb
    .from("profiles")
    .select("email")
    .in("id", ids);

  return [...new Set((profiles ?? []).map((p) => String(p.email ?? "").trim().toLowerCase()).filter(Boolean))];
}

// ---------------------------------------------------------------------------
// Branded HTML Templates
// ---------------------------------------------------------------------------

export function renderOrderEmailHtml(
  order: Order,
  items: Order[],
  opts: {
    heading: string;
    introHtml: string;
    buttonLabel?: string;
    buttonUrl: string;
  },
): string {
  const rows = items.map((i) => {
    const v = i.product_variant ?? {};
    const variant = [v.color, v.size].filter(Boolean).map(escapeHtml).join(" / ");
    return `<tr>
      <td style="padding:6px 0">${escapeHtml(i.products?.title ?? "Item")}${variant ? ` <span style="color:#666">(${variant})</span>` : ""} × ${i.quantity}</td>
      <td style="padding:6px 0;text-align:right">${formatMoney(i.total_price, order.currency || "NGN")}</td>
    </tr>`;
  }).join("");

  const currency = order.currency || "NGN";
  const subtotalRow = Number(order.subtotal) > 0
    ? `<tr><td style="padding:6px 0;color:#555">Subtotal</td><td style="padding:6px 0;text-align:right">${formatMoney(order.subtotal, currency)}</td></tr>`
    : "";
  const discountRow = Number(order.discount_amount) > 0
    ? `<tr><td style="padding:6px 0;color:#15803d">Discount${order.coupon_code ? ` (${escapeHtml(order.coupon_code)})` : ""}</td>
        <td style="padding:6px 0;text-align:right;color:#15803d">−${formatMoney(order.discount_amount, currency)}</td></tr>`
    : "";
  const shippingText = order.status === "quote_pending"
    ? "To be quoted"
    : formatMoney(order.shipping_cost ?? 0, currency);
  const shippingRow = `<tr><td style="padding:6px 0;color:#555">Shipping</td><td style="padding:6px 0;text-align:right">${shippingText}</td></tr>`;
  const taxRow = Number(order.tax_amount) > 0
    ? `<tr><td style="padding:6px 0;color:#555">VAT (7.5%)</td><td style="padding:6px 0;text-align:right">${formatMoney(order.tax_amount, currency)}</td></tr>`
    : "";

  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
    <h2 style="margin-bottom:4px">${escapeHtml(opts.heading)}</h2>
    <p style="color:#666;margin-top:0">Order ${escapeHtml(order.order_number)}</p>
    ${opts.introHtml}
    <table style="width:100%;border-top:1px solid #eee;margin-top:16px;border-collapse:collapse">
      ${rows}
      <tr><td colspan="2" style="border-top:1px solid #eee;padding-top:6px"></td></tr>
      ${subtotalRow}
      ${discountRow}
      ${shippingRow}
      ${taxRow}
      <tr>
        <td style="padding:10px 0;border-top:1px solid #111"><strong>Total</strong></td>
        <td style="padding:10px 0;border-top:1px solid #111;text-align:right"><strong>${formatMoney(order.total_amount, currency)}</strong></td>
      </tr>
    </table>
    <p style="margin-top:24px">
      <a href="${escapeHtml(opts.buttonUrl)}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px;display:inline-block">${escapeHtml(opts.buttonLabel ?? "View your order")}</a>
    </p>
    <p style="color:#888;font-size:12px;margin-top:24px">MerchDrop · merchdrop.live</p>
  </div>`;
}

export function renderAdminAlertHtml(title: string, bodyHtml: string, ctaPath = "/admin/orders"): string {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
    <h2 style="margin-bottom:8px">${escapeHtml(title)}</h2>
    ${bodyHtml}
    <p style="margin-top:24px">
      <a href="${escapeHtml(`${SITE_URL}${ctaPath}`)}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px;display:inline-block">Open Admin Panel</a>
    </p>
  </div>`;
}

export function renderArtistNewOrderHtml(
  artistName: string,
  order: Order,
  artistItems: Order[],
): string {
  const customerFirstName = escapeHtml(order.shipping_address?.firstName || "A customer");
  const rows = artistItems.map((i) => {
    const v = i.product_variant ?? {};
    const variant = [v.color, v.size].filter(Boolean).map(escapeHtml).join(" / ");
    return `<tr>
      <td style="padding:6px 0">${escapeHtml(i.products?.title ?? "Item")}${variant ? ` (${variant})` : ""} × ${i.quantity}</td>
      <td style="padding:6px 0;text-align:right">${formatMoney(i.total_price, order.currency || "NGN")}</td>
    </tr>`;
  }).join("");
  const total = artistItems.reduce((s, i) => s + Number(i.total_price || 0), 0);

  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
    <h2>New sale on MerchDrop!</h2>
    <p>Hi ${escapeHtml(artistName)}, ${customerFirstName} just placed an order (${escapeHtml(order.order_number)}) containing your merch:</p>
    <table style="width:100%;border-top:1px solid #eee;border-collapse:collapse;margin-top:12px">
      ${rows}
      <tr>
        <td style="padding:10px 0;border-top:1px solid #111"><strong>Your items total</strong></td>
        <td style="padding:10px 0;border-top:1px solid #111;text-align:right"><strong>${formatMoney(total, order.currency || "NGN")}</strong></td>
      </tr>
    </table>
    <p style="margin-top:24px">
      <a href="${escapeHtml(`${SITE_URL}/dashboard/orders`)}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px;display:inline-block">View Artist Orders</a>
    </p>
  </div>`;
}

export function renderApprovalEmailHtml(opts: {
  role: "artist" | "designer";
  displayName: string;
  status: "approved" | "rejected";
  reason?: string;
}): string {
  const roleLabel = opts.role === "artist" ? "Artist" : "Designer";
  const dashboardUrl = opts.role === "artist" ? `${SITE_URL}/dashboard` : `${SITE_URL}/designer/dashboard`;
  if (opts.status === "approved") {
    return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
      <h2>Your ${roleLabel} Application Has Been Approved!</h2>
      <p>Hi ${escapeHtml(opts.displayName)},</p>
      <p>Great news! Your MerchDrop ${roleLabel.toLowerCase()} account is now active. You can jump straight into your dashboard to get started.</p>
      <p style="margin-top:24px">
        <a href="${escapeHtml(dashboardUrl)}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px;display:inline-block">Open ${roleLabel} Dashboard</a>
      </p>
    </div>`;
  }
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
    <h2>Update on Your ${roleLabel} Application</h2>
    <p>Hi ${escapeHtml(opts.displayName)},</p>
    <p>Thank you for applying to MerchDrop. After review, we aren't able to approve your ${roleLabel.toLowerCase()} application at this time.</p>
    ${opts.reason ? `<p style="background:#f6f6f6;padding:12px;border-radius:6px"><strong>Reason:</strong> ${escapeHtml(opts.reason)}</p>` : ""}
    <p>If you have questions, reply to this email or contact support.</p>
  </div>`;
}

export function renderPayoutEmailHtml(opts: {
  artistName: string;
  amount: number;
  netAmount: number;
  status: "completed" | "failed";
  reference?: string | null;
}): string {
  const approved = opts.status === "completed";
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111;line-height:1.5">
    <h2>${approved ? "Your Payout Has Been Released" : "Payout Request Update"}</h2>
    <p>Hi ${escapeHtml(opts.artistName)},</p>
    ${approved
      ? `<p>We've released your payout of <strong>${formatMoney(opts.netAmount)}</strong> (gross ${formatMoney(opts.amount)}).</p>
         ${opts.reference ? `<p>Reference: <strong>${escapeHtml(opts.reference)}</strong></p>` : ""}`
      : `<p>Your payout request of <strong>${formatMoney(opts.amount)}</strong> could not be processed and has been marked as failed. The amount has been returned to your available balance.</p>`}
    <p style="margin-top:24px">
      <a href="${escapeHtml(`${SITE_URL}/dashboard/payouts`)}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px;display:inline-block">View Payouts</a>
    </p>
  </div>`;
}
