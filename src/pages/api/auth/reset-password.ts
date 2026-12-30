import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { resetPasswordWithToken } from '../../../lib/server/auth';
import { getRateLimitConfig } from '../../../lib/server/env';
import { getClientIp, jsonResponse, readJsonBody } from '../../../lib/server/http';
import { applyRateLimitHeaders, checkRateLimit } from '../../../lib/server/rate-limit';

const ResetSchema = z.object({
  token: z.string().trim().min(20, 'Token inválido.'),
  password: z.string().min(8, 'A nova senha deve ter pelo menos 8 caracteres.').max(128),
});

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`auth:reset:${ip}`, rlCfg.authMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitas tentativas. Aguarde um minuto.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await resetPasswordWithToken(parsed.data.token, parsed.data.password);
  if (!result.ok) {
    return jsonResponse({ error: result.message, code: 'INVALID_TOKEN' }, 400);
  }

  await writeAuditLog({
    userId: result.userId,
    action: 'auth.password_reset_completed',
    resourceType: 'user',
    resourceId: result.userId,
    ip,
  });

  return jsonResponse({ ok: true, message: 'Senha atualizada com sucesso. Faça login com a nova senha.' });
};
