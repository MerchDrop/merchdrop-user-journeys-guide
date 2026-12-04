// Called by pg_cron every 10 minutes (see migration 20261122130000_growth_features.sql).
// Queues & attempts delivery via email_outbox so failed Resend calls are automatically retried by email-worker.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { adminClient, SITE_URL } from "../_shared/auth.ts";
import { enqueueEmail, escapeHtml, formatMoney } from "../_shared/email.ts";
import { sendStatusEmail } from "../_shared/orders.ts";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const BATCH = 50;

type Sb = ReturnType<typeof adminClient>;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();

// deno-lint-ignore no-explicit-any
async function claim(sb: Sb, id: string, column: string): Promise<any | null> {
  const { data } = await sb.from("orders").update({ [column]: new Date().toISOString() })
    .eq("id", id).is(column, null).select("*").maybeSingle();
  return data;
}

async function abandonedCheckouts(sb: Sb) {
  const { data } = await sb.from("orders").select("id")
    .eq("status", "payment_pending").is("reminder_sent_at", null)
    .lte("created_at", iso(HOUR)).gte("created_at", iso(DAY)).limit(BATCH);
  let queued = 0;
  for (const { id } of data ?? []) {
    const order = await claim(sb, id, "reminder_sent_at");
    if (!order) continue;
    const name = escapeHtml(order.shipping_address?.firstName || "there");
    const sent = await sendStatusEmail(sb, order, {
      template: "abandoned_checkout",
      dedupeKey: `order:${order.id}:abandoned`,
      custom: {
        subject: "You left something behind",
        heading: "Your order is waiting",
        body: `<p>Hi ${name}, you didn't finish checking out. Your items are saved, and you can complete payment in one step.</p>`,
        button: "Complete your order",
      },
    });
    if (sent) queued++;
  }
  return queued;
}

async function reviewRequests(sb: Sb) {
  const { data } = await sb.from("orders").select("id")
    .in("status", ["delivered", "completed"]).is("review_requested_at", null)
    .lte("delivered_at", iso(3 * DAY)).gte("delivered_at", iso(30 * DAY)).limit(BATCH);
  let queued = 0;
  for (const { id } of data ?? []) {
    const order = await claim(sb, id, "review_requested_at");
    if (!order) continue;
    const name = escapeHtml(order.shipping_address?.firstName || "there");
    const sent = await sendStatusEmail(sb, order, {
      template: "review_request",
      dedupeKey: `order:${order.id}:review_request`,
      custom: {
        subject: "How's your new merch?",
        heading: "How did we do?",
        body: `<p>Hi ${name}, we hope you're enjoying your order. A quick review helps the artist and other fans. It takes under a minute.</p>`,
        button: "Leave a review",
      },
    });
    if (sent) queued++;
  }
  return queued;
}

const ALERT_COPY: Record<string, (title: string, price: string, oldPrice: string) => { subject: string; line: string }> = {
  restock: (t) => ({ subject: `${t} is back in stock`, line: `<strong>${t}</strong> is back in stock. Popular items go fast.` }),
  price_drop: (t, p, old) => ({ subject: `Price drop: ${t}`, line: `<strong>${t}</strong> dropped from ${old} to <strong>${p}</strong>.` }),
  drop_live: (t) => ({ subject: `${t} just dropped`, line: `<strong>${t}</strong> is live now. Get yours before it sells out.` }),
};

async function wishlistAlerts(sb: Sb) {
  const { data: opened } = await sb.from("products").update({ drop_alerted_at: new Date().toISOString() })
    .eq("status", "published").is("drop_alerted_at", null)
    .lte("drop_at", new Date().toISOString()).gte("drop_at", iso(DAY)).select("id");
  if (opened?.length) await sb.from("wishlist_alerts").insert(opened.map((p) => ({ product_id: p.id, kind: "drop_live" })));

  const { data: pending } = await sb.from("wishlist_alerts").select("id").is("sent_at", null).limit(20);
  if (!pending?.length) return 0;

  const { data: alerts } = await sb.from("wishlist_alerts").update({ sent_at: new Date().toISOString() })
    .in("id", pending.map((a) => a.id)).is("sent_at", null)
    .select("id, kind, old_price_cents, products(id, title, slug, price_cents, main_image_url, status)");

  let sent = 0;
  // deno-lint-ignore no-explicit-any
  for (const alert of (alerts ?? []) as any[]) {
    const p = alert.products;
    if (!p || p.status !== "published") continue;
    const { data: saved } = await sb.from("wishlists").select("user_id").eq("product_id", p.id);
    const ids = (saved ?? []).map((w) => w.user_id);
    const { data: savers } = ids.length ? await sb.from("profiles").select("email").in("id", ids) : { data: [] };
    const title = escapeHtml(p.title);
    const copy = ALERT_COPY[alert.kind](title, formatMoney(p.price_cents / 100), formatMoney((alert.old_price_cents ?? 0) / 100));
    const link = `${SITE_URL}/product/${encodeURIComponent(p.slug || p.id)}`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111">
      ${p.main_image_url ? `<img src="${escapeHtml(p.main_image_url)}" alt="" width="240" style="border-radius:8px">` : ""}
      <p>${copy.line}</p>
      <p style="margin-top:24px"><a href="${link}" style="background:#111;color:#fff;padding:10px 18px;text-decoration:none;border-radius:6px">Shop now</a></p>
      <p style="color:#666;font-size:12px;margin-top:24px">You're getting this because you saved this item on MerchDrop. Remove it from your wishlist to stop these emails.</p>
    </div>`;

    // deno-lint-ignore no-explicit-any
    for (const s of (savers ?? []) as any[]) {
      if (!s.email) continue;
      const res = await enqueueEmail(sb, {
        to: s.email,
        template: `wishlist_${alert.kind}`,
        subject: copy.subject,
        html,
        dedupeKey: `wishlist:${alert.id}:${String(s.email).toLowerCase()}`,
      });
      if (res.sent) sent++;
    }
  }
  return sent;
}

serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("Unauthorized", { status: 401 });
  try {
    const sb = adminClient();
    const result = {
      abandoned: await abandonedCheckouts(sb),
      reviews: await reviewRequests(sb),
      wishlist: await wishlistAlerts(sb),
    };
    return new Response(JSON.stringify(result), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("order-reminders failed", e);
    return new Response("Error", { status: 500 });
  }
});
