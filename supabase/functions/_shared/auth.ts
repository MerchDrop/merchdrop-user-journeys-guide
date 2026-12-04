import { createClient, SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2";

export const SITE_URL = (Deno.env.get("SITE_URL") || "https://merchdrop.live").replace(/\/$/, "");

export function adminClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );
}

/** Returns the authenticated user from a Bearer JWT, or null for anon/missing tokens. */
export async function getSignedInUser(req: Request): Promise<User | null> {
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const client = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
  );
  const { data } = await client.auth.getUser(token);
  return data?.user ?? null;
}

/** Require an authenticated admin caller. Returns { user, sb } or an HTTP Response (401/403). */
export async function requireAdmin(
  req: Request,
  corsHeaders: Record<string, string> = {},
): Promise<{ user: User; sb: SupabaseClient } | Response> {
  const jsonReply = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) {
    return jsonReply({ error: "Unauthorized" }, 401);
  }

  const userClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: auth } } },
  );

  const token = auth.slice(7);
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData?.user) {
    return jsonReply({ error: "Unauthorized" }, 401);
  }

  const { data: isAdmin, error: roleError } = await userClient.rpc("is_admin");
  if (roleError || isAdmin !== true) {
    return jsonReply({ error: "Forbidden" }, 403);
  }

  return { user: authData.user, sb: adminClient() };
}

// deno-lint-ignore no-explicit-any
export type OrderRecord = Record<string, any>;

/**
 * Find or create the MerchDrop user account for an order.
 * Respects `order.auto_create_account` (defaults to true) and `order.account_email`.
 */
export async function ensureOrderAccount(
  sb: SupabaseClient,
  order: OrderRecord,
): Promise<{ userId: string | null; created: boolean; email: string }> {
  const email = String(order.account_email || order.customer_email || "").trim().toLowerCase();

  if (order.user_id) {
    return { userId: order.user_id, created: false, email };
  }
  if (!email) {
    return { userId: null, created: false, email: "" };
  }

  const findProfile = async () =>
    (await sb.from("profiles").select("id").ilike("email", email).maybeSingle()).data?.id as string | undefined;

  const existing = await findProfile();
  if (existing) {
    return { userId: existing, created: false, email };
  }

  if (order.auto_create_account === false) {
    return { userId: null, created: false, email };
  }

  const addr = order.shipping_address ?? {};
  const { data, error } = await sb.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      first_name: addr.firstName ?? null,
      last_name: addr.lastName ?? null,
      display_name: [addr.firstName, addr.lastName].filter(Boolean).join(" ") || email,
    },
  });
  if (data?.user) {
    return { userId: data.user.id, created: true, email };
  }

  // Webhook and browser verify can race; the loser finds the account the winner made.
  const raced = await findProfile();
  if (raced) {
    return { userId: raced, created: false, email };
  }

  throw new Error(`Account creation failed: ${error?.message ?? "unknown error"}`);
}

export async function generateSetPasswordLink(
  sb: SupabaseClient,
  email: string,
  siteUrl: string = SITE_URL,
): Promise<string | null> {
  if (!email) return null;
  const { data, error } = await sb.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: `${siteUrl}/reset-password` },
  });
  if (error) {
    console.error("Set-password link failed:", error.message);
    return null;
  }
  return data.properties?.action_link ?? null;
}
