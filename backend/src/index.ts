import { createHttpApp } from "./http/server.js";

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "0.0.0.0";

const app = createHttpApp();

app.listen(port, host, () => {
  console.log(`[cortex] HTTP control plane listening on http://${host}:${port}`);
  console.log(`[cortex] health: GET /health`);
});
