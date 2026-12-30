import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createCustomDomain, listWorkspaceDomains } from '../../../lib/server/domains';
import { jsonResponse, readJsonBody } from '../../../lib/server/http';

const CreateDomainSchema = z.object({
  pageId: z.string().trim().min(3, 'Selecione a landing page vinculada.'),
  hostname: z.string().trim().min(4, 'Informe o domínio (ex.: lp.suaempresa.com.br).').max(253),
});

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const domains = await listWorkspaceDomains(locals.workspace.id);
  return jsonResponse({ domains });
};

export const POST: APIRoute = async ({ locals, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const body = await readJsonBody(request);
  const parsed = CreateDomainSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' }, 400);
  }

  const result = await createCustomDomain({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    pageId: parsed.data.pageId,
    hostname: parsed.data.hostname,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }
  return jsonResponse({ ok: true, domain: result.domain }, 201);
};
