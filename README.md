# Cortex

**Cortex OS** — shell + Memory Control Plane + engines.

| Layer | URL | Host |
|-------|-----|------|
| **Shell** | https://cortex.desertecho.org | Azure Static Web Apps |
| **Control plane** | https://cortex-api.desertecho.org | Azure Container Apps |
| **Engines** | per-env URLs (Option A: shell → engine direct) | Separate services |
| **DB** | Supabase | memories, home_*, audit |

**v1 done:** Claude ↔ Grok `recall` via control plane.  
**P2.1:** Shared Home namespaces (code in repo; apply migration + deploy).  
**OS:** Shell in `frontend/`; engines online via direct URLs (Option A).

## Architecture (Option A)

```
Browser  →  cortex.desertecho.org (static shell)
              ├─ api_base  →  cortex-api.desertecho.org  (/health, /v1/*, /mcp)
              └─ engines.* →  Hermes, Specter, … (direct HTTPS)

Agents   →  cortex-api.desertecho.org/mcp
```

**Hostname split:** shell ≠ control plane. Engines are separate services, not forbade by that split.

## Layout

```
cortex/
├── README.md
├── docs/decisions.md
├── docs/shared-home.md
├── frontend/                  # OS shell (SWA)
│   ├── index.html
│   ├── cloud/                 # env JSON (production/staging/local)
│   └── *.js / *.css
├── db/migrations/
├── backend/                   # Control plane (Node)
└── .github/workflows/
```

Rules:

- One control plane brain: doors import `backend/src/core/` only.
- Schema only via `db/migrations/`.
- Shell never dual-writes memory; all durable memory/home goes through the API.

## Control plane (backend)

```bash
cd backend
cp .env.example .env
npm install
npm run dev   # PORT 8787 — HTTP + MCP
```

Migrations (Supabase SQL editor, in order):

1. `db/migrations/001_init.sql`
2. `db/migrations/002_shared_home.sql`

### HTTP

| Path | Role |
|------|------|
| `GET /health` | keep-alive |
| `POST /v1/retain\|recall\|search\|pin\|promote` | session memory |
| `POST /v1/home/*` | Shared Home |
| `POST /v1/secrets/*` | isolated secrets |
| `POST /mcp` | remote MCP |

Auth: `x-api-key` or `Authorization: Bearer` (`CORTEX_API_KEY`). `/health` public.

### MCP tools

Memory: `retain`, `recall`, `search`, `pin`, `promote`  
Home: `home_put`, `home_get`, `home_list`, `home_delete`, `home_search`  
Secrets: `secret_put`, `secret_get`, `secret_list`, `secret_delete`

## Frontend (shell)

```bash
# Static files — deploy to SWA cortex-os-staging
# Production env: frontend/cloud/cortex-env.production.json
```

- `api_base` → control plane  
- `engines.*` → direct engine URLs (Option A)  
- Missing engines: UI offline, not SWA `/api/*` 404s

## Engines (Option A)

Configured in `frontend/cloud/cortex-env.production.json`. Shell calls them **directly**.

| Key | Intended host (when online) |
|-----|------------------------------|
| `hermes` | https://cortex-hermes.desertecho.org |
| `specter_*` | https://cortex-specter.desertecho.org |
| `aegis` | https://cortex-aegis.desertecho.org |
| `omi` | https://app.omi.me (external) |

Bring each online as its own Container App (or stable URL), then set the env URL and redeploy SWA.

## Hosting ops

- RG: `cortex-staging-rg` / env `cortex-staging-cae` / West US 2  
- SWA: `cortex-os-staging`  
- ACA: `cortex-api`  
- Keep-alive: `.github/workflows/keepalive.yml` → `CORTEX_API_BASE`

## Phase status

| Item | Status |
|------|--------|
| Control plane memory + MCP | Live (deploy 0.2.0 for Shared Home) |
| Shared Home code | In repo — needs migration + deploy |
| Shell in monorepo | `frontend/` |
| Engines online | WIP — env URLs reserved; deploy Hermes first (P0) |
| Option B gateway | Deferred |
