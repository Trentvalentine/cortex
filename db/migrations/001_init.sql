-- Cortex v1 — memories + audit_log
-- Apply via Supabase SQL editor or CLI. Schema only lives under db/migrations/.

-- extensions for gen_random_uuid + full-text helpers
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- memories
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS memories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content     text NOT NULL,
  tier        text NOT NULL DEFAULT 'short'
                CHECK (tier IN ('short', 'mid', 'long')),
  client      text NOT NULL
                CHECK (client IN ('claude', 'grok', 'phone', 'cortex')),
  session_id  text,
  project_id  text,
  pinned      boolean NOT NULL DEFAULT false,
  tags        text[],                          -- column exists; logic ignored in v1
  source_ids  uuid[],                          -- P2 Dreaming provenance
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memories_session_id
  ON memories (session_id);

CREATE INDEX IF NOT EXISTS idx_memories_project_id
  ON memories (project_id);

CREATE INDEX IF NOT EXISTS idx_memories_tier_created
  ON memories (tier, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_memories_pinned_created
  ON memories (created_at DESC)
  WHERE pinned = true;

-- Postgres full-text on content (no vectors in v1)
-- Generated tsvector column so PostgREST/Supabase textSearch works reliably
ALTER TABLE memories
  ADD COLUMN IF NOT EXISTS content_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce(content, ''))) STORED;

CREATE INDEX IF NOT EXISTS idx_memories_content_tsv
  ON memories
  USING gin (content_tsv);

-- ---------------------------------------------------------------------------
-- audit_log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action      text NOT NULL
                CHECK (action IN ('retain', 'recall', 'search', 'promote', 'pin')),
  client      text NOT NULL,
  memory_id   uuid REFERENCES memories (id) ON DELETE SET NULL,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at
  ON audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_action
  ON audit_log (action);

CREATE INDEX IF NOT EXISTS idx_audit_log_memory_id
  ON audit_log (memory_id);

-- ---------------------------------------------------------------------------
-- RLS: single-tenant prototype; service role bypasses RLS.
-- Anon policies for optional direct client use; Control Plane uses service key.
-- ---------------------------------------------------------------------------
ALTER TABLE memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS memories_all_service ON memories;
-- service_role bypasses RLS by default in Supabase; allow authenticated/anon
-- full access for single-key v1 if using anon from server only (prefer service role).
DROP POLICY IF EXISTS memories_select ON memories;
CREATE POLICY memories_select ON memories
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS memories_insert ON memories;
CREATE POLICY memories_insert ON memories
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS memories_update ON memories;
CREATE POLICY memories_update ON memories
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS audit_select ON audit_log;
CREATE POLICY audit_select ON audit_log
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS audit_insert ON audit_log;
CREATE POLICY audit_insert ON audit_log
  FOR INSERT TO anon, authenticated WITH CHECK (true);
