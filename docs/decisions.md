# Decisions log

Running record of locked decisions. Newest at top. Every entry dated.
An agent proposing to reverse one of these must flag it here first.

---

## 2026-07-10 — v1 scope locked

- **Goal / acceptance test:** switch Claude Desktop <-> Grok-Build, new tool
  calls `recall`, gets last session context, no re-explaining. That is "done".
- **Build v1 only:** Control Plane (2 doors), `memories` + `audit_log`,
  single shared API key.
- **Build order:** MCP door first (Claude Desktop), HTTP door second (Grok/phone).
- **MCP transport:** remote HTTP/SSE. NOT stdio (dies on sleep, phone can't reach).
- **Hosting:** backend on Azure at cortex.desertecho.org; frontend separate.
  DB on Supabase (project rfloeeikqfbuxecskfto).
- **Keep-alive:** `GET /health` runs `SELECT 1`; external pinger (UptimeRobot
  or GitHub Action) hits it to defeat Azure idle + Supabase 7-day pause.
- **Repo:** ONE monorepo `cortex/`, cloned LOCAL, never in Google Drive.

### Deferred to phase 2 (do NOT build in v1)
- Dreaming Agent (manual promotion only in v1)
- Shared Home namespaces (agents/, secrets/, people/, engines/, etc.)
- Omi live feed
- Web OS Agents
- Vector / semantic search (full-text only in v1)
- Tag taxonomy + auto-tagging (`tags` column exists, logic is P2)
- Per-actor auth keys (single shared key in v1)

### Memory behavior (v1)
- `retain` defaults to tier = short.
- Promotion is MANUAL: tag -> mid, pin -> long. Dreaming automates in P2.
- Capture is BOTH auto session-summaries AND manual "remember this".
- `recall` returns 5 recent short-term + up to 5 pinned long-term, each
  truncated ~200 chars, PULL-BASED (not auto-injected every turn).
- Search: Postgres full-text on `content`. No vectors.

### MCP tools exposed (v1)
`retain` / `recall` / `search` / `pin` / `promote`

### Non-negotiables (carried from architecture doc)
1. One control plane, no side-door writes.
2. Audit row on every mutation.
3. Bounded reads, no full-table dumps.
4. Secrets isolated (moot in v1, no secrets store yet).

### Backend language — LOCKED
- Node / TypeScript. Chosen for strongest remote-MCP support.

### Open blockers
- Confirm Azure resource type (App Service F1 will choke; prefer B1s free
  VM or Container Apps min-replicas=1).

---

## 2026-07-10 — keep-alive + repo layout

- **Keep-alive method:** GitHub Action every 15m hits `GET {CORTEX_API_BASE}/health`.
  `/health` must touch Supabase (memories select limit 1) so both Azure idle and
  Supabase 7-day pause are covered. Secret: `CORTEX_API_BASE`.
- **Layout:** `db/migrations/` schema only; `backend/src/core/` single brain;
  `http/` + `mcp/` are doors only. No root scripts. One repo per project under Dev/.
