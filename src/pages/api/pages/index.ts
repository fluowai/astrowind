import type { APIRoute } from 'astro';
import { z } from 'zod';
import { jsonResponse, readJsonBody } from '../../../lib/server/http';
import { createLandingPage, listWorkspacePages } from '../../../lib/server/pages';

const CreatePageSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título da landing page.').max(120),
  slug: z.string().trim().max(64).optional(),
  templateSlug: z.string().trim().min(2).max(64),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(240).optional(),
  ogImageUrl: z.string().trim().max(500).optional(),
  primaryColor: z.string().trim().max(16).optional(),
  content: z
    .object({
      tagline: z.string().max(80).optional(),
      headline: z.string().max(180).optional(),
      subheadline: z.string().max(400).optional(),
      ctaText: z.string().max(60).optional(),
      ctaUrl: z.string().max(500).optional(),
      whatsappNumber: z.string().max(30).optional(),
      guaranteeText: z.string().max(240).optional(),
      heroImageUrl: z.string().max(500).optional(),
      footerText: z.string().max(180).optional(),
    })
    .optional(),
});

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const pages = await listWorkspacePages(locals.workspace.id);
  return jsonResponse({ pages });
};

export const POST: APIRoute = async ({ locals, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const body = await readJsonBody(request);
  const parsed = CreatePageSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await createLandingPage({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    ...parsed.data,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }

  return jsonResponse({ ok: true, page: result.page, version: result.version }, 201);
};
