import type { AstroCookies } from 'astro';
import {
  createSignedResetToken,
  generateId,
  hashPassword,
  randomToken,
  sha256Hex,
  verifyPassword,
  verifySignedResetTokenFormat,
} from './crypto';
import { getDb } from './db';
import { getSessionTtlHours, shouldUseSecureCookie } from './env';
import { slugify } from './sanitize';

export type WorkspaceRole = 'owner' | 'admin' | 'member';

export const SESSION_COOKIE_NAME = 'lp_session';
export const CSRF_COOKIE_NAME = 'lp_csrf';

export interface AuthSession {
  sessionId: string;
  user: {
    id: string;
    email: string;
    name: string;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
    planId: string;
    billingStatus: string;
  };
  role: WorkspaceRole;
}

const ROLE_WEIGHT: Record<WorkspaceRole, number> = {
  member: 1,
  admin: 2,
  owner: 3,
};

export function hasMinRole(actual: WorkspaceRole | null, required: WorkspaceRole): boolean {
  if (!actual) return false;
  return ROLE_WEIGHT[actual] >= ROLE_WEIGHT[required];
}

export function setAuthCookies(cookies: AstroCookies, sessionToken: string, requestUrl?: URL): string {
  const ttlSeconds = getSessionTtlHours() * 3600;
  const secure = shouldUseSecureCookie(requestUrl);
  const csrfToken = randomToken(24);

  cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: ttlSeconds,
  });

  cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: ttlSeconds,
  });

  return csrfToken;
}

export function ensureCsrfCookie(cookies: AstroCookies, requestUrl?: URL): string {
  const existing = cookies.get(CSRF_COOKIE_NAME)?.value;
  if (existing && existing.length >= 16) return existing;
  const token = randomToken(24);
  cookies.set(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(requestUrl),
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return token;
}

export function clearAuthCookies(cookies: AstroCookies, requestUrl?: URL): void {
  const secure = shouldUseSecureCookie(requestUrl);
  cookies.delete(SESSION_COOKIE_NAME, { path: '/', secure });
  cookies.delete(CSRF_COOKIE_NAME, { path: '/', secure });
}

export async function createSession(
  userId: string,
  workspaceId: string,
  meta?: { ip?: string | null; userAgent?: string | null }
): Promise<{ sessionId: string; token: string; expiresAt: string }> {
  const db = await getDb();
  const sessionId = generateId('ses');
  const token = randomToken(32);
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getSessionTtlHours() * 3600 * 1000).toISOString();

  await db.execute(
    `INSERT INTO sessions (id, user_id, workspace_id, token_hash, ip, user_agent, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      sessionId,
      userId,
      workspaceId,
      tokenHash,
      meta?.ip ?? null,
      meta?.userAgent ? meta.userAgent.slice(0, 300) : null,
      expiresAt,
      now.toISOString(),
    ]
  );

  return { sessionId, token, expiresAt };
}

export async function getSessionFromToken(rawToken: string | undefined): Promise<AuthSession | null> {
  if (!rawToken || rawToken.length < 16) return null;
  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await db.queryOne<{
    session_id: string;
    user_id: string;
    user_email: string;
    user_name: string;
    workspace_id: string;
    workspace_name: string;
    workspace_slug: string;
    plan_id: string;
    billing_status: string;
    role: WorkspaceRole;
    expires_at: string;
    revoked_at: string | null;
  }>(
    `SELECT
       s.id AS session_id,
       s.expires_at,
       s.revoked_at,
       u.id AS user_id,
       u.email AS user_email,
       u.name AS user_name,
       w.id AS workspace_id,
       w.name AS workspace_name,
       w.slug AS workspace_slug,
       w.plan_id,
       w.billing_status,
       wm.role
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     INNER JOIN workspaces w ON w.id = s.workspace_id
     INNER JOIN workspace_members wm ON wm.workspace_id = s.workspace_id AND wm.user_id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );

  if (!row) return null;
  if (row.revoked_at) return null;
  if (row.expires_at <= nowIso) return null;

  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      email: row.user_email,
      name: row.user_name,
    },
    workspace: {
      id: row.workspace_id,
      name: row.workspace_name,
      slug: row.workspace_slug,
      planId: row.plan_id,
      billingStatus: row.billing_status,
    },
    role: row.role,
  };
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE sessions SET revoked_at = $1 WHERE id = $2 AND revoked_at IS NULL', [
    new Date().toISOString(),
    sessionId,
  ]);
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL', [
    new Date().toISOString(),
    userId,
  ]);
}

export async function registerUserWithWorkspace(input: {
  name: string;
  email: string;
  password: string;
  workspaceName?: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<
  | {
      ok: true;
      user: { id: string; email: string; name: string };
      workspace: { id: string; name: string; slug: string; planId: string; billingStatus: string };
      role: WorkspaceRole;
      sessionId: string;
      sessionToken: string;
    }
  | { ok: false; code: 'EMAIL_EXISTS'; message: string }
> {
  const db = await getDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing) {
    return { ok: false, code: 'EMAIL_EXISTS', message: 'Já existe uma conta cadastrada com este e-mail.' };
  }

  const userId = generateId('usr');
  const workspaceId = generateId('ws');
  const now = new Date().toISOString();
  const cleanName = input.name.trim().slice(0, 120);
  const wsName = (input.workspaceName?.trim() || `Workspace de ${cleanName.split(' ')[0]}`).slice(0, 120);
  const wsSlug = `${slugify(wsName).slice(0, 40)}-${randomToken(3)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')}`;
  const passwordHash = await hashPassword(input.password);

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, normalizedEmail, cleanName, passwordHash, now, now]
    );
    await tx.execute(
      `INSERT INTO workspaces (id, name, slug, plan_id, billing_status, created_at, updated_at)
       VALUES ($1, $2, $3, 'free', 'inactive', $4, $5)`,
      [workspaceId, wsName, wsSlug, now, now]
    );
    await tx.execute(
      `INSERT INTO workspace_members (workspace_id, user_id, role, created_at)
       VALUES ($1, $2, 'owner', $3)`,
      [workspaceId, userId, now]
    );
  });

  const session = await createSession(userId, workspaceId, { ip: input.ip, userAgent: input.userAgent });
  return {
    ok: true,
    user: { id: userId, email: normalizedEmail, name: cleanName },
    workspace: { id: workspaceId, name: wsName, slug: wsSlug, planId: 'free', billingStatus: 'inactive' },
    role: 'owner',
    sessionId: session.sessionId,
    sessionToken: session.token,
  };
}

export async function authenticateUser(input: {
  email: string;
  password: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<
  | {
      ok: true;
      user: { id: string; email: string; name: string };
      workspace: { id: string; name: string; slug: string; planId: string; billingStatus: string };
      role: WorkspaceRole;
      sessionId: string;
      sessionToken: string;
    }
  | { ok: false; code: 'INVALID_CREDENTIALS'; message: string }
> {
  const db = await getDb();
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await db.queryOne<{ id: string; email: string; name: string; password_hash: string }>(
    'SELECT id, email, name, password_hash FROM users WHERE email = $1',
    [normalizedEmail]
  );

  if (!user) {
    // Executa derivação dummy para mitigar enumeração por timing
    await hashPassword('dummy-timing-check-not-used');
    return { ok: false, code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' };
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    return { ok: false, code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' };
  }

  const membership = await db.queryOne<{
    workspace_id: string;
    workspace_name: string;
    workspace_slug: string;
    plan_id: string;
    billing_status: string;
    role: WorkspaceRole;
  }>(
    `SELECT w.id AS workspace_id, w.name AS workspace_name, w.slug AS workspace_slug,
            w.plan_id, w.billing_status, wm.role
     FROM workspace_members wm
     INNER JOIN workspaces w ON w.id = wm.workspace_id
     WHERE wm.user_id = $1
     ORDER BY wm.created_at ASC
     LIMIT 1`,
    [user.id]
  );

  if (!membership) {
    return { ok: false, code: 'INVALID_CREDENTIALS', message: 'Conta sem workspace associado.' };
  }

  const session = await createSession(user.id, membership.workspace_id, {
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name },
    workspace: {
      id: membership.workspace_id,
      name: membership.workspace_name,
      slug: membership.workspace_slug,
      planId: membership.plan_id,
      billingStatus: membership.billing_status,
    },
    role: membership.role,
    sessionId: session.sessionId,
    sessionToken: session.token,
  };
}

export async function issuePasswordResetToken(email: string): Promise<{
  user: { id: string; email: string; name: string };
  token: string;
  expiresAt: string;
} | null> {
  const db = await getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.queryOne<{ id: string; email: string; name: string }>(
    'SELECT id, email, name FROM users WHERE email = $1',
    [normalizedEmail]
  );
  if (!user) return null;

  const { token, tokenHash, expiresAt } = createSignedResetToken(user.id, 1800);
  await db.execute(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [generateId('rst'), user.id, tokenHash, expiresAt, new Date().toISOString()]
  );

  return { user, token, expiresAt };
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<{ ok: true; userId: string } | { ok: false; message: string }> {
  const db = await getDb();
  const tokenHash = sha256Hex(token);
  const record = await db.queryOne<{
    id: string;
    user_id: string;
    expires_at: string;
    used_at: string | null;
  }>('SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1', [tokenHash]);

  if (!record || record.used_at || record.expires_at <= new Date().toISOString()) {
    return { ok: false, message: 'Token inválido ou expirado.' };
  }

  if (!verifySignedResetTokenFormat(token, record.user_id)) {
    return { ok: false, message: 'Assinatura do token inválida.' };
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3', [
      passwordHash,
      now,
      record.user_id,
    ]);
    await tx.execute('UPDATE password_reset_tokens SET used_at = $1 WHERE id = $2', [now, record.id]);
    await tx.execute('UPDATE sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL', [
      now,
      record.user_id,
    ]);
  });

  return { ok: true, userId: record.user_id };
}
