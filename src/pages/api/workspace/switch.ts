import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createSession, revokeSessionById, setAuthCookies } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { getClientIp, jsonResponse, readJsonBody } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return jsonResponse({ error: 'Não autenticado.' }, 401);
  const db = await getDb();
  const result = await db.query(
    `SELECT w.id, w.name, w.slug, wm.role
       FROM workspace_members wm JOIN workspaces w ON w.id = wm.workspace_id
      WHERE wm.user_id = $1 ORDER BY w.name ASC`,
    [locals.user.id]
  );
  return jsonResponse({ workspaces: result.rows });
};

export const POST: APIRoute = async ({ locals, request, cookies, url }) => {
  if (!locals.user || !locals.workspace || !locals.sessionId) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const parsed = z.object({ workspaceId: z.string().trim().min(3).max(150) }).safeParse(await readJsonBody(request));
  if (!parsed.success) return jsonResponse({ error: 'Workspace inválido.' }, 400);
  const db = await getDb();
  const member = await db.queryOne<{ workspace_id: string }>(
    'SELECT workspace_id FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
    [parsed.data.workspaceId, locals.user.id]
  );
  if (!member) return jsonResponse({ error: 'Workspace não encontrado.' }, 404);
  const session = await createSession(locals.user.id, member.workspace_id, {
    ip: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
  });
  await revokeSessionById(locals.sessionId);
  setAuthCookies(cookies, session.token, url);
  return jsonResponse({ ok: true, workspaceId: member.workspace_id });
};
