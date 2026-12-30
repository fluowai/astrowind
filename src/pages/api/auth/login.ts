import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { authenticateUser, setAuthCookies } from '../../../lib/server/auth';
import { getRateLimitConfig } from '../../../lib/server/env';
import { getClientIp, jsonResponse, readJsonBody } from '../../../lib/server/http';
import { applyRateLimitHeaders, checkRateLimit } from '../../../lib/server/rate-limit';

const LoginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.').max(128),
});

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`auth:login:${ip}`, rlCfg.authMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitas tentativas de login. Aguarde um minuto.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Credenciais inválidas.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await authenticateUser({
    email: parsed.data.email,
    password: parsed.data.password,
    ip,
    userAgent: request.headers.get('user-agent'),
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message, code: result.code }, 401);
  }

  const csrfToken = setAuthCookies(cookies, result.sessionToken, url);
  await writeAuditLog({
    workspaceId: result.workspace.id,
    userId: result.user.id,
    action: 'auth.login',
    resourceType: 'session',
    resourceId: result.sessionId,
    ip,
    userAgent: request.headers.get('user-agent'),
  });

  const res = jsonResponse({
    user: result.user,
    workspace: result.workspace,
    role: result.role,
    csrfToken,
  });
  applyRateLimitHeaders(res.headers, rl);
  return res;
};
