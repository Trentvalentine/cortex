import { getDb } from "./db.js";
import { writeAudit } from "./audit.js";
import {
  RECALL_PINNED_LIMIT,
  RECALL_SHORT_LIMIT,
  RECALL_TRUNCATE_CHARS,
  SEARCH_LIMIT,
  type ClientId,
  type Memory,
  type MemoryTier,
  type PinInput,
  type PromoteInput,
  type RecallInput,
  type RecallResult,
  type RetainInput,
  type SearchHit,
  type SearchInput,
} from "./types.js";

const TIER_ORDER: MemoryTier[] = ["short", "mid", "long"];

function truncate(content: string, max = RECALL_TRUNCATE_CHARS): string {
  if (content.length <= max) return content;
  return content.slice(0, max - 1) + "…";
}

function assertClient(client: string): asserts client is ClientId {
  if (!["claude", "grok", "phone", "cortex"].includes(client)) {
    throw new Error(`invalid client: ${client}`);
  }
}

function assertTier(tier: string): asserts tier is MemoryTier {
  if (!TIER_ORDER.includes(tier as MemoryTier)) {
    throw new Error(`invalid tier: ${tier}`);
  }
}

/** retain — default tier short. Always audits. */
export async function retain(input: RetainInput): Promise<Memory> {
  const content = (input.content ?? "").trim();
  if (!content) throw new Error("content is required");
  assertClient(input.client);

  const tier: MemoryTier = input.tier ?? "short";
  assertTier(tier);

  const db = getDb();
  const row = {
    content,
    tier,
    client: input.client,
    session_id: input.session_id ?? null,
    project_id: input.project_id ?? null,
    pinned: false,
  };

  const { data, error } = await db.from("memories").insert(row).select().single();
  if (error) throw new Error(`retain failed: ${error.message}`);

  await writeAudit({
    action: "retain",
    client: input.client,
    memory_id: data.id,
    detail: {
      tier: data.tier,
      session_id: data.session_id,
      project_id: data.project_id,
      content_len: content.length,
    },
  });

  return data as Memory;
}

/**
 * recall — 5 most recent short-term + up to 5 pinned long-term.
 * Each content truncated ~200 chars. Pull-based only.
 */
export async function recall(input: RecallInput): Promise<RecallResult> {
  assertClient(input.client);
  const db = getDb();

  let shortQ = db
    .from("memories")
    .select("id, content, tier, session_id, created_at")
    .eq("tier", "short")
    .order("created_at", { ascending: false })
    .limit(RECALL_SHORT_LIMIT);

  let pinnedQ = db
    .from("memories")
    .select("id, content, tier, session_id, created_at")
    .eq("pinned", true)
    .order("created_at", { ascending: false })
    .limit(RECALL_PINNED_LIMIT);

  if (input.session_id) {
    shortQ = shortQ.eq("session_id", input.session_id);
    pinnedQ = pinnedQ.eq("session_id", input.session_id);
  }
  if (input.project_id) {
    shortQ = shortQ.eq("project_id", input.project_id);
    pinnedQ = pinnedQ.eq("project_id", input.project_id);
  }

  const [shortRes, pinnedRes] = await Promise.all([shortQ, pinnedQ]);
  if (shortRes.error) throw new Error(`recall short failed: ${shortRes.error.message}`);
  if (pinnedRes.error) throw new Error(`recall pinned failed: ${pinnedRes.error.message}`);

  const short_term = (shortRes.data ?? []).map((m) => ({
    id: m.id as string,
    content: truncate(m.content as string),
    tier: m.tier as MemoryTier,
    session_id: (m.session_id as string | null) ?? null,
    created_at: m.created_at as string,
  }));

  const pinned_long = (pinnedRes.data ?? []).map((m) => ({
    id: m.id as string,
    content: truncate(m.content as string),
    tier: m.tier as MemoryTier,
    session_id: (m.session_id as string | null) ?? null,
    created_at: m.created_at as string,
  }));

  await writeAudit({
    action: "recall",
    client: input.client,
    detail: {
      session_id: input.session_id ?? null,
      project_id: input.project_id ?? null,
      short_count: short_term.length,
      pinned_count: pinned_long.length,
    },
  });

  return { short_term, pinned_long };
}

/** search — Postgres full-text on content. Bounded. */
export async function search(input: SearchInput): Promise<SearchHit[]> {
  assertClient(input.client);
  const query = (input.query ?? "").trim();
  if (!query) throw new Error("query is required");

  const db = getDb();

  // FTS on generated content_tsv; fall back to ilike if FTS unavailable
  const { data, error } = await db
    .from("memories")
    .select("id, content, tier, session_id, project_id, created_at")
    .textSearch("content_tsv", query, { type: "websearch", config: "english" })
    .limit(SEARCH_LIMIT);

  let rows = data;
  if (error) {
    const fb = await db
      .from("memories")
      .select("id, content, tier, session_id, project_id, created_at")
      .ilike("content", `%${query}%`)
      .order("created_at", { ascending: false })
      .limit(SEARCH_LIMIT);
    if (fb.error) throw new Error(`search failed: ${fb.error.message}`);
    rows = fb.data;
  }

  const hits: SearchHit[] = (rows ?? []).map((m, i) => ({
    id: m.id as string,
    content: truncate(m.content as string, 400),
    tier: m.tier as MemoryTier,
    session_id: (m.session_id as string | null) ?? null,
    project_id: (m.project_id as string | null) ?? null,
    created_at: m.created_at as string,
    rank: i + 1,
  }));

  await writeAudit({
    action: "search",
    client: input.client,
    detail: { query, hit_count: hits.length },
  });

  return hits;
}

/** pin — set pinned=true and tier=long. Audits. */
export async function pin(input: PinInput): Promise<Memory> {
  assertClient(input.client);
  if (!input.memory_id) throw new Error("memory_id is required");

  const db = getDb();
  const { data, error } = await db
    .from("memories")
    .update({ pinned: true, tier: "long" })
    .eq("id", input.memory_id)
    .select()
    .single();

  if (error) throw new Error(`pin failed: ${error.message}`);

  await writeAudit({
    action: "pin",
    client: input.client,
    memory_id: data.id,
    detail: { tier: "long", pinned: true },
  });

  return data as Memory;
}

/**
 * promote — short→mid or mid→long only (manual).
 * Target tier must be exactly one step above current.
 */
export async function promote(input: PromoteInput): Promise<Memory> {
  assertClient(input.client);
  assertTier(input.tier);
  if (!input.memory_id) throw new Error("memory_id is required");

  const db = getDb();
  const { data: current, error: fetchErr } = await db
    .from("memories")
    .select("*")
    .eq("id", input.memory_id)
    .single();

  if (fetchErr || !current) {
    throw new Error(`promote failed: memory not found (${fetchErr?.message ?? "missing"})`);
  }

  const from = current.tier as MemoryTier;
  const to = input.tier;
  const fromIdx = TIER_ORDER.indexOf(from);
  const toIdx = TIER_ORDER.indexOf(to);

  if (toIdx !== fromIdx + 1) {
    throw new Error(
      `invalid promote: ${from} → ${to} (only short→mid or mid→long allowed)`,
    );
  }

  const patch: { tier: MemoryTier; pinned?: boolean } = { tier: to };
  if (to === "long") {
    patch.pinned = true;
  }

  const { data, error } = await db
    .from("memories")
    .update(patch)
    .eq("id", input.memory_id)
    .select()
    .single();

  if (error) throw new Error(`promote failed: ${error.message}`);

  await writeAudit({
    action: "promote",
    client: input.client,
    memory_id: data.id,
    detail: { from, to },
  });

  return data as Memory;
}
