import type { APIRoute } from 'astro';
import { z } from 'zod';
import { writeAuditLog } from '../../../lib/server/audit';
import { hasMinRole } from '../../../lib/server/auth';
import { getDb } from '../../../lib/server/db';
import { getWorkspaceEntitlements } from '../../../lib/server/entitlements';
import { jsonResponse, readJsonBody } from '../../../lib/server/http';
import { sanitizePlainText } from '../../../lib/server/sanitize';

const UpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const db = await getDb();
  const sub = await db.queryOne(
    'SELECT plan_id, billing_cycle, status, provider, current_period_end FROM subscriptions WHERE workspace_id = $1',
    [locals.workspace.id]
  );
  const entitlements = await getWorkspaceEntitlements(locals.workspace.id);
  return jsonResponse({
    workspace: locals.workspace,
    role: locals.role,
    subscription: sub,
    entitlements,
  });
};

export const PATCH: APIRoute = async ({ locals, request }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  if (!hasMinRole(locals.role, 'admin')) {
    return jsonResponse({ error: 'Permissão insuficiente (requer admin ou owner).' }, 403);
  }
  const body = await readJsonBody(request);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: 'Nome de workspace inválido.' }, 400);
  }

  const name = sanitizePlainText(parsed.data.name, 120);
  const db = await getDb();
  await db.execute('UPDATE workspaces SET name = $1, updated_at = $2 WHERE id = $3', [
    name,
    new Date().toISOString(),
    locals.workspace.id,
  ]);
  await writeAuditLog({
    workspaceId: locals.workspace.id,
    userId: locals.user.id,
    action: 'workspace.updated',
    resourceType: 'workspace',
    resourceId: locals.workspace.id,
    metadata: { name },
  });

  return jsonResponse({ ok: true, workspace: { ...locals.workspace, name } });
};
