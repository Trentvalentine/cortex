/**
 * Cortex Memory Control Plane — core exports.
 * Both doors (http/, mcp/) import from here only.
 */

export { getDb, healthCheckDb } from "./db.js";
export { writeAudit } from "./audit.js";
export { retain, recall, search, pin, promote } from "./memory.js";
export type {
  AuditAction,
  ClientId,
  Memory,
  MemoryTier,
  PinInput,
  PromoteInput,
  RecallInput,
  RecallResult,
  RetainInput,
  SearchHit,
  SearchInput,
} from "./types.js";
