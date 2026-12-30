import { generateId } from './crypto';
import { getDb } from './db';

export interface AuditEntry {
  workspaceId?: string | null;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const db = await getDb();
    await db.execute(
      `INSERT INTO audit_logs (
        id, workspace_id, user_id, action, resource_type, resource_id, metadata_json, ip, user_agent, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        generateId('aud'),
        entry.workspaceId ?? null,
        entry.userId ?? null,
        entry.action,
        entry.resourceType,
        entry.resourceId ?? null,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
        entry.ip ?? null,
        entry.userAgent ? entry.userAgent.slice(0, 300) : null,
        new Date().toISOString(),
      ]
    );
  } catch (err) {
    console.error('[audit] falha ao registrar log:', err instanceof Error ? err.message : err);
  }
}
