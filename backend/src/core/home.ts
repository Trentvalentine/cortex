/**
 * Shared Home — durable path-addressable knowledge + isolated secrets.
 * Doors (http/, mcp/) call these only; no side-door writes.
 */

import { getDb } from "./db.js";
import { writeAudit } from "./audit.js";
import {
  HOME_CONTENT_MAX,
  HOME_LIST_DEFAULT_LIMIT,
  HOME_LIST_MAX_LIMIT,
  HOME_NAMESPACES,
  HOME_PATH_MAX,
  HOME_PREVIEW_CHARS,
  HOME_SEARCH_LIMIT,
  SECRET_LIST_DEFAULT_LIMIT,
  SECRET_LIST_MAX_LIMIT,
  type ClientId,
  type HomeContentType,
  type HomeDeleteInput,
  type HomeEntry,
  type HomeGetInput,
  type HomeListInput,
  type HomeListItem,
  type HomeNamespace,
  type HomePutInput,
  type HomeSearchHit,
  type HomeSearchInput,
  type SecretDeleteInput,
  type SecretGetInput,
  type SecretListInput,
  type SecretListItem,
  type SecretPutInput,
  type SecretRecord,
} from "./types.js";

function assertClient(client: string): asserts client is ClientId {
  if (!["claude", "grok", "phone", "cortex"].includes(client)) {
    throw new Error(`invalid client: ${client}`);
  }
}

function assertNamespace(ns: string): asserts ns is HomeNamespace {
  if (!(HOME_NAMESPACES as readonly string[]).includes(ns)) {
    throw new Error(
      `invalid namespace: ${ns} (allowed: ${HOME_NAMESPACES.join(", ")})`,
    );
  }
}

function assertContentType(ct: string): asserts ct is HomeContentType {
  if (!["text", "markdown", "json"].includes(ct)) {
    throw new Error(`invalid content_type: ${ct}`);
  }
}

/**
 * Normalize a path within a namespace.
 * Relative only; no leading slash; collapse //; reject .. and empty.
 */
export function normalizePath(raw: string): string {
  if (raw == null || typeof raw !== "string") {
    throw new Error("path is required");
  }
  let p = raw.trim().replace(/\\/g, "/");
  if (!p) throw new Error("path is required");
  if (p.startsWith("/")) p = p.replace(/^\/+/, "");
  if (p.endsWith("/") && p.length > 1) p = p.replace(/\/+$/, "");
  // collapse multiple slashes
  p = p.replace(/\/+/g, "/");
  const parts = p.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") {
      throw new Error(`invalid path segment in: ${raw}`);
    }
    if (part.includes("\0")) {
      throw new Error("path contains null byte");
    }
  }
  if (p.length > HOME_PATH_MAX) {
    throw new Error(`path exceeds ${HOME_PATH_MAX} characters`);
  }
  return p;
}

function truncatePreview(content: string, max = HOME_PREVIEW_CHARS): string {
  if (content.length <= max) return content;
  return content.slice(0, max - 1) + "…";
}

function clampLimit(
  limit: number | undefined,
  def: number,
  max: number,
): number {
  if (limit == null || Number.isNaN(Number(limit))) return def;
  const n = Math.floor(Number(limit));
  if (n < 1) return def;
  return Math.min(n, max);
}

// ---------------------------------------------------------------------------
// home_* (non-secret namespaces)
// ---------------------------------------------------------------------------

export async function homePut(input: HomePutInput): Promise<HomeEntry> {
  assertClient(input.client);
  assertNamespace(String(input.namespace));
  const namespace = input.namespace as HomeNamespace;
  const path = normalizePath(input.path);
  const content = input.content ?? "";
  if (typeof content !== "string") throw new Error("content must be a string");
  if (content.length > HOME_CONTENT_MAX) {
    throw new Error(`content exceeds ${HOME_CONTENT_MAX} bytes`);
  }
  const content_type: HomeContentType = input.content_type ?? "text";
  assertContentType(content_type);
  const metadata =
    input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
      ? input.metadata
      : {};

  const db = getDb();
  const now = new Date().toISOString();

  const { data: existing } = await db
    .from("home_entries")
    .select("id, version")
    .eq("namespace", namespace)
    .eq("path", path)
    .maybeSingle();

  let data: HomeEntry;
  if (existing?.id) {
    const nextVersion = (existing.version as number) + 1;
    const { data: updated, error } = await db
      .from("home_entries")
      .update({
        content,
        content_type,
        metadata,
        client: input.client,
        version: nextVersion,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select()
      .single();
    if (error) throw new Error(`home_put failed: ${error.message}`);
    data = updated as HomeEntry;
  } else {
    const { data: inserted, error } = await db
      .from("home_entries")
      .insert({
        namespace,
        path,
        content,
        content_type,
        metadata,
        client: input.client,
        version: 1,
        updated_at: now,
      })
      .select()
      .single();
    if (error) throw new Error(`home_put failed: ${error.message}`);
    data = inserted as HomeEntry;
  }

  await writeAudit({
    action: "home_put",
    client: input.client,
    detail: {
      namespace,
      path,
      content_type,
      content_len: content.length,
      version: data.version,
    },
  });

  return data;
}

export async function homeGet(input: HomeGetInput): Promise<HomeEntry> {
  assertClient(input.client);
  assertNamespace(String(input.namespace));
  const namespace = input.namespace as HomeNamespace;
  const path = normalizePath(input.path);

  const db = getDb();
  const { data, error } = await db
    .from("home_entries")
    .select("*")
    .eq("namespace", namespace)
    .eq("path", path)
    .maybeSingle();

  if (error) throw new Error(`home_get failed: ${error.message}`);
  if (!data) throw new Error(`home entry not found: ${namespace}/${path}`);

  await writeAudit({
    action: "home_get",
    client: input.client,
    detail: { namespace, path, version: data.version },
  });

  return data as HomeEntry;
}

export async function homeList(input: HomeListInput): Promise<HomeListItem[]> {
  assertClient(input.client);
  assertNamespace(String(input.namespace));
  const namespace = input.namespace as HomeNamespace;
  const limit = clampLimit(
    input.limit,
    HOME_LIST_DEFAULT_LIMIT,
    HOME_LIST_MAX_LIMIT,
  );

  const db = getDb();
  let q = db
    .from("home_entries")
    .select("id, namespace, path, content, content_type, metadata, version, updated_at")
    .eq("namespace", namespace)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (input.prefix) {
    const prefix = normalizePath(input.prefix);
    // path prefix match: "foo" matches "foo", "foo/bar"
    q = q.or(`path.eq.${prefix},path.like.${prefix}/%`);
  }

  const { data, error } = await q;
  if (error) throw new Error(`home_list failed: ${error.message}`);

  const items: HomeListItem[] = (data ?? []).map((row) => ({
    id: row.id as string,
    namespace: row.namespace as HomeNamespace,
    path: row.path as string,
    content_type: row.content_type as HomeContentType,
    preview: truncatePreview(String(row.content ?? "")),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    version: row.version as number,
    updated_at: row.updated_at as string,
  }));

  await writeAudit({
    action: "home_list",
    client: input.client,
    detail: {
      namespace,
      prefix: input.prefix ?? null,
      count: items.length,
      limit,
    },
  });

  return items;
}

export async function homeDelete(
  input: HomeDeleteInput,
): Promise<{ deleted: true; namespace: HomeNamespace; path: string }> {
  assertClient(input.client);
  assertNamespace(String(input.namespace));
  const namespace = input.namespace as HomeNamespace;
  const path = normalizePath(input.path);

  const db = getDb();
  const { data, error } = await db
    .from("home_entries")
    .delete()
    .eq("namespace", namespace)
    .eq("path", path)
    .select("id")
    .maybeSingle();

  if (error) throw new Error(`home_delete failed: ${error.message}`);
  if (!data) throw new Error(`home entry not found: ${namespace}/${path}`);

  await writeAudit({
    action: "home_delete",
    client: input.client,
    detail: { namespace, path },
  });

  return { deleted: true, namespace, path };
}

export async function homeSearch(
  input: HomeSearchInput,
): Promise<HomeSearchHit[]> {
  assertClient(input.client);
  const query = (input.query ?? "").trim();
  if (!query) throw new Error("query is required");

  let namespace: HomeNamespace | null = null;
  if (input.namespace) {
    assertNamespace(String(input.namespace));
    namespace = input.namespace as HomeNamespace;
  }

  const db = getDb();

  let ftsQ = db
    .from("home_entries")
    .select("id, namespace, path, content, content_type, updated_at");
  if (namespace) ftsQ = ftsQ.eq("namespace", namespace);

  const { data: ftsData, error: ftsErr } = await ftsQ
    .textSearch("content_tsv", query, { type: "websearch", config: "english" })
    .limit(HOME_SEARCH_LIMIT);

  let rows = ftsData;
  if (ftsErr) {
    let fb = db
      .from("home_entries")
      .select("id, namespace, path, content, content_type, updated_at")
      .ilike("content", `%${query}%`)
      .order("updated_at", { ascending: false })
      .limit(HOME_SEARCH_LIMIT);
    if (namespace) fb = fb.eq("namespace", namespace);
    const fallback = await fb;
    if (fallback.error) {
      throw new Error(`home_search failed: ${fallback.error.message}`);
    }
    rows = fallback.data;
  }

  const hits: HomeSearchHit[] = (rows ?? []).map((m, i) => ({
    id: m.id as string,
    namespace: m.namespace as HomeNamespace,
    path: m.path as string,
    content: truncatePreview(String(m.content ?? ""), 400),
    content_type: m.content_type as HomeContentType,
    updated_at: m.updated_at as string,
    rank: i + 1,
  }));

  await writeAudit({
    action: "home_search",
    client: input.client,
    detail: {
      query,
      namespace,
      hit_count: hits.length,
    },
  });

  return hits;
}

// ---------------------------------------------------------------------------
// secret_* (isolated table — never log value)
// ---------------------------------------------------------------------------

export async function secretPut(input: SecretPutInput): Promise<SecretListItem> {
  assertClient(input.client);
  const path = normalizePath(input.path);
  const value = input.value ?? "";
  if (typeof value !== "string" || !value) {
    throw new Error("value is required");
  }
  if (value.length > HOME_CONTENT_MAX) {
    throw new Error(`value exceeds ${HOME_CONTENT_MAX} bytes`);
  }
  const metadata =
    input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
      ? input.metadata
      : {};

  const db = getDb();
  const now = new Date().toISOString();

  const { data: existing } = await db
    .from("home_secrets")
    .select("id, version")
    .eq("path", path)
    .maybeSingle();

  let row: {
    id: string;
    path: string;
    metadata: Record<string, unknown>;
    version: number;
    updated_at: string;
  };

  if (existing?.id) {
    const nextVersion = (existing.version as number) + 1;
    const { data, error } = await db
      .from("home_secrets")
      .update({
        value,
        metadata,
        client: input.client,
        version: nextVersion,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select("id, path, metadata, version, updated_at")
      .single();
    if (error) throw new Error(`secret_put failed: ${error.message}`);
    row = data as typeof row;
  } else {
    const { data, error } = await db
      .from("home_secrets")
      .insert({
        path,
        value,
        metadata,
        client: input.client,
        version: 1,
        updated_at: now,
      })
      .select("id, path, metadata, version, updated_at")
      .single();
    if (error) throw new Error(`secret_put failed: ${error.message}`);
    row = data as typeof row;
  }

  await writeAudit({
    action: "secret_put",
    client: input.client,
    detail: {
      path,
      value_len: value.length,
      version: row.version,
      // never include value
    },
  });

  return {
    id: row.id,
    path: row.path,
    metadata: row.metadata ?? {},
    version: row.version,
    updated_at: row.updated_at,
  };
}

export async function secretGet(input: SecretGetInput): Promise<SecretRecord> {
  assertClient(input.client);
  const path = normalizePath(input.path);

  const db = getDb();
  const { data, error } = await db
    .from("home_secrets")
    .select("*")
    .eq("path", path)
    .maybeSingle();

  if (error) throw new Error(`secret_get failed: ${error.message}`);
  if (!data) throw new Error(`secret not found: ${path}`);

  await writeAudit({
    action: "secret_get",
    client: input.client,
    detail: {
      path,
      version: data.version,
      // never include value
    },
  });

  return data as SecretRecord;
}

export async function secretList(
  input: SecretListInput,
): Promise<SecretListItem[]> {
  assertClient(input.client);
  const limit = clampLimit(
    input.limit,
    SECRET_LIST_DEFAULT_LIMIT,
    SECRET_LIST_MAX_LIMIT,
  );

  const db = getDb();
  // Explicit columns — never select value
  let q = db
    .from("home_secrets")
    .select("id, path, metadata, version, updated_at")
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (input.prefix) {
    const prefix = normalizePath(input.prefix);
    q = q.or(`path.eq.${prefix},path.like.${prefix}/%`);
  }

  const { data, error } = await q;
  if (error) throw new Error(`secret_list failed: ${error.message}`);

  const items: SecretListItem[] = (data ?? []).map((row) => ({
    id: row.id as string,
    path: row.path as string,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    version: row.version as number,
    updated_at: row.updated_at as string,
  }));

  await writeAudit({
    action: "secret_list",
    client: input.client,
    detail: {
      prefix: input.prefix ?? null,
      count: items.length,
      limit,
    },
  });

  return items;
}

export async function secretDelete(
  input: SecretDeleteInput,
): Promise<{ deleted: true; path: string }> {
  assertClient(input.client);
  const path = normalizePath(input.path);

  const db = getDb();
  const { data, error } = await db
    .from("home_secrets")
    .delete()
    .eq("path", path)
    .select("id")
    .maybeSingle();

  if (error) throw new Error(`secret_delete failed: ${error.message}`);
  if (!data) throw new Error(`secret not found: ${path}`);

  await writeAudit({
    action: "secret_delete",
    client: input.client,
    detail: { path },
  });

  return { deleted: true, path };
}
