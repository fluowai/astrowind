import type { APIRoute } from 'astro';
import { writeAuditLog } from '../../../lib/server/audit';
import { hasMinRole } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { jsonResponse } from '../../../lib/server/http';
import { getWorkspacePageWithVersions } from '../../../lib/server/pages';

export const GET: APIRoute = async ({ locals, params }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const data = await getWorkspacePageWithVersions(locals.workspace.id, id);
  if (!data) return jsonResponse({ error: 'Landing page não encontrada.' }, 404);

  return jsonResponse(data);
};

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
  const res = await db.execute('DELETE FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    id,
    locals.workspace.id,
  ]);
  if (res.rowCount === 0) return jsonResponse({ error: 'Landing page não encontrada.' }, 404);

  await writeAuditLog({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    action: 'page.deleted',
    resourceType: 'landing_page',
    resourceId: id,
  });

  return jsonResponse({ ok: true });
};
