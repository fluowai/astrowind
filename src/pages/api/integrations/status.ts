import type { APIRoute } from 'astro';
import { getProvidersStatus } from '../../../lib/server/env';
import { jsonResponse } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user || !locals.workspace) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  return jsonResponse({
    providers: getProvidersStatus(),
  });
};
