import { Router, type Request, type Response } from "express";
import {
  healthCheckDb,
  homeDelete,
  homeGet,
  homeList,
  homePut,
  homeSearch,
  pin,
  promote,
  recall,
  retain,
  search,
  secretDelete,
  secretGet,
  secretList,
  secretPut,
  type ClientId,
  type MemoryTier,
} from "../core/index.js";
import { requireApiKey } from "./auth.js";

export const router = Router();

const CLIENTS = new Set<ClientId>(["claude", "grok", "phone", "cortex"]);

function parseClient(raw: unknown, fallback: ClientId = "cortex"): ClientId {
  if (typeof raw === "string" && CLIENTS.has(raw as ClientId)) {
    return raw as ClientId;
  }
  return fallback;
}

/**
 * GET /health
 * Keep-alive target. Runs a trivial Supabase read (SELECT-equivalent).
 * Public — no API key (UptimeRobot / GitHub Actions).
 */
router.get("/health", async (_req: Request, res: Response) => {
  const started = Date.now();
  const db = await healthCheckDb();
  const body = {
    ok: db.ok,
    version: "0.3.3",
    service: "cortex-control-plane",
    features: ["memory", "shared-home", "secrets"],
    db: db.ok ? "ok" : "error",
    error: db.ok ? undefined : db.error,
    ms: Date.now() - started,
    ts: new Date().toISOString(),
  };
  res.status(db.ok ? 200 : 503).json(body);
});

// --- Memory door (HTTP) — same handlers as MCP ---

router.post("/v1/retain", requireApiKey, async (req: Request, res: Response) => {
  try {
    const memory = await retain({
      content: String(req.body?.content ?? ""),
      tier: req.body?.tier as MemoryTier | undefined,
      session_id: req.body?.session_id ?? null,
      project_id: req.body?.project_id ?? null,
      client: parseClient(req.body?.client, "grok"),
    });
    res.status(201).json(memory);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/recall", requireApiKey, async (req: Request, res: Response) => {
  try {
    const result = await recall({
      session_id: req.body?.session_id ?? req.query.session_id ?? null,
      project_id: req.body?.project_id ?? req.query.project_id ?? null,
      client: parseClient(req.body?.client ?? req.query.client, "grok"),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/search", requireApiKey, async (req: Request, res: Response) => {
  try {
    const hits = await search({
      query: String(req.body?.query ?? ""),
      client: parseClient(req.body?.client, "grok"),
    });
    res.json({ results: hits });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/pin", requireApiKey, async (req: Request, res: Response) => {
  try {
    const memory = await pin({
      memory_id: String(req.body?.memory_id ?? ""),
      client: parseClient(req.body?.client, "grok"),
    });
    res.json(memory);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/promote", requireApiKey, async (req: Request, res: Response) => {
  try {
    const memory = await promote({
      memory_id: String(req.body?.memory_id ?? ""),
      tier: req.body?.tier as MemoryTier,
      client: parseClient(req.body?.client, "cortex"),
    });
    res.json(memory);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// --- Shared Home door ---

router.post("/v1/home/put", requireApiKey, async (req: Request, res: Response) => {
  try {
    const entry = await homePut({
      namespace: String(req.body?.namespace ?? ""),
      path: String(req.body?.path ?? ""),
      content: String(req.body?.content ?? ""),
      content_type: req.body?.content_type,
      metadata: req.body?.metadata,
      client: parseClient(req.body?.client, "grok"),
    });
    res.status(201).json(entry);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Alias PUT for rest-ish clients
router.put("/v1/home/put", requireApiKey, async (req: Request, res: Response) => {
  try {
    const entry = await homePut({
      namespace: String(req.body?.namespace ?? ""),
      path: String(req.body?.path ?? ""),
      content: String(req.body?.content ?? ""),
      content_type: req.body?.content_type,
      metadata: req.body?.metadata,
      client: parseClient(req.body?.client, "grok"),
    });
    res.status(200).json(entry);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/home/get", requireApiKey, async (req: Request, res: Response) => {
  try {
    const entry = await homeGet({
      namespace: String(req.body?.namespace ?? req.query.namespace ?? ""),
      path: String(req.body?.path ?? req.query.path ?? ""),
      client: parseClient(req.body?.client ?? req.query.client, "grok"),
    });
    res.json(entry);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/home/list", requireApiKey, async (req: Request, res: Response) => {
  try {
    const items = await homeList({
      namespace: String(req.body?.namespace ?? req.query.namespace ?? ""),
      prefix: req.body?.prefix ?? req.query.prefix ?? null,
      limit: req.body?.limit != null ? Number(req.body.limit) : undefined,
      client: parseClient(req.body?.client ?? req.query.client, "grok"),
    });
    res.json({ items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/home/delete", requireApiKey, async (req: Request, res: Response) => {
  try {
    const result = await homeDelete({
      namespace: String(req.body?.namespace ?? ""),
      path: String(req.body?.path ?? ""),
      client: parseClient(req.body?.client, "grok"),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/home/search", requireApiKey, async (req: Request, res: Response) => {
  try {
    const results = await homeSearch({
      query: String(req.body?.query ?? ""),
      namespace: req.body?.namespace ?? null,
      client: parseClient(req.body?.client, "grok"),
    });
    res.json({ results });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// --- Secrets door (isolated; never audit values) ---

router.post("/v1/secrets/put", requireApiKey, async (req: Request, res: Response) => {
  try {
    const item = await secretPut({
      path: String(req.body?.path ?? ""),
      value: String(req.body?.value ?? ""),
      metadata: req.body?.metadata,
      client: parseClient(req.body?.client, "grok"),
    });
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/secrets/get", requireApiKey, async (req: Request, res: Response) => {
  try {
    const secret = await secretGet({
      path: String(req.body?.path ?? req.query.path ?? ""),
      client: parseClient(req.body?.client ?? req.query.client, "grok"),
    });
    res.json(secret);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/secrets/list", requireApiKey, async (req: Request, res: Response) => {
  try {
    const items = await secretList({
      prefix: req.body?.prefix ?? req.query.prefix ?? null,
      limit: req.body?.limit != null ? Number(req.body.limit) : undefined,
      client: parseClient(req.body?.client ?? req.query.client, "grok"),
    });
    res.json({ items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post("/v1/secrets/delete", requireApiKey, async (req: Request, res: Response) => {
  try {
    const result = await secretDelete({
      path: String(req.body?.path ?? ""),
      client: parseClient(req.body?.client, "grok"),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// ─── Dashboard shell routes ───────────────────────────────────────────────────
// Called by Cortex OS frontend via apiUrl() → cortex-api.desertecho.org.

// /api/personal/state — full read/write via home store (namespace "personal")
router.get("/api/personal/state", async (_req: Request, res: Response) => {
  try {
    const entry = await homeGet({
      namespace: "dashboards",
      path: "cortex/personal-state",
      client: "cortex",
    });
    if (!entry) {
      res.json({});
      return;
    }
    res.json(JSON.parse(entry.content));
  } catch {
    res.json({});
  }
});

router.post("/api/personal/state", async (req: Request, res: Response) => {
  try {
    await homePut({
      namespace: "dashboards",
      path: "cortex/personal-state",
      content: JSON.stringify(req.body ?? {}),
      content_type: "json",
      client: "cortex",
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Stub helper — returns a 200 JSON response the frontend treats as "offline".
function offline(service: string) {
  return (_req: Request, res: Response) => {
    res.json({ error: "service-offline", service, ok: false });
  };
}

// Engines (Aegis / Specter / Shroud / Synapse / Nexus)
router.get("/api/engines/status", offline("engines"));
router.post("/api/engines/ensure", offline("engines"));

// Specter AI
router.get("/api/specter/health", offline("specter"));

// Equipment / MVD / Integrations
router.get("/api/equipment/data", offline("equipment"));
router.get("/api/equipment/tracker", offline("equipment"));
router.post("/api/integrations/auth", offline("integrations"));
router.post("/api/integrations/reauth", offline("integrations"));
// NEW v0.3.2 — GET was missing, caused visible "Could not load integrations: HTTP 404"
router.get("/api/integrations/auth", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", integrations: [], failing_count: 0 });
});
router.get("/api/mvd/status", offline("mvd"));
router.post("/api/mvd/login", offline("mvd"));
router.post("/api/mvd/lookup", offline("mvd"));
router.post("/api/mvd/logout", offline("mvd"));

// Blucor
router.get("/api/blucor/projects", (_req: Request, res: Response) => {
  res.json({ count: 0, by_stage: {}, projects: [], error: "service-offline" });
});
router.get("/api/blucor/cache-status", offline("blucor"));
router.post("/api/blucor/refresh", offline("blucor"));
router.get("/api/blucor/employees", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", employees: [], count: 0, termination_count: 0 });
});
router.get("/api/blucor/employee/:id", offline("blucor"));
router.get("/api/blucor/employee/:id/projects", offline("blucor"));

// Swarm intelligence
router.get("/api/swarm/intelligence", offline("swarm"));
router.get("/api/swarm/dashboard", offline("swarm"));

// Daily brief / church / family
router.get("/api/daily-brief", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", sections: [], generated_at: null });
});
router.get("/api/brief/manifest", offline("brief"));
router.get("/api/daily-brief/archive", offline("brief"));
router.get("/api/church/appointments", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", appointments: [] });
});
router.get("/api/family/health", offline("family"));

// Approvals
router.get("/api/approvals/queue", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", pending: [], approved: [], rejected: [] });
});
router.post("/api/approvals/request", offline("approvals"));

// Automation / Delegation
router.get("/api/automation/ops", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", ops: [], active: 0, queued: 0 });
});
router.get("/api/delegation/config", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", agents: [], rules: [] });
});

// Equipment assets / EDA ops
router.get("/api/equipment/assets", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", assets: [], fleet: [], equipment: [], fleet_count: 0, equipment_count: 0, total: 0 });
});
router.get("/api/equipment/eda-ops", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", latest_run: null, runs: [] });
});

// Privacy
router.get("/api/privacy/summary", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", by_status: {}, total: 0 });
});

// Radiant vault
router.get("/api/radiant/vault", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", entries: [], tags: [] });
});
router.post("/api/radiant/vault", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", ok: false });
});
router.get("/api/radiant/export/obsidian", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", markdown: "", filename: "vault-export.md" });
});

// Reimbursement
router.get("/api/reimbursement/status", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", submitted: [], pending: 0, approved: 0 });
});

// Revenue
router.get("/api/revenue/engine", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", products: [], subscriptions: [], mrr: 0 });
});
router.get("/api/revenue/pulse", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", recent: [], total_today: 0, total_month: 0 });
});
router.post("/api/revenue/product", offline("revenue"));
router.post("/api/revenue/sale", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", ok: false, personal: null });
});
router.post("/api/revenue/seed", offline("revenue"));
router.post("/api/revenue/transaction", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", ok: false, id: null });
});

// Vault (file storage)
router.get("/api/vault/files", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", files: [] });
});
router.post("/api/vault/upload", offline("vault"));
router.get("/api/vault/download/:id", offline("vault"));

// NEW v0.3.2 — geocode was missing, caused silent fetch errors on project map
router.get("/api/geocode", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", lat: null, lon: null });
});

// ── NEW v0.3.3 ────────────────────────────────────────────────────────────────

// Blucor pages added in Vite rewrite (new routes not in v0.3.2)
router.get("/api/blucor/employees/terminations", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", terminations: [] });
});
router.get("/api/blucor/equipment", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", equipment: [] });
});
router.get("/api/blucor/equipment/service", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", service_items: [] });
});
router.get("/api/blucor/equipment/registration", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", registrations: [] });
});
router.get("/api/blucor/equipment/location", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", locations: [] });
});
router.get("/api/blucor/reimbursement", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", reimbursements: [], pending_count: 0, total_amount: 0 });
});
router.get("/api/blucor/equipment/ops", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", ops: [] });
});

// Integrations auth status — called by Integrations settings page
router.get("/api/integrations/auth", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", integrations: [], failing_count: 0 });
});

// Brief — called by Dashboard/Brief page
router.get("/api/brief", (_req: Request, res: Response) => {
  res.json({ error: "service-offline", sections: [], date: null });
});

// REST-style home — frontend api.ts uses /api/home/... not /v1/home/...
// Namespace "dashboards" is the allowed shared namespace for UI state.
// search must be registered before /:key or "search" gets captured as a key param
router.get("/api/home/search", async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q ?? "");
    const results = await homeSearch({ query: q, namespace: "dashboards", client: "cortex" });
    res.json({ keys: results });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err), keys: [] });
  }
});
router.get("/api/home", async (req: Request, res: Response) => {
  try {
    const prefix = req.query.prefix ? String(req.query.prefix) : null;
    const items = await homeList({ namespace: "dashboards", prefix, client: "cortex" });
    res.json({ keys: items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err), keys: [] });
  }
});
router.get("/api/home/:key", async (req: Request, res: Response) => {
  try {
    const entry = await homeGet({ namespace: "dashboards", path: req.params.key, client: "cortex" });
    if (!entry) { res.status(404).json({ error: "not-found" }); return; }
    res.json(entry);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
router.put("/api/home/:key", async (req: Request, res: Response) => {
  try {
    const entry = await homePut({
      namespace: "dashboards",
      path: req.params.key,
      content: String(req.body?.value ?? ""),
      client: "cortex",
    });
    res.json(entry);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
router.delete("/api/home/:key", async (req: Request, res: Response) => {
  try {
    const result = await homeDelete({ namespace: "dashboards", path: req.params.key, client: "cortex" });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// REST-style secrets — stubs until home_secrets DB table is provisioned.
// Store secrets in dashboards namespace under "secrets/" prefix as a functional workaround.
router.get("/api/secrets", async (_req: Request, res: Response) => {
  try {
    const items = await homeList({ namespace: "dashboards", prefix: "secrets/", client: "cortex" });
    res.json({ keys: items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err), keys: [] });
  }
});
router.get("/api/secrets/:key", async (req: Request, res: Response) => {
  try {
    const entry = await homeGet({ namespace: "dashboards", path: `secrets/${req.params.key}`, client: "cortex" });
    if (!entry) { res.status(404).json({ error: "not-found" }); return; }
    res.json({ key: req.params.key, value: entry.content });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
router.put("/api/secrets/:key", async (req: Request, res: Response) => {
  try {
    await homePut({
      namespace: "dashboards",
      path: `secrets/${req.params.key}`,
      content: String(req.body?.value ?? ""),
      client: "cortex",
    });
    res.json({ key: req.params.key });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
router.delete("/api/secrets/:key", async (req: Request, res: Response) => {
  try {
    const result = await homeDelete({ namespace: "dashboards", path: `secrets/${req.params.key}`, client: "cortex" });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
