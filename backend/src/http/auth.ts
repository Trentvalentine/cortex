import type { Request, Response, NextFunction } from "express";

/**
 * Single shared API key (v1).
 * Accepts x-api-key or Authorization: Bearer <key>.
 * /health is intentionally public for keep-alive.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.CORTEX_API_KEY;
  if (!expected) {
    res.status(500).json({ error: "CORTEX_API_KEY not configured" });
    return;
  }

  const headerKey = req.header("x-api-key");
  const auth = req.header("authorization");
  const bearer =
    auth && auth.toLowerCase().startsWith("bearer ")
      ? auth.slice(7).trim()
      : undefined;

  const provided = headerKey || bearer;
  if (!provided || provided !== expected) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  next();
}
