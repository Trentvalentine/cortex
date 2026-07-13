/**
 * Mount remote MCP (streamable HTTP) on an Express app at /mcp.
 * Same port as HTTP door — single Container Apps ingress.
 */

import type { Express, Request, Response, NextFunction } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildMcpServer } from "./tools.js";

function requireApiKey(req: Request, res: Response, next: NextFunction): void {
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
  if ((headerKey || bearer) !== expected) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

/** Attach POST /mcp (streamable) + GET /mcp 405 helper. */
export function mountMcp(app: Express): void {
  app.use("/mcp", requireApiKey);

  app.post("/mcp", async (req, res) => {
    const server = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  app.get("/mcp", (_req, res) => {
    res.status(405).json({
      error: "Use POST for streamable MCP HTTP transport",
      path: "/mcp",
    });
  });
}
