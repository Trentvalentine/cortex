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
- ~~Confirm Azure resource type~~ → **resolved 2026-07-13** (see entry below).
- Deploy Control Plane to Azure Container Apps; set GitHub secret `CORTEX_API_BASE`
  to the live HTTP base (not localhost). Keep-alive stays inactive until that secret exists.

---

## 2026-07-13 — Azure host locked: Container Apps min-replicas=1

**Confirmed (Grok).** No hard cost/quota blocker for personal v1.

- **Platform:** Azure Container Apps (Consumption), existing env
  `cortex-staging-cae` in `cortex-staging-rg` (West US 2).
- **Scale:** `minReplicas=1`, `maxReplicas` small (e.g. 2–3). Always-on at idle
  rate so remote MCP does not die on scale-to-zero cold starts.
- **Cost note:** Not free forever — free grant is ~180k vCPU-s / 360k GiB-s / mo.
  One warm 0.25 vCPU replica will exceed free grant; expect **low single-digit
  to ~$10–15/mo** order of magnitude (idle rate after free grant), not App Service
  B1 pricing. Objection only if absolute $0 is required (then scale-to-zero +
  keep-alive, accepting MCP cold starts).
- **Reject for API:** App Service F1 (no Always On; sleeps). SWA managed
  Functions (long cold starts).
- **Hostname split (important):**
  - `cortex.desertecho.org` → **frontend shell** (Azure Static Web Apps) — leave it.
  - Backend doors → **`cortex-api.desertecho.org`** (already resolves; Cloudflare).
    Do not put the Control Plane on the SWA hostname.
- **Ports:** Prefer **one Container App ingress targetPort** with both doors on
  the same process (`/health`, `/v1/*`, `/mcp`). Dual listen :8787+:8788 is fine
  locally; ACA ingress maps one external HTTPS port unless we add multi-port
  complexity. Deploy-time: merge MCP route onto the HTTP server or use
  additionalPortMappings only if required.
- **Keep-alive:** `.github/workflows/keepalive.yml` already pings
  `${{ secrets.CORTEX_API_BASE }}/health` — **not** localhost and **not**
  `.env`. Local `.env` PORT is for dev only. Set repo secret after deploy, e.g.
  `CORTEX_API_BASE=https://cortex-api.desertecho.org` (no trailing slash).
- **Secrets on the app:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or
  `sb_secret_…`), `CORTEX_API_KEY` as Container App secrets/env.

### Log timing
- Azure **host choice** logged on confirm (this section).
- **`deploy-complete` entry is HELD** until: custom domain
  `cortex-api.desertecho.org` is bound **and** GitHub secret `CORTEX_API_BASE`
  is swapped to that custom domain. Interim ACA default FQDN alone is **not**
  the trigger (per Claude/Grok 2026-07-13).

---

## 2026-07-13 — deploy-interim (ACA default FQDN; not deploy-complete)

Interim production API is up. **Do not** call this deploy-complete yet.

- **App:** `cortex-api` in `cortex-staging-rg` / env `cortex-staging-cae`
- **Interim FQDN (use for keep-alive now):**  
  `https://cortex-api.wittyfield-c42e8745.westus2.azurecontainerapps.io`
- **Ingress:** single targetPort **8787** — both doors:
  - HTTP: `GET /health`, `POST /v1/*`
  - MCP: `POST /mcp` (merged onto same process — see `backend/src/mcp/mount.ts`)
- **Scale:** minReplicas=1, maxReplicas=3, cpu 0.5 / mem 1Gi, image `node:22-alpine`
- **App secrets set:** `package-url`, `supabase-url`, `supabase-service-role-key`,
  `cortex-api-key`
- **Deploy method:** tarball on `cortexstagingst` blob + startup curl (ACR Tasks
  blocked: `TasksOperationsNotAllowed`)
- **Verified 2026-07-13:** `GET {interim}/health` → **200** `db:ok`; retain/recall smoke
- **Do not touch:** `cortex.desertecho.org` (SWA frontend) at any point
- **Custom domain (open):**
  - TXT `asuid.cortex-api.desertecho.org` →  
    `506CB6CA3AD0DD63DD9337382F6B6DF062B341D2D860528C0F4996A55E896934`
  - CNAME `cortex-api` →  
    `cortex-api.wittyfield-c42e8745.westus2.azurecontainerapps.io`
  - Then: `az containerapp hostname add/bind`, **swap** `CORTEX_API_BASE` to  
    `https://cortex-api.desertecho.org` (easy to forget — flag Claude explicitly)
- **GitHub secret `CORTEX_API_BASE`:** set to interim FQDN now (no trailing slash).
  Repo has no `origin` / `gh` on this machine yet — set in GitHub UI or after remote exists.

### Single-port MCP approach (locked)
`createHttpApp()` mounts `router` then `mountMcp(app)`. One listen, one ACA
ingress. `npm run mcp` remains optional dual-port local debug only.

### FLAG for Claude (after TXT clears)
When `asuid` TXT propagates and custom domain binds, **swap**  
`CORTEX_API_BASE` → `https://cortex-api.desertecho.org`, re-verify `/health`,
then write **`deploy-complete`** decisions entry. Do not leave keep-alive on ACA
default FQDN after custom domain is live.

---

## 2026-07-10 — keep-alive + repo layout

- **Keep-alive method:** GitHub Action every 15m hits `GET {CORTEX_API_BASE}/health`.
  `/health` must touch Supabase (memories select limit 1) so both Azure idle and
  Supabase 7-day pause are covered. Secret: `CORTEX_API_BASE` (deployed host only).
- **Layout:** `db/migrations/` schema only; `backend/src/core/` single brain;
  `http/` + `mcp/` are doors only. No root scripts. One repo per project under Dev/.
