# Shared Home (P2.1)

Path-addressable durable knowledge for all Cortex clients. Complements session **memories** (short/mid/long); does not replace them.

## Model

| Concept | Meaning |
|---------|---------|
| Namespace | Top-level bucket (`agents`, `people`, …) |
| Path | Relative key inside a namespace (`trent`, `cortex/identity`) |
| Full address | `namespace/path` e.g. `people/trent` |

Secrets use a **separate** store (`home_secrets`). They never appear in `home_search` or home list full content, and audit rows never include secret values.

## Seeded namespaces

| Namespace | Use for |
|-----------|---------|
| `agents` | Agent definitions, prompts, roles |
| `people` | People / relationship notes |
| `engines` | Engine and tool configs |
| `workflows` | Runbooks and workflow defs |
| `terminology` | Glossary |
| `dashboards` | Dashboard specs / error snapshots |
| `notes` | Catch-all durable notes |
| `secrets` | Credentials — **only** via `secret_*` tools/routes |

Unknown namespaces are rejected.

## Path rules

- Relative only (no leading `/`)
- No `..` segments
- Max length 512
- Content max 256 KiB
- Content types: `text` | `markdown` | `json`

## MCP tools

| Tool | Role |
|------|------|
| `home_put` | Upsert entry |
| `home_get` | Read entry |
| `home_list` | List paths + short preview (bounded) |
| `home_delete` | Delete entry |
| `home_search` | FTS over home only |
| `secret_put` / `secret_get` / `secret_list` / `secret_delete` | Isolated secrets |

## HTTP

`POST /v1/home/{put,get,list,delete,search}` and `POST /v1/secrets/{put,get,list,delete}` with API key.

## Examples

```json
// home_put
{ "namespace": "people", "path": "trent", "content": "Owner of Cortex.", "content_type": "markdown" }

// home_list
{ "namespace": "agents", "prefix": "cortex" }

// secret_put (value never audited)
{ "path": "api/openai", "value": "sk-..." }
```

## Relation to session memory

- Use **retain/recall** for session context and short-lived notes.
- Use **home_*** for durable shared structure (identity, people, runbooks).
- Do not store secrets in home entries or memories — use **secret_***.
