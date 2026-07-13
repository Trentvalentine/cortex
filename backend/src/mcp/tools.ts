/**
 * MCP tool registration — shared by single-port HTTP mount and optional standalone.
 * All tools call backend/src/core only.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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

/** Build a fresh McpServer with v1 tools (stateless per request). */
export function buildMcpServer(): McpServer {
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
