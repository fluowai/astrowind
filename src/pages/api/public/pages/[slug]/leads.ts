import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getRateLimitConfig } from '../../../../../lib/server/env';
import { getClientIp, getClientIpHash, jsonResponse, readJsonBody } from '../../../../../lib/server/http';
import { recordPageLead } from '../../../../../lib/server/pages';
import { applyRateLimitHeaders, checkRateLimit } from '../../../../../lib/server/rate-limit';

const LeadSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').max(180),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().max(1000).optional(),
  sourceUrl: z.string().trim().max(500).optional(),
  utm: z.record(z.string(), z.string().max(120)).optional(),
  website: z.string().optional(), // honeypot anti-spam
});

export const POST: APIRoute = async ({ params, request }) => {
  const slug = params.slug?.trim();
  if (!slug) {
    return jsonResponse({ error: 'Página não especificada.' }, 400);
  }

  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`public:lead:${ip}:${slug}`, rlCfg.publicMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitos envios seguidos. Aguarde um minuto.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = LeadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  if (parsed.data.website && parsed.data.website.trim().length > 0) {
    return jsonResponse({ ok: true, id: 'ignored' }, 200);
  }

  const result = await recordPageLead({
    slug,
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    message: parsed.data.message,
    sourceUrl: parsed.data.sourceUrl,
    utm: parsed.data.utm,
    ipHash: getClientIpHash(request),
    userAgent: request.headers.get('user-agent') ?? undefined,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message }, result.httpStatus);
  }

  const res = jsonResponse({ ok: true, leadId: result.leadId, message: 'Cadastro recebido com sucesso!' }, 201);
  applyRateLimitHeaders(res.headers, rl);
  return res;
};
