/**
 * Add cortex-memory remote MCP to Claude Desktop config (API key via mcp-remote header).
 * Usage: node patch-claude-desktop-config.mjs
 */
import fs from "fs";
import path from "path";
import os from "os";

const cfgPath = path.join(
  process.env.APPDATA || "",
  "Claude",
  "claude_desktop_config.json",
);
const envPath = path.join(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")),
  "..",
  ".env",
);

const envText = fs.readFileSync(envPath, "utf8");
const apiKey = envText
  .split(/\r?\n/)
  .find((l) => l.startsWith("CORTEX_API_KEY="))
  ?.slice("CORTEX_API_KEY=".length)
  .trim();

if (!apiKey) {
  console.error("CORTEX_API_KEY missing in backend/.env");
  process.exit(1);
}

const j = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
j.mcpServers = j.mcpServers || {};

// Match existing omi pattern: header value via env interpolation
j.mcpServers["cortex-memory"] = {
  command: "npx",
  args: [
    "-y",
    "mcp-remote",
    "https://cortex-api.desertecho.org/mcp",
    "--header",
    "Authorization:${CORTEX_AUTH}",
    "--transport",
    "http-only",
  ],
  env: {
    CORTEX_AUTH: `Bearer ${apiKey}`,
  },
};

fs.writeFileSync(cfgPath, JSON.stringify(j, null, 2) + "\n");
console.log("Updated", cfgPath);
console.log("mcpServers:", Object.keys(j.mcpServers).join(", "));
console.log("cortex-memory URL: https://cortex-api.desertecho.org/mcp");
console.log("auth: Bearer <CORTEX_API_KEY> via CORTEX_AUTH env");
