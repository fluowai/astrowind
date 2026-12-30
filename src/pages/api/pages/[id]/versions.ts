import type { APIRoute } from 'astro';
import { z } from 'zod';
import { jsonResponse, readJsonBody } from '../../../../lib/server/http';
import { createLandingPageVersion } from '../../../../lib/server/pages';

const VersionSchema = z.object({
  title: z.string().trim().max(120).optional(),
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
      features: z
        .array(z.object({ title: z.string().max(100), description: z.string().max(280) }))
        .max(6)
        .optional(),
      faqs: z
        .array(z.object({ question: z.string().max(160), answer: z.string().max(500) }))
        .max(8)
        .optional(),
    })
    .default({}),
});

export const POST: APIRoute = async ({ locals, params, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const id = params.id?.trim();
  if (!id) return jsonResponse({ error: 'ID inválido.' }, 400);

  const body = await readJsonBody(request);
  const parsed = VersionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await createLandingPageVersion({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    pageId: id,
    ...parsed.data,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }

  return jsonResponse({ ok: true, page: result.page, version: result.version }, 201);
};
