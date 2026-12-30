import type { APIRoute } from 'astro';
import { writeAuditLog } from '../../../lib/server/audit';
import { hasMinRole } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { jsonResponse } from '../../../lib/server/http';

export const DELETE: APIRoute = async ({ locals, params }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'admin')) {
    return jsonResponse({ error: 'Permissão insuficiente (requer admin ou owner).' }, 403);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const db = await getDb();
  const res = await db.execute('DELETE FROM custom_domains WHERE id = $1 AND workspace_id = $2', [
    id,
    locals.workspace.id,
  ]);
  if (res.rowCount === 0) return jsonResponse({ error: 'Domínio não encontrado.' }, 404);

  await writeAuditLog({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    action: 'domain.deleted',
    resourceType: 'custom_domain',
    resourceId: id,
  });

  return jsonResponse({ ok: true });
};
