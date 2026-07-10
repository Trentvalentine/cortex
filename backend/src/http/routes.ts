import { Router, type Request, type Response } from "express";
import {
  healthCheckDb,
  pin,
  promote,
  recall,
  retain,
  search,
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
    version: "0.1.0",
    service: "cortex-control-plane",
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
