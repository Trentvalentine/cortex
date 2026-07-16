# Apply Shared Home migration (required for `/v1/home/*`)

Control plane **0.2.0** is live, but Supabase still needs schema:

```
home_put failed: Could not find the table 'public.home_entries' in the schema cache
```

## Steps

1. Open Supabase project `rfloeeikqfbuxecskfto` → **SQL Editor**.
2. Paste and run the full file:

   `db/migrations/002_shared_home.sql`

3. Confirm tables exist:

```sql
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('home_entries', 'home_secrets');
```

4. Smoke test:

```bash
curl -s -X POST https://cortex-api.desertecho.org/v1/home/put \
  -H "Authorization: Bearer $CORTEX_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"namespace":"notes","path":"smoke/p2","content":"ok","client":"grok"}'
```

Until this runs, memory/MCP still work; Shared Home returns 400.
