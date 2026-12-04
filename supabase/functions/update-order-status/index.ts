// Admin: change an order's fulfillment status or send a custom shipping quote.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { escapeHtml, formatMoney } from "../_shared/email.ts";
import {
  EMAILED,
  FLOW,
  restoreOrderResources,
  sendStatusEmail,
  setStatus,
} from "../_shared/orders.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Admin can set any flow status from Order processing on, except Completed (automatic), plus Cancelled.
const ADMIN_TARGETS = new Set([...FLOW.slice(1, -1), "cancelled"]);
const CANCEL_BEFORE = FLOW.indexOf("picked_up");

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authResult = await requireAdmin(req, corsHeaders);
    if (authResult instanceof Response) return authResult;
    const { user, sb } = authResult;

    const payload = await req.json();
    const { data: profile } = await sb
      .from("profiles")
      .select("display_name, email")
      .eq("id", user.id)
      .maybeSingle();
    const adminName = profile?.display_name || profile?.email || user.email || "admin";

    if (payload.action === "send_quote") {
      const { orderId, shippingFeeNGN, quoteNotes } = payload;
      const fee = Number(shippingFeeNGN);
      if (!orderId || !Number.isFinite(fee) || fee < 0) {
        return json({ error: "A valid non-negative shipping fee is required" }, 400);
      }

      const { data: order } = await sb.from("orders").select("*").eq("id", orderId).maybeSingle();
      if (!order) return json({ error: "Order not found" }, 404);
      if (!["quote_pending", "payment_pending", "payment_failed"].includes(order.status)) {
        return json({ error: `Cannot send a shipping quote when order is "${order.status}"` }, 409);
      }

      const total = Math.round((Number(order.subtotal) - Number(order.discount_amount) + fee + Number(order.tax_amount)) * 100) / 100;
      const existingAddr = (order.shipping_address ?? {}) as Record<string, unknown>;
      const updatedAddr = {
        ...existingAddr,
        shippingFeeNGN: fee,
        quoteNotes: quoteNotes ? String(quoteNotes).trim() : "",
        quoteSentAt: new Date().toISOString(),
      };

      const updated = await setStatus(sb, order, "payment_pending", {
        byId: user.id,
        byName: adminName,
        patch: {
          shipping_cost: fee,
          total_amount: total,
          shipping_address: updatedAddr,
          needs_attention: false,
        },
      });
      if (!updated) return json({ error: "Order changed concurrently; refresh and try again." }, 409);

      const name = escapeHtml(updated.shipping_address?.firstName || "there");
      const notesHtml = quoteNotes
        ? `<p style="background:#f6f6f6;padding:10px 12px;border-radius:6px">${escapeHtml(quoteNotes)}</p>`
        : "";
      const emailed = await sendStatusEmail(sb, updated, {
        template: "shipping_quote_ready",
        dedupeKey: `order:${updated.id}:quote:${fee}`,
        custom: {
          subject: `Shipping quote ready for order ${updated.order_number}`,
          heading: "Your shipping quote is ready",
          body: `<p>Hi ${name}, we've calculated shipping for your order (${formatMoney(fee, updated.currency)}).</p>
            ${notesHtml}
            <p>Use the button below to review your updated total and complete payment.</p>`,
          button: "Complete payment",
        },
      });

      return json({ order: updated, emailed });
    }

    const { orderId, status, carrierName, trackingNumber } = payload;
    if (!ADMIN_TARGETS.has(status)) return json({ error: "That status can't be set manually" }, 400);

    const { data: order } = await sb.from("orders").select("*").eq("id", orderId).maybeSingle();
    if (!order) return json({ error: "Order not found" }, 404);
    if (order.status === status) return json({ order, emailed: false });

    const from = FLOW.indexOf(order.status);
    if (from < 0) return json({ error: `Orders in "${order.status}" can't be changed` }, 409);

    const patch: Record<string, unknown> = { needs_attention: false };
    const forward = status === "cancelled" || FLOW.indexOf(status) > from;

    if (status === "cancelled" && from >= CANCEL_BEFORE) {
      return json({ error: "The carrier already has this order; it can't be cancelled" }, 409);
    }
    if (status === "assigned_to_carrier" || carrierName || trackingNumber) {
      const carrier = String(carrierName ?? order.carrier_name ?? "").trim();
      const tracking = String(trackingNumber ?? order.tracking_number ?? "").trim();
      if (status === "assigned_to_carrier" && (!carrier || !tracking)) {
        return json({ error: "Carrier name and tracking number are required" }, 400);
      }
      patch.carrier_name = carrier || null;
      patch.tracking_number = tracking || null;
    }
    if (status === "assigned_to_carrier" && forward) patch.shipped_at = new Date().toISOString();
    if (status === "delivered" && forward) patch.delivered_at = new Date().toISOString();

    const updated = await setStatus(sb, order, status, {
      byId: user.id,
      byName: adminName,
      patch,
    });
    if (!updated) return json({ error: "This order was just changed by someone else. Refresh and try again." }, 409);

    if (status === "cancelled") {
      await restoreOrderResources(sb, updated.id);
    }

    const shouldEmail = forward && EMAILED.has(status);
    const emailed = shouldEmail ? await sendStatusEmail(sb, updated) : false;
    return json({ order: updated, emailed });
  } catch (error) {
    console.error("update-order-status error:", error);
    return json({ error: "Could not update the order" }, 500);
  }
});
