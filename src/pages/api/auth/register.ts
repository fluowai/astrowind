import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { registerUserWithWorkspace, setAuthCookies } from '../../../lib/server/auth';
import { getRateLimitConfig } from '../../../lib/server/env';
import { getClientIp, jsonResponse, readJsonBody } from '../../../lib/server/http';
import { applyRateLimitHeaders, checkRateLimit } from '../../../lib/server/rate-limit';

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').max(180),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.').max(128),
  workspaceName: z.string().trim().max(120).optional(),
});

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`auth:register:${ip}`, rlCfg.authMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitas tentativas. Aguarde alguns instantes.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      { error: parsed.error.issues[0]?.message || 'Dados inválidos.', code: 'VALIDATION_ERROR' },
      400
    );
  }

  const result = await registerUserWithWorkspace({
    ...parsed.data,
    ip,
    userAgent: request.headers.get('user-agent'),
  });

  if (!result.ok) {
    return jsonResponse({ error: result.message, code: result.code }, 409);
  }

  const csrfToken = setAuthCookies(cookies, result.sessionToken, url);
  await writeAuditLog({
    workspaceId: result.workspace.id,
    userId: result.user.id,
    action: 'auth.register',
    resourceType: 'user',
    resourceId: result.user.id,
    ip,
    userAgent: request.headers.get('user-agent'),
  });

  const res = jsonResponse(
    {
      user: result.user,
      workspace: result.workspace,
      role: result.role,
      csrfToken,
    },
    201
  );
  applyRateLimitHeaders(res.headers, rl);
  return res;
};
