/**
 * Cortex Memory Control Plane — core exports.
 * Both doors (http/, mcp/) import from here only.
 */

export { getDb, healthCheckDb } from "./db.js";
export { writeAudit } from "./audit.js";
export { retain, recall, search, pin, promote } from "./memory.js";
export {
  homePut,
  homeGet,
  homeList,
  homeDelete,
  homeSearch,
  secretPut,
  secretGet,
  secretList,
  secretDelete,
  normalizePath,
} from "./home.js";
export type {
  AuditAction,
  ClientId,
  HomeContentType,
  HomeDeleteInput,
  HomeEntry,
  HomeGetInput,
  HomeListInput,
  HomeListItem,
  HomeNamespace,
  HomePutInput,
  HomeSearchHit,
  HomeSearchInput,
  Memory,
  MemoryTier,
  PinInput,
  PromoteInput,
  RecallInput,
  RecallResult,
  RetainInput,
  SearchHit,
  SearchInput,
  SecretDeleteInput,
  SecretGetInput,
  SecretListInput,
  SecretListItem,
  SecretPutInput,
  SecretRecord,
} from "./types.js";
export {
  HOME_NAMESPACES,
  RECALL_SHORT_LIMIT,
  RECALL_PINNED_LIMIT,
  RECALL_TRUNCATE_CHARS,
  SEARCH_LIMIT,
  HOME_LIST_DEFAULT_LIMIT,
  HOME_LIST_MAX_LIMIT,
  HOME_SEARCH_LIMIT,
} from "./types.js";
