/**
 * MCP tool registration — shared by single-port HTTP mount and optional standalone.
 * All tools call backend/src/core only.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  HOME_NAMESPACES,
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
} from "../core/index.js";
import type { ClientId, HomeContentType, HomeNamespace, MemoryTier } from "../core/index.js";

const CLIENT: ClientId = "claude";

const NS_ENUM = HOME_NAMESPACES as unknown as [HomeNamespace, ...HomeNamespace[]];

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

/** Build a fresh McpServer with memory + Shared Home tools (stateless per request). */
export function buildMcpServer(): McpServer {
  const server = new McpServer({
    name: "cortex-memory",
    version: "0.2.0",
  });

  // ----- v1 memory tools -----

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
    "Full-text search over session memory content (no vectors). Does not search Shared Home or secrets.",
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

  // ----- P2.1 Shared Home -----

  server.tool(
    "home_put",
    "Upsert a Shared Home entry under a seeded namespace (agents, people, engines, workflows, terminology, dashboards, notes). Not for secrets — use secret_put.",
    {
      namespace: z.enum(NS_ENUM).describe("Shared Home namespace"),
      path: z.string().describe("Relative path within namespace e.g. trent or cortex/identity"),
      content: z.string().describe("Entry body"),
      content_type: z
        .enum(["text", "markdown", "json"])
        .optional()
        .describe("Default text"),
      metadata: z.record(z.unknown()).optional().describe("Optional JSON metadata"),
    },
    async ({ namespace, path, content, content_type, metadata }) => {
      try {
        const entry = await homePut({
          namespace: namespace as HomeNamespace,
          path,
          content,
          content_type: content_type as HomeContentType | undefined,
          metadata,
          client: CLIENT,
        });
        return textResult(entry);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "home_get",
    "Read one Shared Home entry by namespace + path.",
    {
      namespace: z.enum(NS_ENUM),
      path: z.string(),
    },
    async ({ namespace, path }) => {
      try {
        const entry = await homeGet({
          namespace: namespace as HomeNamespace,
          path,
          client: CLIENT,
        });
        return textResult(entry);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "home_list",
    "List Shared Home entries in a namespace (paths + short preview, no full dumps). Optional path prefix.",
    {
      namespace: z.enum(NS_ENUM),
      prefix: z.string().optional().describe("Path prefix filter"),
      limit: z.number().int().min(1).max(100).optional(),
    },
    async ({ namespace, prefix, limit }) => {
      try {
        const items = await homeList({
          namespace: namespace as HomeNamespace,
          prefix: prefix ?? null,
          limit,
          client: CLIENT,
        });
        return textResult({ items });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "home_delete",
    "Delete a Shared Home entry by namespace + path.",
    {
      namespace: z.enum(NS_ENUM),
      path: z.string(),
    },
    async ({ namespace, path }) => {
      try {
        const result = await homeDelete({
          namespace: namespace as HomeNamespace,
          path,
          client: CLIENT,
        });
        return textResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "home_search",
    "Full-text search over Shared Home (not secrets, not session memories). Optional namespace filter.",
    {
      query: z.string(),
      namespace: z.enum(NS_ENUM).optional(),
    },
    async ({ query, namespace }) => {
      try {
        const results = await homeSearch({
          query,
          namespace: namespace ?? null,
          client: CLIENT,
        });
        return textResult({ results });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ----- Isolated secrets -----

  server.tool(
    "secret_put",
    "Store or update a secret under Shared Home secrets/ (isolated). Value is never written to audit logs or home_search.",
    {
      path: z.string().describe("Secret path e.g. api/openai"),
      value: z.string().describe("Secret value (not audited)"),
      metadata: z.record(z.unknown()).optional(),
    },
    async ({ path, value, metadata }) => {
      try {
        const item = await secretPut({
          path,
          value,
          metadata,
          client: CLIENT,
        });
        return textResult(item);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "secret_get",
    "Read a secret value by path. Prefer only when needed; list does not return values.",
    {
      path: z.string(),
    },
    async ({ path }) => {
      try {
        const secret = await secretGet({ path, client: CLIENT });
        return textResult(secret);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "secret_list",
    "List secret paths (and metadata/version only — never values).",
    {
      prefix: z.string().optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    async ({ prefix, limit }) => {
      try {
        const items = await secretList({
          prefix: prefix ?? null,
          limit,
          client: CLIENT,
        });
        return textResult({ items });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.tool(
    "secret_delete",
    "Delete a secret by path.",
    {
      path: z.string(),
    },
    async ({ path }) => {
      try {
        const result = await secretDelete({ path, client: CLIENT });
        return textResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  return server;
}
