-- Cortex P2.1 — Shared Home namespaces + isolated secrets
-- Apply via Supabase SQL editor or CLI after 001_init.sql.
-- Schema only lives under db/migrations/.

-- ---------------------------------------------------------------------------
-- home_entries: durable shared knowledge (non-secret namespaces)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS home_entries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace     text NOT NULL
                  CHECK (namespace IN (
                    'agents', 'people', 'engines', 'workflows',
                    'terminology', 'dashboards', 'notes'
                  )),
  path          text NOT NULL,
  content       text NOT NULL,
  content_type  text NOT NULL DEFAULT 'text'
                  CHECK (content_type IN ('text', 'markdown', 'json')),
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
  client        text NOT NULL
                  CHECK (client IN ('claude', 'grok', 'phone', 'cortex')),
  version       int  NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (namespace, path)
);

-- FTS on content + path (secrets never live here)
ALTER TABLE home_entries
  ADD COLUMN IF NOT EXISTS content_tsv tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(content, '') || ' ' || coalesce(path, ''))
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_home_entries_ns_path
  ON home_entries (namespace, path);

CREATE INDEX IF NOT EXISTS idx_home_entries_ns_updated
  ON home_entries (namespace, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_home_entries_tsv
  ON home_entries
  USING gin (content_tsv);

-- ---------------------------------------------------------------------------
-- home_secrets: isolated; never joined into home FTS / home_list content
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS home_secrets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path          text NOT NULL UNIQUE,
  value         text NOT NULL,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
  client        text NOT NULL
                  CHECK (client IN ('claude', 'grok', 'phone', 'cortex')),
  version       int  NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_home_secrets_updated
  ON home_secrets (updated_at DESC);

-- ---------------------------------------------------------------------------
-- audit_log: expand allowed actions for Shared Home
-- ---------------------------------------------------------------------------
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_action_check;

ALTER TABLE audit_log
  ADD CONSTRAINT audit_log_action_check
  CHECK (action IN (
    'retain', 'recall', 'search', 'promote', 'pin',
    'home_put', 'home_get', 'home_list', 'home_delete', 'home_search',
    'secret_put', 'secret_get', 'secret_list', 'secret_delete'
  ));

-- ---------------------------------------------------------------------------
-- RLS (single-tenant prototype; Control Plane uses service role)
-- ---------------------------------------------------------------------------
ALTER TABLE home_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE home_secrets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS home_entries_select ON home_entries;
CREATE POLICY home_entries_select ON home_entries
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS home_entries_insert ON home_entries;
CREATE POLICY home_entries_insert ON home_entries
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS home_entries_update ON home_entries;
CREATE POLICY home_entries_update ON home_entries
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS home_entries_delete ON home_entries;
CREATE POLICY home_entries_delete ON home_entries
  FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS home_secrets_select ON home_secrets;
CREATE POLICY home_secrets_select ON home_secrets
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS home_secrets_insert ON home_secrets;
CREATE POLICY home_secrets_insert ON home_secrets
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS home_secrets_update ON home_secrets;
CREATE POLICY home_secrets_update ON home_secrets
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS home_secrets_delete ON home_secrets;
CREATE POLICY home_secrets_delete ON home_secrets
  FOR DELETE TO anon, authenticated USING (true);
