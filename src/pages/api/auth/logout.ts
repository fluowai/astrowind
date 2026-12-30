import type { APIRoute } from 'astro';
import { writeAuditLog } from '../../../lib/server/audit';
import { clearAuthCookies, revokeSessionById } from '../../../lib/server/auth';
import { getClientIp, jsonResponse } from '../../../lib/server/http';

export const POST: APIRoute = async ({ locals, cookies, request, url }) => {
  if (locals.sessionId) {
    await revokeSessionById(locals.sessionId);
    await writeAuditLog({
      workspaceId: locals.workspace?.id,
      userId: locals.user?.id,
      action: 'auth.logout',
      resourceType: 'session',
      resourceId: locals.sessionId,
      ip: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
    });
  }
  clearAuthCookies(cookies, url);
  return jsonResponse({ ok: true });
};
