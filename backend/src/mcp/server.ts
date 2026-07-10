/**
 * Remote MCP door for Claude Desktop.
 * Transport: Streamable HTTP (not stdio).
 * All tools call backend/src/core — same handlers as HTTP.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { z } from "zod";
import { pin, promote, recall, retain, search } from "../core/index.js";
import type { ClientId, MemoryTier } from "../core/index.js";

const CLIENT: ClientId = "claude";

function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return {
    content: [{ type: "text" as const, text: JSON.stringify({ error: msg }) }],
    isError: true,
  };
}

function buildServer(): McpServer {
  const server = new McpServer({
    name: "cortex-memory",
    version: "0.1.0",
  });

  server.tool(
    "retain",
    "Store a memory. Defaults to short-term. Use for session notes or explicit remember-this.",
    {
      content: z.string().describe("Memory text to store"),
      tier: z.enum(["short", "mid", "long"]).optional().describe("Default short"),
      session_id: z.string().optional().describe("Shared session id e.g. cortex-main"),
      project_id: z.string().optional(),
    },
    async ({ content, tier, session_id, project_id }) => {
      try {
        const memory = await retain({
          content,
          tier: tier as MemoryTier | undefined,
          session_id: session_id ?? null,
          project_id: project_id ?? null,
          client: CLIENT,
        });
        return textResult(memory);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "recall",
    "Pull recent short-term (5) + pinned long-term (up to 5), each ~200 chars. Call when you need prior context — not every turn.",
    {
      session_id: z.string().optional().describe("Shared session id e.g. cortex-main"),
      project_id: z.string().optional(),
    },
    async ({ session_id, project_id }) => {
      try {
        const result = await recall({
          session_id: session_id ?? null,
          project_id: project_id ?? null,
          client: CLIENT,
        });
        return textResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "search",
    "Full-text search over memory content (no vectors).",
    {
      query: z.string().describe("Search query"),
    },
    async ({ query }) => {
      try {
        const results = await search({ query, client: CLIENT });
        return textResult({ results });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "pin",
    "Pin a memory to long-term (manual durable flag).",
    {
      memory_id: z.string().uuid().describe("Memory UUID to pin"),
    },
    async ({ memory_id }) => {
      try {
        const memory = await pin({ memory_id, client: CLIENT });
        return textResult(memory);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "promote",
    "Promote tier short→mid or mid→long only.",
    {
      memory_id: z.string().uuid(),
      tier: z.enum(["mid", "long"]).describe("Target tier (one step up)"),
    },
    async ({ memory_id, tier }) => {
      try {
        const memory = await promote({
          memory_id,
          tier: tier as MemoryTier,
          client: CLIENT,
        });
        return textResult(memory);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  return server;
}

async function main() {
  const port = Number(process.env.MCP_PORT || process.env.PORT || 8788);
  const host = process.env.HOST || "0.0.0.0";
  const expectedKey = process.env.CORTEX_API_KEY;

  const app = express();
  app.use(express.json({ limit: "256kb" }));

  // Auth gate for MCP endpoint
  app.use("/mcp", (req, res, next) => {
    if (!expectedKey) {
      res.status(500).json({ error: "CORTEX_API_KEY not configured" });
      return;
    }
    const headerKey = req.header("x-api-key");
    const auth = req.header("authorization");
    const bearer =
      auth && auth.toLowerCase().startsWith("bearer ")
        ? auth.slice(7).trim()
        : undefined;
    if ((headerKey || bearer) !== expectedKey) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  });

  app.post("/mcp", async (req, res) => {
    const server = buildServer();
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

  app.get("/mcp", async (_req, res) => {
    res.status(405).json({
      error: "Use POST for streamable MCP HTTP transport",
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "cortex-mcp", version: "0.1.0" });
  });

  app.listen(port, host, () => {
    console.log(`[cortex-mcp] remote MCP on http://${host}:${port}/mcp`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
