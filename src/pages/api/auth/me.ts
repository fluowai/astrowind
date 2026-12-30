import type { APIRoute } from 'astro';
import { getWorkspaceEntitlements } from '../../../lib/server/entitlements';
import { jsonResponse } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user || !locals.workspace) {
    return jsonResponse({ authenticated: false }, 401);
  }

  const entitlements = await getWorkspaceEntitlements(locals.workspace.id);
  return jsonResponse({
    authenticated: true,
    user: locals.user,
    workspace: locals.workspace,
    role: locals.role,
    csrfToken: locals.csrfToken,
    entitlements,
  });
};
