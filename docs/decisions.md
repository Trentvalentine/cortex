# Decisions log

Running record of locked decisions. Newest at top. Every entry dated.
An agent proposing to reverse one of these must flag it here first.

---

## 2026-07-14 — Full OS architecture + Option A engines

**Clarifies** the 2026-07-13 hostname split. Does **not** forbid engines or the OS shell.

### Hostname split (what is locked)
- `cortex.desertecho.org` → **frontend shell only** (Azure Static Web Apps `cortex-os-staging`).
- `cortex-api.desertecho.org` → **Control Plane** (Container Apps): memory, Shared Home, secrets, MCP.
- Do **not** host the Control Plane process on the SWA hostname (cold starts / no always-on MCP).

### What is allowed (and required for full OS)
- Modules/engines **online** as separate services (Hermes, Specter, Aegis, …).
- Shell calling engines **directly** by URL (**Option A** — chosen 2026-07-14).
- Shell calling control plane for memory/home/secrets only under Option A.
- Later Option B (API gateway on control plane) if CORS/auth force it — not default.

### Option A (locked for this phase)
| Client traffic | Destination |
|----------------|-------------|
| Memory / home / secrets / MCP | `https://cortex-api.desertecho.org` |
| Engines | Per-engine URLs in `cloud/cortex-env.*.json` (shell → engine direct) |

### Frontend in monorepo
- Shell lives under `frontend/` (imported from live SWA + legacy assets).
- Production env: `frontend/cloud/cortex-env.production.json`.
- Engines missing DNS/service show **Offline** in UI — do not pretend SWA `/api/*` is the OS backend.

### Supersedes misreadings
- “Do not touch SWA” meant: do not replace shell with API, not “ignore frontend forever.”
- “Phase 2 deferred engines” no longer blocks bringing engines online under Option A.

---

## 2026-07-14 — P2.1 Shared Home namespaces opened

**Build now:** Shared Home as first P2 slice. Heavy emphasis on namespaces.

### Locked
- Shared Home is **logical namespaces + paths in Postgres**, not a host filesystem under `/home/cortex`.
- **Separate from session memories:** `memories` = short/mid/long working memory; `home_entries` = durable structured knowledge.
- **Seeded namespaces (closed list):** `agents`, `people`, `engines`, `workflows`, `terminology`, `dashboards`, `notes`.
- **`secrets` isolated:** table `home_secrets`; tools `secret_*` only; values never in `home_search`, list dumps, or audit `detail`.
- Path rules: relative, no `..`, max 512; content max 256 KiB; content_type `text|markdown|json`.
- MCP tools: `home_put|get|list|delete|search` + `secret_put|get|list|delete`. HTTP: `/v1/home/*`, `/v1/secrets/*`.
- Non-negotiables unchanged: one control plane, audit every mutation, bounded reads, secrets isolated.
- Migration: `db/migrations/002_shared_home.sql`. Control plane version **0.2.0**.

### Still deferred (later P2)
- Dreaming Agent (auto-promotion)
- Omi live feed
- Web OS Agents
- Vector / semantic search
- Tag taxonomy + auto-tagging
- Per-actor auth keys
- Azure Key Vault for secrets (table isolation first)

### Supersedes
- "Deferred to phase 2 — Shared Home namespaces" from 2026-07-10 is **opened for this slice only**.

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

### Deferred to phase 2 (historical — see 2026-07-14 for Shared Home open)
- Dreaming Agent (manual promotion only in v1)
- ~~Shared Home namespaces~~ → **opened P2.1 (2026-07-14)**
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
4. Secrets isolated (P2.1: `home_secrets` + `secret_*` tools).

### Backend language — LOCKED
- Node / TypeScript. Chosen for strongest remote-MCP support.

### Open blockers
- ~~Confirm Azure resource type~~ → **resolved 2026-07-13** (see entry below).
- Deploy Control Plane to Azure Container Apps; set GitHub secret `CORTEX_API_BASE`
  to the live HTTP base (not localhost). Keep-alive stays inactive until that secret exists.

---

## 2026-07-13 â€” Azure host locked: Container Apps min-replicas=1

**Confirmed (Grok).** No hard cost/quota blocker for personal v1.

- **Platform:** Azure Container Apps (Consumption), existing env
  `cortex-staging-cae` in `cortex-staging-rg` (West US 2).
- **Scale:** `minReplicas=1`, `maxReplicas` small (e.g. 2â€“3). Always-on at idle
  rate so remote MCP does not die on scale-to-zero cold starts.
- **Cost note:** Not free forever â€” free grant is ~180k vCPU-s / 360k GiB-s / mo.
  One warm 0.25 vCPU replica will exceed free grant; expect **low single-digit
  to ~$10â€“15/mo** order of magnitude (idle rate after free grant), not App Service
  B1 pricing. Objection only if absolute $0 is required (then scale-to-zero +
  keep-alive, accepting MCP cold starts).
- **Reject for API:** App Service F1 (no Always On; sleeps). SWA managed
  Functions (long cold starts).
- **Hostname split (important):**
  - `cortex.desertecho.org` â†’ **frontend shell** (Azure Static Web Apps) â€” leave it.
  - Backend doors â†’ **`cortex-api.desertecho.org`** (already resolves; Cloudflare).
    Do not put the Control Plane on the SWA hostname.
- **Ports:** Prefer **one Container App ingress targetPort** with both doors on
  the same process (`/health`, `/v1/*`, `/mcp`). Dual listen :8787+:8788 is fine
  locally; ACA ingress maps one external HTTPS port unless we add multi-port
  complexity. Deploy-time: merge MCP route onto the HTTP server or use
  additionalPortMappings only if required.
- **Keep-alive:** `.github/workflows/keepalive.yml` already pings
  `${{ secrets.CORTEX_API_BASE }}/health` â€” **not** localhost and **not**
  `.env`. Local `.env` PORT is for dev only. Set repo secret after deploy, e.g.
  `CORTEX_API_BASE=https://cortex-api.desertecho.org` (no trailing slash).
- **Secrets on the app:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or
  `sb_secret_â€¦`), `CORTEX_API_KEY` as Container App secrets/env.

### Log timing
- Azure **host choice** logged on confirm (this section).
- **`deploy-complete`** written when custom domain is bound and `/health` is
  green on it (see next entry). GitHub Actions secret may still need a one-click
  set if PAT lacks `actions` scope.

---

## 2026-07-13 â€” deploy-complete (Control Plane live on custom domain)

**Done.** Custom domain bound; production URL is the custom host.

| Item | Value |
|------|--------|
| **App** | `cortex-api` / `cortex-staging-rg` / env `cortex-staging-cae` |
| **Production URL** | `https://cortex-api.desertecho.org` |
| **ACA default (still valid)** | `https://cortex-api.wittyfield-c42e8745.westus2.azurecontainerapps.io` |
| **TLS** | Managed cert `mc-cortex-staging-cortex-api-deser-1949`, bindingType **SniEnabled** |
| **Ingress** | targetPort **8787** â€” `GET /health`, `POST /v1/*`, `POST /mcp` |
| **Scale** | minReplicas=1, maxReplicas=3, node:22-alpine |
| **App secrets** | `package-url`, `supabase-url`, `supabase-service-role-key`, `cortex-api-key` |
| **DNS** | TXT `asuid.cortex-api` + CNAME `cortex-api` â†’ ACA FQDN |
| **Do not touch** | `cortex.desertecho.org` (SWA frontend) |

### Verified
- `GET https://cortex-api.desertecho.org/health` â†’ **200** `ok` / `db:ok` (2026-07-13)
- Retain/recall previously verified on ACA host (same app)

### CORTEX_API_BASE (keep-alive)
**Required value (no trailing slash):**
```
https://cortex-api.desertecho.org
```
GitHub Actions secret set via API **failed** (PAT: â€œResource not accessible by
personal access tokenâ€ â€” needs Actions secrets write). **Trent/Claude:** set
manually in `Trentvalentine/cortex` â†’ Settings â†’ Secrets â†’ Actions, or use a
token with `actions:write`. Workflow: `.github/workflows/keepalive.yml`.

### Single-port MCP approach (locked)
`createHttpApp()` mounts `router` then `mountMcp(app)`. One listen, one ACA
ingress. `npm run mcp` remains optional dual-port local debug only.

### Deploy method note
Tarball on `cortexstagingst` blob + startup curl (ACR Tasks blocked:
`TasksOperationsNotAllowed`).

---

## 2026-07-10 â€” keep-alive + repo layout

- **Keep-alive method:** GitHub Action every 15m hits `GET {CORTEX_API_BASE}/health`.
  `/health` must touch Supabase (memories select limit 1) so both Azure idle and
  Supabase 7-day pause are covered. Secret: `CORTEX_API_BASE` (deployed host only).
- **Layout:** `db/migrations/` schema only; `backend/src/core/` single brain;
  `http/` + `mcp/` are doors only. No root scripts. One repo per project under Dev/.

