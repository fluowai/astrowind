import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId } from '../../../lib/server/crypto';
import { getDb } from '../../../lib/server/db';
import { getRateLimitConfig } from '../../../lib/server/env';
import { getClientIp, getClientIpHash, jsonResponse, readJsonBody } from '../../../lib/server/http';
import { applyRateLimitHeaders, checkRateLimit } from '../../../lib/server/rate-limit';
import { sanitizePlainText } from '../../../lib/server/sanitize';

const ContactSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').max(180),
  topic: z.string().trim().max(80).optional(),
  message: z.string().trim().min(5, 'Escreva sua mensagem.').max(2000),
  website: z.string().optional(), // honeypot anti-spam
});

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`public:contact:${ip}`, rlCfg.publicMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitas mensagens enviadas. Aguarde um minuto.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = ContactSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  // Honeypot preenchido: descarta silenciosamente
  if (parsed.data.website && parsed.data.website.trim().length > 0) {
    return jsonResponse({ ok: true, id: 'ignored' }, 200);
  }

  const db = await getDb();
  const id = generateId('msg');
  await db.execute(
    `INSERT INTO contact_messages (id, name, email, topic, message, ip_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      sanitizePlainText(parsed.data.name, 120),
      sanitizePlainText(parsed.data.email, 180).toLowerCase(),
      sanitizePlainText(parsed.data.topic || 'Geral', 80),
      sanitizePlainText(parsed.data.message, 2000),
      getClientIpHash(request),
      new Date().toISOString(),
    ]
  );

  const res = jsonResponse({ ok: true, id, message: 'Mensagem registrada com sucesso.' }, 201);
  applyRateLimitHeaders(res.headers, rl);
  return res;
};
