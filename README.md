# Cortex

Memory Control Plane — shared persistent memory for Claude Desktop, Grok-Build, and phone clients.

**Acceptance test (v1):** switch Claude Desktop ↔ Grok-Build, call `recall`, get last session context without re-explaining. That is done.

## Layout

```
cortex/
├── README.md
├── docs/decisions.md          # locked decisions — read before changing scope
├── db/migrations/             # schema only lives here
├── backend/                   # Node / TypeScript Control Plane
│   └── src/
│       ├── core/              # all memory logic (single brain)
│       ├── http/              # HTTP door (Grok / phone) + /health
│       └── mcp/               # remote MCP door (Claude Desktop)
└── .github/workflows/         # keep-alive pinger
```

Rules:

- One control plane. Both doors import `backend/src/core/` only.
- No dual write paths. No root scripts. Schema only via `db/migrations/`.
- See `docs/decisions.md` for v1 scope and deferred work.

## Backend (local)

```bash
cd backend
cp .env.example .env   # fill SUPABASE_* and CORTEX_API_KEY
npm install
npm run dev            # HTTP on PORT (default 8787)
```

Apply migration once in Supabase SQL editor (or CLI): `db/migrations/001_init.sql`.

### Endpoints (HTTP door)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/health` | `SELECT 1` against Supabase — keep-alive target |
| POST | `/v1/retain` | body: content, tier?, session_id?, project_id?, client? |
| POST | `/v1/recall` | body: session_id?, project_id?, client? |
| POST | `/v1/search` | body: query, client? |
| POST | `/v1/pin` | body: memory_id, client? |
| POST | `/v1/promote` | body: memory_id, tier, client? |

Auth: header `x-api-key: <CORTEX_API_KEY>` (or `Authorization: Bearer …`). `/health` is open for keep-alive.

### MCP door (Claude Desktop)

Remote HTTP/SSE (not stdio), **same port as HTTP** (single ingress):

`POST /mcp` — tools: `retain`, `recall`, `search`, `pin`, `promote`

```bash
npm run dev            # both doors on PORT (default 8787)
# optional local dual-port debug only:
npm run mcp            # /mcp only on MCP_PORT
```

Point Claude Desktop at `https://<api-host>/mcp` with the shared API key.

## Keep-alive

`.github/workflows/keepalive.yml` pings `GET {CORTEX_API_BASE}/health` on a schedule so Azure idle + Supabase 7-day pause stay at bay. Repo secrets: `CORTEX_API_BASE` (e.g. `https://cortex-api.desertecho.org`).

## Hosting

- Backend: Azure (`cortex.desertecho.org` / API host)
- DB: Supabase project `rfloeeikqfbuxecskfto`
- Frontend shell: separate — not this repo’s job in v1

## Phase 2 (do not build yet)

Dreaming Agent, Shared Home, Omi, Web OS Agents, vectors, tag taxonomy, per-actor keys.
