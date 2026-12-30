import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { issuePasswordResetToken } from '../../../lib/server/auth';
import { sendTransactionalEmail } from '../../../lib/server/email';
import { getAppUrl, getRateLimitConfig } from '../../../lib/server/env';
import { getClientIp, jsonResponse, readJsonBody } from '../../../lib/server/http';
import { applyRateLimitHeaders, checkRateLimit } from '../../../lib/server/rate-limit';
import { escapeHtml } from '../../../lib/server/sanitize';

const ForgotSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
});

export const POST: APIRoute = async ({ request, url }) => {
  const ip = getClientIp(request);
  const rlCfg = getRateLimitConfig();
  const rl = checkRateLimit(`auth:forgot:${ip}`, rlCfg.authMax, rlCfg.windowMs);
  if (!rl.allowed) {
    const res = jsonResponse({ error: 'Muitas solicitações. Aguarde um minuto.', code: 'RATE_LIMITED' }, 429);
    applyRateLimitHeaders(res.headers, rl);
    return res;
  }

  const body = await readJsonBody(request);
  const parsed = ForgotSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: 'Informe um e-mail válido.', code: 'VALIDATION_ERROR' }, 400);
  }

  const issued = await issuePasswordResetToken(parsed.data.email);
  let emailDelivery: 'sent' | 'not_configured' | 'skipped' | 'error' = 'skipped';

  if (issued) {
    const resetLink = `${getAppUrl(url.origin)}/reset-password?token=${encodeURIComponent(issued.token)}`;
    const sent = await sendTransactionalEmail({
      to: issued.user.email,
      subject: 'Redefinição de senha — LançaPage',
      html: `<p>Olá, ${escapeHtml(issued.user.name)}.</p><p>Use o link abaixo (válido por 30 minutos) para criar uma nova senha:</p><p><a href="${escapeHtml(resetLink)}">${escapeHtml(resetLink)}</a></p>`,
      text: `Olá, ${issued.user.name}. Use este link (válido por 30 minutos) para redefinir sua senha: ${resetLink}`,
    });

    emailDelivery = sent.sent ? 'sent' : sent.code === 'NOT_CONFIGURED' ? 'not_configured' : 'error';

    await writeAuditLog({
      userId: issued.user.id,
      action: 'auth.password_reset_requested',
      resourceType: 'user',
      resourceId: issued.user.id,
      metadata: { emailDelivery },
      ip,
    });
  }

  // Resposta neutra evita enumeração de contas; nunca retorna o token no corpo HTTP.
  const res = jsonResponse({
    ok: true,
    emailDelivery: emailDelivery === 'not_configured' ? 'not_configured' : 'queued',
    message:
      emailDelivery === 'not_configured'
        ? 'Serviço de e-mail transacional (RESEND_API_KEY / EMAIL_FROM) ainda não está configurado neste ambiente.'
        : 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
  });
  applyRateLimitHeaders(res.headers, rl);
  return res;
};
