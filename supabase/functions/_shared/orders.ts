// Shared order lifecycle logic for process-payment, paystack-webhook, update-order-status, and order-reminders.
// Status list must match src/lib/orderStatus.ts and the orders_status_check constraint.
import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  adminClient,
  ensureOrderAccount,
  generateSetPasswordLink,
  SITE_URL,
} from "./auth.ts";
import {
  enqueueAndSendEmail,
  escapeHtml,
  formatMoney,
  getAdminAlertEmails,
  renderAdminAlertHtml,
  renderArtistNewOrderHtml,
  renderOrderEmailHtml,
} from "./email.ts";

export const STATUS_LABELS: Record<string, string> = {
  quote_pending: "Awaiting shipping quote",
  payment_pending: "Payment pending",
  payment_failed: "Payment failed",
  payment_received: "Payment received",
  processing: "Order processing",
  ready_for_pickup: "Ready for pickup by carrier",
  assigned_to_carrier: "Shipped",
  picked_up: "Picked up by carrier",
  on_the_way: "On its way",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

// The normal path, in order.
export const FLOW = [
  "payment_received", "processing", "ready_for_pickup", "assigned_to_carrier",
  "picked_up", "on_the_way", "delivered", "completed",
];

// Statuses that email the customer when reached going forward.
export const EMAILED = new Set([
  "payment_received", "assigned_to_carrier", "on_the_way", "delivered",
  "payment_failed", "cancelled", "refunded",
]);

// deno-lint-ignore no-explicit-any
export type Order = Record<string, any>;

export function orderViewUrl(order: Order): string {
  return `${SITE_URL}/order/${order.id}?token=${order.view_token}`;
}

/** Move an order to `to` only if it is still in `order.status` (optimistic lock), and log it. */
export async function setStatus(
  sb: SupabaseClient,
  order: Order,
  to: string,
  opts: { byId?: string | null; byName?: string; patch?: Record<string, unknown> } = {},
): Promise<Order | null> {
  const { data, error } = await sb
    .from("orders")
    .update({ ...opts.patch, status: to, updated_at: new Date().toISOString() })
    .eq("id", order.id)
    .eq("status", order.status)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`Order update failed: ${error.message}`);
  if (!data) return null; // someone else moved it first

  const { error: logError } = await sb.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.status,
    to_status: to,
    changed_by: opts.byId ?? null,
    changed_by_name: opts.byName ?? "system",
  });
  if (logError) console.error("Status history insert failed:", order.id, logError.message);
  return data;
}

/** Resolve an order by Paystack payment reference (via payment_attempts first, then orders.payment_reference). */
export async function findOrderByReference(
  sb: SupabaseClient,
  reference: string,
): Promise<{ order: Order; attemptId?: string } | null> {
  if (!reference) return null;
  const { data: attempt } = await sb
    .from("payment_attempts")
    .select("id, order_id")
    .eq("reference", reference)
    .maybeSingle();

  if (attempt?.order_id) {
    const { data: order } = await sb.from("orders").select("*").eq("id", attempt.order_id).maybeSingle();
    if (order) return { order, attemptId: attempt.id };
  }

  const { data: order } = await sb
    .from("orders")
    .select("*")
    .eq("payment_reference", reference)
    .maybeSingle();

  return order ? { order } : null;
}

/** Restore product stock and coupon usage when an order is cancelled or refunded. */
export async function restoreOrderResources(sb: SupabaseClient, orderId: string): Promise<void> {
  const { error: stockErr } = await sb.rpc("restore_stock_for_order", { p_order_id: orderId });
  if (stockErr) console.error("Stock restore failed:", orderId, stockErr.message);

  const { error: couponErr } = await sb.rpc("refund_coupon_for_order", { p_order_id: orderId });
  if (couponErr) console.error("Coupon refund failed:", orderId, couponErr.message);
}

function intro(order: Order, extras: { setPasswordLink?: string | null; refundedAmount?: number }): string {
  const name = escapeHtml(order.shipping_address?.firstName || "there");
  switch (order.status) {
    case "quote_pending":
      return `<p>Hi ${name}, thank you for your order!</p>
        <p>Because your delivery address is outside our standard zones, our team is calculating your shipping fee and will email you a payment link shortly.</p>`;
    case "payment_received":
      return `<p>Hi ${name}, thank you for shopping with MerchDrop!</p>
        <p>We've received your payment. Your order is being processed, and we'll email you as it moves along.</p>
        ${extras.setPasswordLink
          ? `<p>We've created a MerchDrop account for you so you can track this and future orders.
            <a href="${escapeHtml(extras.setPasswordLink)}">Set your password</a> (link expires soon; you can always use "Forgot password" on the sign-in page).</p>`
          : ""}`;
    case "assigned_to_carrier":
      return `<p>Hi ${name}, your order has shipped.</p>
        <p>Carrier: <strong>${escapeHtml(order.carrier_name)}</strong><br>Tracking number: <strong>${escapeHtml(order.tracking_number)}</strong></p>`;
    case "on_the_way":
      return `<p>Hi ${name}, your order is on its way to you.</p>${order.tracking_number
        ? `<p>Carrier: ${escapeHtml(order.carrier_name)} · Tracking: ${escapeHtml(order.tracking_number)}</p>` : ""}`;
    case "delivered":
      return `<p>Hi ${name}, your order has been delivered. We hope you love it!</p>`;
    case "payment_failed":
      return `<p>Hi ${name}, your payment didn't go through, so this order hasn't been placed.</p>
        <p>Use the button below to open your order and complete payment.</p>`;
    case "cancelled":
      return `<p>Hi ${name}, your order has been cancelled. If you have questions, reply to this email.</p>`;
    case "refunded":
      return `<p>Hi ${name}, we've refunded <strong>${formatMoney(extras.refundedAmount ?? order.total_amount, order.currency)}</strong> for this order.
        It can take a few business days to appear on your statement.</p>`;
    default:
      return `<p>Hi ${name}, your order status is now: <strong>${escapeHtml(STATUS_LABELS[order.status] ?? order.status)}</strong>.</p>`;
  }
}

export type EmailExtras = {
  setPasswordLink?: string | null;
  refundedAmount?: number;
  dedupeKey?: string;
  template?: string;
  /** Replace the status heading, intro and subject (reminder / quote emails). */
  custom?: { subject: string; heading: string; body: string; button?: string };
};

/** Queue & send a customer order status email through the outbox. Never throws. */
export async function sendStatusEmail(sb: SupabaseClient, order: Order, extras: EmailExtras = {}): Promise<boolean> {
  try {
    if (!order.customer_email) {
      console.error("Status email skipped (missing customer_email)", order.id);
      return false;
    }

    const { data: items } = await sb
      .from("order_items")
      .select("quantity, total_price, product_variant, products(title)")
      .eq("order_id", order.id);

    const heading = extras.custom?.heading ?? STATUS_LABELS[order.status] ?? order.status;
    const html = renderOrderEmailHtml(order, items ?? [], {
      heading,
      introHtml: extras.custom?.body ?? intro(order, extras),
      buttonLabel: extras.custom?.button ?? "View your order",
      buttonUrl: orderViewUrl(order),
    });

    const dedupeKey = extras.dedupeKey ?? `order:${order.id}:status:${order.status}`;
    return await enqueueAndSendEmail(sb, {
      to: order.customer_email,
      template: extras.template ?? `order_${order.status}`,
      subject: extras.custom?.subject ?? `Order ${order.order_number}: ${heading}`,
      html,
      dedupeKey,
      relatedOrderId: order.id,
    });
  } catch (e) {
    console.error("Status email failed", order.id, e);
    return false;
  }
}

async function notifyAdmins(
  sb: SupabaseClient,
  opts: { title: string; bodyHtml: string; dedupeKey: string; orderId?: string; ctaPath?: string },
): Promise<void> {
  const admins = await getAdminAlertEmails(sb);
  for (const adminEmail of admins) {
    await enqueueAndSendEmail(sb, {
      to: adminEmail,
      template: "admin_alert",
      subject: opts.title,
      html: renderAdminAlertHtml(opts.title, opts.bodyHtml, opts.ctaPath),
      dedupeKey: `${opts.dedupeKey}:${adminEmail}`,
      relatedOrderId: opts.orderId ?? null,
    });
  }
}

async function notifyArtistsOfOrder(sb: SupabaseClient, order: Order): Promise<void> {
  const { data: items } = await sb
    .from("order_items")
    .select("artist_id, quantity, total_price, product_variant, products(title)")
    .eq("order_id", order.id);

  if (!items?.length) return;

  // Group items by artist_id
  const byArtist = new Map<string, Order[]>();
  for (const item of items) {
    if (!item.artist_id) continue;
    const list = byArtist.get(item.artist_id) ?? [];
    list.push(item);
    byArtist.set(item.artist_id, list);
  }

  if (byArtist.size === 0) return;

  const artistIds = [...byArtist.keys()];
  const { data: artists } = await sb
    .from("artist_profiles")
    .select("id, artist_name, user_id")
    .in("id", artistIds);

  const userIds = (artists ?? []).map((a) => a.user_id).filter(Boolean);
  const { data: profiles } = userIds.length
    ? await sb.from("profiles").select("id, email").in("id", userIds)
    : { data: [] };
  const emailByUser = new Map((profiles ?? []).map((p) => [p.id, p.email]));

  for (const artist of artists ?? []) {
    const email = emailByUser.get(artist.user_id);
    if (!email) continue;
    const artistItems = byArtist.get(artist.id) ?? [];
    await enqueueAndSendEmail(sb, {
      to: email,
      template: "artist_new_order",
      subject: `New MerchDrop sale: Order ${order.order_number}`,
      html: renderArtistNewOrderHtml(artist.artist_name || "Artist", order, artistItems),
      dedupeKey: `order:${order.id}:artist:${artist.id}:paid`,
      relatedOrderId: order.id,
    });
  }
}

export type PaidResult = { order: Order; accountCreated: boolean };

/**
 * Confirm payment for the order with this reference. Idempotent: webhook and browser verify
 * both land here; only the first transition provisions the account, decrements stock/coupons, and emails.
 */
export async function markOrderPaid(
  sb: SupabaseClient,
  reference: string,
  amountPaidKobo: number | null,
): Promise<PaidResult | null> {
  const found = await findOrderByReference(sb, reference);
  if (!found) return null;
  const { order } = found;

  if (!["payment_pending", "payment_failed"].includes(order.status)) {
    return { order, accountCreated: false };
  }

  if (amountPaidKobo !== null && amountPaidKobo < Math.round(Number(order.total_amount) * 100)) {
    console.error("Underpayment", reference, amountPaidKobo, order.total_amount);
    await sb.from("orders").update({ needs_attention: true }).eq("id", order.id);
    await notifyAdmins(sb, {
      title: `Underpayment flagged: Order ${order.order_number}`,
      bodyHtml: `<p>Reference <strong>${escapeHtml(reference)}</strong> paid ${formatMoney(amountPaidKobo / 100, order.currency)}, expected ${formatMoney(order.total_amount, order.currency)}.</p>`,
      dedupeKey: `order:${order.id}:underpayment:${reference}`,
      orderId: order.id,
    });
    return null;
  }

  await sb
    .from("payment_attempts")
    .update({ status: "succeeded", completed_at: new Date().toISOString() })
    .eq("reference", reference);

  const account = await ensureOrderAccount(sb, order);
  const updated = await setStatus(sb, order, "payment_received", {
    patch: {
      payment_status: "paid",
      paid_at: new Date().toISOString(),
      payment_reference: reference,
      user_id: account.userId ?? order.user_id,
    },
  });

  if (!updated) {
    const { data: current } = await sb.from("orders").select("*").eq("id", order.id).single();
    return { order: current, accountCreated: false };
  }

  if (updated.coupon_code) {
    const { data: couponOk, error: couponErr } = await sb.rpc("redeem_coupon_for_order", { p_order_id: updated.id });
    if (couponErr || couponOk === false) {
      console.error("Coupon over usage limit or error", updated.coupon_code, updated.id, couponErr?.message);
      await sb.from("orders").update({ needs_attention: true }).eq("id", updated.id);
      await notifyAdmins(sb, {
        title: `Coupon limit exceeded on Order ${updated.order_number}`,
        bodyHtml: `<p>Coupon <strong>${escapeHtml(updated.coupon_code)}</strong> exceeded its usage limit when payment settled.</p>`,
        dedupeKey: `order:${updated.id}:coupon_limit`,
        orderId: updated.id,
      });
    }
  }

  const { data: stockClean, error: stockError } = await sb.rpc("decrement_stock_for_order", { p_order_id: updated.id });
  if (stockError) {
    console.error("Stock update failed", updated.id, stockError.message);
  } else if (stockClean === false) {
    await sb.from("orders").update({ needs_attention: true }).eq("id", updated.id);
    await notifyAdmins(sb, {
      title: `Stock oversell alert: Order ${updated.order_number}`,
      bodyHtml: `<p>One or more items in paid order <strong>${escapeHtml(updated.order_number)}</strong> had insufficient stock at payment confirmation.</p>`,
      dedupeKey: `order:${updated.id}:oversell`,
      orderId: updated.id,
    });
  }

  const link = account.created ? await generateSetPasswordLink(sb, account.email || updated.customer_email) : null;
  await sendStatusEmail(sb, updated, { setPasswordLink: link });

  await notifyAdmins(sb, {
    title: `New paid order: ${updated.order_number} (${formatMoney(updated.total_amount, updated.currency)})`,
    bodyHtml: `<p>Customer: <strong>${escapeHtml(updated.customer_email)}</strong></p>
      <p>Total: <strong>${formatMoney(updated.total_amount, updated.currency)}</strong></p>`,
    dedupeKey: `order:${updated.id}:admin_paid`,
    orderId: updated.id,
  });

  await notifyArtistsOfOrder(sb, updated);

  return { order: updated, accountCreated: account.created };
}

export { adminClient, escapeHtml, formatMoney, getAdminAlertEmails, enqueueAndSendEmail, renderAdminAlertHtml, SITE_URL };
