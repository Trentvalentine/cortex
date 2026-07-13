import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Server-side Supabase client.
 * Prefer SUPABASE_SERVICE_ROLE_KEY / sb_secret_… so RLS does not block the control plane.
 */
export function getDb(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY)",
    );
  }

  // Secret keys (sb_secret_…) reject browser User-Agents with 401.
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        "User-Agent": "cortex-control-plane/0.1",
        "X-Client-Info": "cortex-backend@0.1.0",
      },
    },
  });
  return client;
}

/**
 * Health check: trivial DB round-trip (SELECT-equivalent).
 * Empty `memories` table is fine — we only care that Postgres answers.
 */
export async function healthCheckDb(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  try {
    const db = getDb();
    const { error } = await db.from("memories").select("id").limit(1);
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
