// Processes queued/failed email_outbox rows on a schedule (pg_cron) or retries a single row for an admin.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { adminClient, requireAdmin } from "../_shared/auth.ts";
import { deliverOutboxRow, processOutboxBatch } from "../_shared/email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const cronSecret = Deno.env.get("CRON_SECRET");
    const providedSecret = req.headers.get("x-cron-secret");

    if (cronSecret && providedSecret === cronSecret) {
      const sb = adminClient();
      const result = await processOutboxBatch(sb, 50);
      return json(result);
    }

    const authResult = await requireAdmin(req, corsHeaders);
    if (authResult instanceof Response) return authResult;
    const { sb } = authResult;

    let body: { emailId?: string } = {};
    try {
      body = await req.json();
    } catch {
      // empty body -> batch run
    }

    if (body.emailId) {
      const { data: row } = await sb
        .from("email_outbox")
        .select("id, recipient, subject, html, attempts, max_attempts")
        .eq("id", body.emailId)
        .maybeSingle();
      if (!row) return json({ error: "Email not found" }, 404);
      const sent = await deliverOutboxRow(sb, row);
      return json({ retried: 1, sent });
    }

    const result = await processOutboxBatch(sb, 50);
    return json(result);
  } catch (error) {
    console.error("email-worker error:", error);
    return json({ error: "Email worker failed" }, 500);
  }
});
