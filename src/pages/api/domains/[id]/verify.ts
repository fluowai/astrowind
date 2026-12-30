import type { APIRoute } from 'astro';
import { verifyCustomDomainDns } from '../../../../lib/server/domains';
import { jsonResponse } from '../../../../lib/server/http';

export const POST: APIRoute = async ({ locals, params }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const result = await verifyCustomDomainDns({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    domainId: id,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }

  return jsonResponse({
    ok: true,
    domain: result.domain,
    txtMatched: result.txtMatched,
    cnameMatched: result.cnameMatched,
  });
};
