import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/server/db';
import { jsonResponse } from '../../../lib/server/http';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.workspace || !locals.user) {
    return jsonResponse({ error: 'Não autenticado.' }, 401);
  }
  const db = await getDb();
  const res = await db.query(
    `SELECT id, order_code, mode, plan_id, billing_cycle, template_slug,
            payment_method, provider, amount_cents, currency, status,
            project_name, desired_domain, checkout_url, paid_at, created_at
     FROM orders
     WHERE workspace_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [locals.workspace.id]
  );
  return jsonResponse({ orders: res.rows });
};
