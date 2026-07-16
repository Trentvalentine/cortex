/** Cortex Memory Control Plane — shared types (v1 + P2.1 Shared Home). */

export type MemoryTier = "short" | "mid" | "long";

export type ClientId = "claude" | "grok" | "phone" | "cortex";

export type AuditAction =
  | "retain"
  | "recall"
  | "search"
  | "promote"
  | "pin"
  | "home_put"
  | "home_get"
  | "home_list"
  | "home_delete"
  | "home_search"
  | "secret_put"
  | "secret_get"
  | "secret_list"
  | "secret_delete";

/** Non-secret Shared Home namespaces (closed seed list). */
export type HomeNamespace =
  | "agents"
  | "people"
  | "engines"
  | "workflows"
  | "terminology"
  | "dashboards"
  | "notes";

export type HomeContentType = "text" | "markdown" | "json";

export const HOME_NAMESPACES: readonly HomeNamespace[] = [
  "agents",
  "people",
  "engines",
  "workflows",
  "terminology",
  "dashboards",
  "notes",
] as const;

export interface Memory {
  id: string;
  content: string;
  tier: MemoryTier;
  client: ClientId;
  session_id: string | null;
  project_id: string | null;
  pinned: boolean;
  tags: string[] | null;
  source_ids: string[] | null;
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  action: AuditAction;
  client: string;
  memory_id: string | null;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface RetainInput {
  content: string;
  tier?: MemoryTier;
  session_id?: string | null;
  project_id?: string | null;
  client: ClientId;
}

export interface RecallInput {
  session_id?: string | null;
  project_id?: string | null;
  client: ClientId;
}

export interface SearchInput {
  query: string;
  client: ClientId;
}

export interface PinInput {
  memory_id: string;
  client: ClientId;
}

export interface PromoteInput {
  memory_id: string;
  tier: MemoryTier;
  client: ClientId;
}

/** Pull-based recall payload — truncated for token budget. */
export interface RecallResult {
  short_term: Array<{
    id: string;
    content: string;
    tier: MemoryTier;
    session_id: string | null;
    created_at: string;
  }>;
  pinned_long: Array<{
    id: string;
    content: string;
    tier: MemoryTier;
    session_id: string | null;
    created_at: string;
  }>;
}

export interface SearchHit {
  id: string;
  content: string;
  tier: MemoryTier;
  session_id: string | null;
  project_id: string | null;
  created_at: string;
  rank: number;
}

// --- Shared Home ---

export interface HomeEntry {
  id: string;
  namespace: HomeNamespace;
  path: string;
  content: string;
  content_type: HomeContentType;
  metadata: Record<string, unknown>;
  client: ClientId;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface HomeListItem {
  id: string;
  namespace: HomeNamespace;
  path: string;
  content_type: HomeContentType;
  preview: string;
  metadata: Record<string, unknown>;
  version: number;
  updated_at: string;
}

export interface HomeSearchHit {
  id: string;
  namespace: HomeNamespace;
  path: string;
  content: string;
  content_type: HomeContentType;
  updated_at: string;
  rank: number;
}

export interface HomePutInput {
  namespace: HomeNamespace | string;
  path: string;
  content: string;
  content_type?: HomeContentType;
  metadata?: Record<string, unknown>;
  client: ClientId;
}

export interface HomeGetInput {
  namespace: HomeNamespace | string;
  path: string;
  client: ClientId;
}

export interface HomeListInput {
  namespace: HomeNamespace | string;
  prefix?: string | null;
  limit?: number;
  client: ClientId;
}

export interface HomeDeleteInput {
  namespace: HomeNamespace | string;
  path: string;
  client: ClientId;
}

export interface HomeSearchInput {
  query: string;
  namespace?: HomeNamespace | string | null;
  client: ClientId;
}

export interface SecretRecord {
  id: string;
  path: string;
  value: string;
  metadata: Record<string, unknown>;
  client: ClientId;
  version: number;
  created_at: string;
  updated_at: string;
}

/** List/metadata shape — never includes value. */
export interface SecretListItem {
  id: string;
  path: string;
  metadata: Record<string, unknown>;
  version: number;
  updated_at: string;
}

export interface SecretPutInput {
  path: string;
  value: string;
  metadata?: Record<string, unknown>;
  client: ClientId;
}

export interface SecretGetInput {
  path: string;
  client: ClientId;
}

export interface SecretListInput {
  prefix?: string | null;
  limit?: number;
  client: ClientId;
}

export interface SecretDeleteInput {
  path: string;
  client: ClientId;
}

export const RECALL_SHORT_LIMIT = 5;
export const RECALL_PINNED_LIMIT = 5;
export const RECALL_TRUNCATE_CHARS = 200;
export const SEARCH_LIMIT = 20;

export const HOME_LIST_DEFAULT_LIMIT = 50;
export const HOME_LIST_MAX_LIMIT = 100;
export const HOME_SEARCH_LIMIT = 20;
export const HOME_PREVIEW_CHARS = 120;
export const HOME_PATH_MAX = 512;
export const HOME_CONTENT_MAX = 256 * 1024;
export const SECRET_LIST_DEFAULT_LIMIT = 50;
export const SECRET_LIST_MAX_LIMIT = 100;
