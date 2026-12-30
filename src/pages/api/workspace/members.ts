import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { hasMinRole } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { getWorkspaceEntitlements } from '../../../lib/server/entitlements';
import { jsonResponse, readJsonBody } from '../../../lib/server/http';

const AddMemberSchema = z.object({
  email: z.string().trim().email('Informe o e-mail de uma conta já registrada.'),
  role: z.enum(['admin', 'member']).default('member'),
});

const RemoveMemberSchema = z.object({
  userId: z.string().trim().min(3),
});

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const db = await getDb();
  const res = await db.query(
    `SELECT u.id, u.name, u.email, wm.role, wm.created_at
     FROM workspace_members wm
     INNER JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1
     ORDER BY wm.created_at ASC`,
    [locals.workspace.id]
  );
  return jsonResponse({ members: res.rows });
};

export const POST: APIRoute = async ({ locals, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'owner')) {
    return jsonResponse({ error: 'Apenas o owner do workspace pode adicionar membros.' }, 403);
  }

  const body = await readJsonBody(request);
  const parsed = AddMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' }, 400);
  }

  const db = await getDb();
  const countRow = await db.queryOne<{ cnt: number | string }>(
    'SELECT COUNT(*) AS cnt FROM workspace_members WHERE workspace_id = $1',
    [locals.workspace.id]
  );
  const entitlements = await getWorkspaceEntitlements(locals.workspace.id);
  if (Number(countRow?.cnt ?? 0) >= entitlements.maxMembers) {
    return jsonResponse(
      { error: `Limite de membros (${entitlements.maxMembers}) atingido para o plano ${entitlements.planId}.` },
      403
    );
  }

  const user = await db.queryOne<{ id: string; name: string; email: string }>(
    'SELECT id, name, email FROM users WHERE email = $1',
    [parsed.data.email.toLowerCase()]
  );
  if (!user) {
    return jsonResponse({ error: 'Usuário não encontrado. Peça para ele criar conta primeiro em /register.' }, 404);
  }

  const inserted = await db.execute(
    `INSERT INTO workspace_members (workspace_id, user_id, role, created_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (workspace_id, user_id) DO NOTHING`,
    [locals.workspace.id, user.id, parsed.data.role, new Date().toISOString()]
  );
  if (inserted.rowCount === 0) {
    return jsonResponse({ error: 'Este usuário já faz parte do workspace.' }, 409);
  }

  await writeAuditLog({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    action: 'member.added',
    resourceType: 'user',
    resourceId: user.id,
    metadata: { role: parsed.data.role, email: user.email },
  });

  return jsonResponse({ ok: true, member: { ...user, role: parsed.data.role } }, 201);
};

export const DELETE: APIRoute = async ({ locals, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'owner')) {
    return jsonResponse({ error: 'Apenas o owner pode remover membros.' }, 403);
  }
  const body = await readJsonBody(request);
  const parsed = RemoveMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: 'Usuário inválido.' }, 400);
  }
  if (parsed.data.userId === locals.user.id) {
    return jsonResponse({ error: 'Não é possível remover o próprio owner.' }, 400);
  }

  const db = await getDb();
  const res = await db.execute(
    'DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2 AND role != $3',
    [locals.workspace.id, parsed.data.userId, 'owner']
  );
  if (res.rowCount === 0) {
    return jsonResponse({ error: 'Membro não encontrado ou protegido.' }, 404);
  }

  await writeAuditLog({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    action: 'member.removed',
    resourceType: 'user',
    resourceId: parsed.data.userId,
  });

  return jsonResponse({ ok: true });
};
