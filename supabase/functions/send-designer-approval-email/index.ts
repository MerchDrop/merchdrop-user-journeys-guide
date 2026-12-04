import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import React from "npm:react@18.3.1";
import { renderAsync } from "npm:@react-email/components@0.0.22";
import { requireAdmin } from "../_shared/auth.ts";
import { enqueueAndSendEmail } from "../_shared/email.ts";
import { DesignerApprovalEmail } from "./_templates/designer-approval.tsx";
import { DesignerRejectionEmail } from "./_templates/designer-rejection.tsx";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ApprovalEmailRequest {
  email: string;
  displayName: string;
  status: "approved" | "rejected";
  reason?: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authResult = await requireAdmin(req, corsHeaders);
    if (authResult instanceof Response) return authResult;
    const { sb } = authResult;

    const { email, displayName, status, reason }: ApprovalEmailRequest = await req.json();

    let emailHtml: string;
    let subject: string;

    if (status === "approved") {
      emailHtml = await renderAsync(
        React.createElement(DesignerApprovalEmail, {
          displayName,
          dashboardUrl: "https://merchdrop.live/designer/dashboard",
        }),
      );
      subject = "Your Designer Application Has Been Approved!";
    } else {
      emailHtml = await renderAsync(
        React.createElement(DesignerRejectionEmail, { displayName, reason }),
      );
      subject = "Update on Your Designer Application";
    }

    const sent = await enqueueAndSendEmail(sb, {
      to: email,
      template: `designer_${status}`,
      subject,
      html: emailHtml,
    });

    return new Response(
      JSON.stringify({ success: true, sent, message: sent ? "Email sent successfully" : "Email queued for retry" }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: unknown) {
    console.error("Error in send-designer-approval-email function:", error);
    const message = error instanceof Error ? error.message : "Failed to send email";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  }
};

serve(handler);
