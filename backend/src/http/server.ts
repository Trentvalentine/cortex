import express from "express";
import { router } from "./routes.js";

export function createHttpApp() {
  const app = express();
  app.use(express.json({ limit: "256kb" }));
  app.use(router);
  return app;
}
