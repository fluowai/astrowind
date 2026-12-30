import type { APIRoute } from 'astro';
import { z } from 'zod';
import { hasMinRole } from '../../../../lib/server/auth';
import { jsonResponse, readJsonBody } from '../../../../lib/server/http';
import { rollbackLandingPage } from '../../../../lib/server/pages';

const RollbackSchema = z.object({
  versionId: z.string().trim().min(3, 'Informe a versão de destino.'),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'admin')) {
    return jsonResponse({ error: 'Permissão insuficiente (requer admin ou owner).' }, 403);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const body = await readJsonBody(request);
  const parsed = RollbackSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.issues[0]?.message || 'Versão inválida.' }, 400);
  }

  const result = await rollbackLandingPage({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    pageId: id,
    targetVersionId: parsed.data.versionId,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }

  return jsonResponse({ ok: true, page: result.page, version: result.version });
};
