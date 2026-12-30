import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/server/db';
import { jsonResponse } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const pageId = url.searchParams.get('pageId')?.trim();
  const db = await getDb();

  const res = pageId
    ? await db.query(
        `SELECT l.id, l.page_id, lp.title AS page_title, lp.slug AS page_slug,
                l.name, l.email, l.phone, l.message, l.source_url, l.utm_json, l.created_at
         FROM leads l
         INNER JOIN landing_pages lp ON lp.id = l.page_id
         WHERE l.workspace_id = $1 AND l.page_id = $2
         ORDER BY l.created_at DESC
         LIMIT 200`,
        [locals.workspace.id, pageId]
      )
    : await db.query(
        `SELECT l.id, l.page_id, lp.title AS page_title, lp.slug AS page_slug,
                l.name, l.email, l.phone, l.message, l.source_url, l.utm_json, l.created_at
         FROM leads l
         INNER JOIN landing_pages lp ON lp.id = l.page_id
         WHERE l.workspace_id = $1
         ORDER BY l.created_at DESC
         LIMIT 200`,
        [locals.workspace.id]
      );

  return jsonResponse({ leads: res.rows });
};
