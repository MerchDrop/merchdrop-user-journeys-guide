// Admin notification dispatcher: artist approval/rejection & payout status emails via email_outbox.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { enqueueAndSendEmail, renderApprovalEmailHtml, renderPayoutEmailHtml } from "../_shared/email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authResult = await requireAdmin(req, corsHeaders);
    if (authResult instanceof Response) return authResult;
    const { sb } = authResult;

    const body = await req.json();

    if (body.type === "artist_approval") {
      const { email, displayName, status, reason } = body;
      if (!email || !["approved", "rejected"].includes(status)) {
        return json({ error: "Invalid artist_approval payload" }, 400);
      }
      const subject = status === "approved"
        ? "Your MerchDrop Artist Account Is Approved!"
        : "Update on Your MerchDrop Artist Application";
      const html = renderApprovalEmailHtml({
        role: "artist",
        displayName: displayName || "Artist",
        status,
        reason,
      });
      const sent = await enqueueAndSendEmail(sb, {
        to: email,
        template: `artist_${status}`,
        subject,
        html,
      });
      return json({ success: true, sent });
    }

    if (body.type === "payout_status") {
      const { email, artistName, amount, netAmount, status, reference } = body;
      if (!email || !["completed", "failed"].includes(status)) {
        return json({ error: "Invalid payout_status payload" }, 400);
      }
      const subject = status === "completed"
        ? "Your MerchDrop payout has been released"
        : "Update on your MerchDrop payout request";
      const html = renderPayoutEmailHtml({
        artistName: artistName || "Artist",
        amount: Number(amount) || 0,
        netAmount: Number(netAmount) || 0,
        status,
        reference,
      });
      const sent = await enqueueAndSendEmail(sb, {
        to: email,
        template: `payout_${status}`,
        subject,
        html,
      });
      return json({ success: true, sent });
    }

    return json({ error: "Unknown notification type" }, 400);
  } catch (error) {
    console.error("send-admin-notification error:", error);
    return json({ error: "Notification failed" }, 500);
  }
});
