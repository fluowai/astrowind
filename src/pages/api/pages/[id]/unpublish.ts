import type { APIRoute } from 'astro';
import { hasMinRole } from '../../../../lib/server/auth';
import { jsonResponse } from '../../../../lib/server/http';
import { unpublishLandingPage } from '../../../../lib/server/pages';

export const POST: APIRoute = async ({ locals, params }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'admin')) {
    return jsonResponse({ error: 'Permissão insuficiente (requer admin ou owner).' }, 403);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const result = await unpublishLandingPage({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    pageId: id,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }
  return jsonResponse({ ok: true, page: result.page });
};
