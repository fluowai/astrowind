import type { APIRoute } from 'astro';
import { z } from 'zod';
import { hasMinRole } from '../../../../lib/server/auth';
import { jsonResponse, readJsonBody } from '../../../../lib/server/http';
import { publishLandingPage } from '../../../../lib/server/pages';

const PublishSchema = z.object({
  versionId: z.string().trim().min(3).optional(),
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

  const body = (await readJsonBody(request)) ?? {};
  const parsed = PublishSchema.safeParse(body);
  const versionId = parsed.success ? parsed.data.versionId : undefined;

  const result = await publishLandingPage({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    pageId: id,
    versionId,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message, code: result.code }, result.httpStatus);
  }

  return jsonResponse({ ok: true, page: result.page, publicPath: `/p/${result.page.slug}` });
};
