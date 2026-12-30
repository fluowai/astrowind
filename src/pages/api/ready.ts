import type { APIRoute } from 'astro';
import { getAppliedMigrations, getDb } from '../../lib/server/db';
import { getProvidersStatus } from '../../lib/server/env';
import { jsonResponse } from '../../lib/server/http';

export const GET: APIRoute = async () => {
  try {
    const db = await getDb();
    await db.queryOne('SELECT 1 AS ok');
    const migrations = await getAppliedMigrations();
    const providers = getProvidersStatus();

    return jsonResponse({
      status: 'ready',
      database: {
        connected: true,
        dialect: db.dialect,
        migrationsApplied: migrations.length,
        latestMigration: migrations[migrations.length - 1]?.version ?? null,
      },
      providers,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse(
      {
        status: 'not_ready',
        error: err instanceof Error ? err.message : 'Banco de dados indisponível.',
      },
      503
    );
  }
};
