import { createHttpApp } from "./http/server.js";

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "0.0.0.0";

const app = createHttpApp();

app.listen(port, host, () => {
  console.log(`[cortex] control plane on http://${host}:${port}`);
  console.log(`[cortex] HTTP:  GET  /health`);
  console.log(`[cortex] HTTP:  POST /v1/*`);
  console.log(`[cortex] MCP:   POST /mcp  (same port — single ingress)`);
});
