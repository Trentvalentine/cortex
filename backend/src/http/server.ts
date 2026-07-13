import express from "express";
import { router } from "./routes.js";
import { mountMcp } from "../mcp/mount.js";

/**
 * Single Express app: HTTP door (/health, /v1/*) + MCP door (/mcp).
 * One listen port → one Container Apps ingress targetPort.
 */
export function createHttpApp() {
  const app = express();
  app.use(express.json({ limit: "256kb" }));
  app.use(router);
  mountMcp(app);
  return app;
}
