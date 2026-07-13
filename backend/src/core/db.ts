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
  // Force a server UA so Node/supabase-js is allowed.
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        "User-Agent": "cortex-control-plane/0.1",
        "X-Client-Info": "cortex-backend@0.1.0",
      },
      fetch: (...args: Parameters<typeof fetch>) => fetch(...args),
    },
  });
  return client;
}

/**
 * Health check: trivial DB round-trip via PostgREST (no Realtime/WebSocket).
 * Empty `memories` table is fine — we only care that Postgres answers.
 */
export async function healthCheckDb(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  try {
    const url = process.env.SUPABASE_URL;
    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!url || !key) {
      return { ok: false, error: "missing SUPABASE_URL or key" };
    }

    // Direct REST — avoids supabase-js Realtime WebSocket init on Node <22
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/memories?select=id&limit=1`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "User-Agent": "cortex-control-plane/0.1",
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `HTTP ${res.status}: ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
