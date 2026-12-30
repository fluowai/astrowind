import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createRealCheckoutOrder } from '../../../lib/server/billing';
import { jsonResponse, readJsonBody } from '../../../lib/server/http';

const CheckoutSchema = z.object({
  mode: z.enum(['subscription', 'template']),
  planId: z.enum(['starter', 'pro', 'agencia']).optional(),
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
  templateSlug: z.string().trim().max(64).optional(),
  paymentMethod: z.enum(['pix', 'card', 'boleto']).default('pix'),
  provider: z.enum(['stripe', 'mercadopago', 'asaas']).optional(),
  projectName: z.string().trim().min(2, 'Informe o nome do projeto ou empresa.').max(120),
  desiredDomain: z.string().trim().max(180).optional(),
  whatsapp: z.string().trim().max(30).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const POST: APIRoute = async ({ locals, request, url }) => {
  if (!locals.user || !locals.workspace) {
    return jsonResponse(
      { error: 'Faça login ou crie sua conta para iniciar o checkout.', code: 'UNAUTHENTICATED' },
      401
    );
  }

  const body = await readJsonBody(request);
  const parsed = CheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados do pedido inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await createRealCheckoutOrder({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    userEmail: locals.user.email,
    userName: locals.user.name,
    originUrl: url.origin,
    ...parsed.data,
  });

  if (!result.ok) {
    return jsonResponse(
      {
        error: result.message,
        code: result.code,
        provider: result.provider,
        missingEnvKeys: result.missingEnvKeys,
      },
      result.httpStatus
    );
  }

  return jsonResponse({ ok: true, order: result.order }, 201);
};
