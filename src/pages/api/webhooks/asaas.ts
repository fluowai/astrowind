import type { APIRoute } from 'astro';
import { jsonResponse } from '../../../lib/server/http';

export const POST: APIRoute = async () =>
  jsonResponse(
    {
      error: 'Billing ainda não homologado; este webhook não deve ser ativado em produção.',
      code: 'BILLING_NOT_READY',
    },
    503
  );
