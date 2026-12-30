import type { APIRoute } from 'astro';
import { hasMinRole } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { jsonResponse } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'admin')) {
    return jsonResponse({ error: 'Permissão insuficiente (requer admin ou owner).' }, 403);
  }

  const db = await getDb();
  const res = await db.query(
    `SELECT id, user_id, action, resource_type, resource_id, metadata_json, ip, created_at
     FROM audit_logs
     WHERE workspace_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [locals.workspace.id]
  );
  return jsonResponse({ logs: res.rows });
};
