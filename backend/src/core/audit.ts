import { getDb } from "./db.js";
import type { AuditAction, ClientId } from "./types.js";

/** Write an audit row. Mutations always call this (non-negotiable). */
export async function writeAudit(params: {
  action: AuditAction;
  client: ClientId | string;
  memory_id?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  const db = getDb();
  const { error } = await db.from("audit_log").insert({
    action: params.action,
    client: params.client,
    memory_id: params.memory_id ?? null,
    detail: params.detail ?? {},
  });

  if (error) {
    // Surface audit failures — silent audit loss breaks non-negotiable #2
    throw new Error(`audit_log insert failed: ${error.message}`);
  }
}
