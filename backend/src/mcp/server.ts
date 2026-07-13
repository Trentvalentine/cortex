/**
 * Optional standalone MCP process (local dual-port debugging only).
 * Production uses single-port mount via http/server.ts + index.ts.
 *
 * Prefer: npm run dev  → both doors on PORT
 * This:   npm run mcp  → /mcp only on MCP_PORT|PORT
 */

import express from "express";
import { mountMcp } from "./mount.js";

const port = Number(process.env.MCP_PORT || process.env.PORT || 8788);
const host = process.env.HOST || "0.0.0.0";

const app = express();
app.use(express.json({ limit: "256kb" }));
mountMcp(app);

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cortex-mcp-standalone", version: "0.1.0" });
});

app.listen(port, host, () => {
  console.log(`[cortex-mcp] standalone MCP on http://${host}:${port}/mcp`);
  console.log(`[cortex-mcp] production prefers single-port via npm run dev`);
});
