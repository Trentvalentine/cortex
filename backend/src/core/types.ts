/** Cortex Memory Control Plane — shared types (v1). */

export type MemoryTier = "short" | "mid" | "long";

export type ClientId = "claude" | "grok" | "phone" | "cortex";

export type AuditAction = "retain" | "recall" | "search" | "promote" | "pin";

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
  short_term: Array<{ id: string; content: string; tier: MemoryTier; session_id: string | null; created_at: string }>;
  pinned_long: Array<{ id: string; content: string; tier: MemoryTier; session_id: string | null; created_at: string }>;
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

export const RECALL_SHORT_LIMIT = 5;
export const RECALL_PINNED_LIMIT = 5;
export const RECALL_TRUNCATE_CHARS = 200;
export const SEARCH_LIMIT = 20;
