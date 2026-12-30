import fs from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { getDatabaseUrl, isDatabaseSslEnabled } from '../env';
import { MIGRATIONS } from './migrations';

export type SqlParam = string | number | bigint | null | undefined;

export interface DbQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  dialect: 'postgres' | 'sqlite';
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<DbQueryResult<T>>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  execute(sql: string, params?: SqlParam[]): Promise<{ rowCount: number }>;
  execScript(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Converte placeholders PostgreSQL ($1, $2, ...) em placeholders posicionais SQLite (?)
 * preservando a ordem exata e permitindo reuso do mesmo índice ($1 usado duas vezes).
 */
function toSqliteParams(
  sql: string,
  params: SqlParam[] = []
): { sql: string; values: Array<string | number | bigint | null> } {
  const values: Array<string | number | bigint | null> = [];
  const converted = sql.replace(/\$(\d+)/g, (_match, numStr: string) => {
    const idx = Number.parseInt(numStr, 10) - 1;
    const raw = params[idx];
    values.push(raw === undefined ? null : raw);
    return '?';
  });
  return { sql: converted, values };
}

function normalizePgParams(params: SqlParam[] = []): Array<string | number | bigint | null> {
  return params.map((v) => (v === undefined ? null : v));
}

function createPgClientFromQueryable(queryable: Pool | PoolClient, ownerPool?: Pool): DbClient {
  const client: DbClient = {
    dialect: 'postgres',
    async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
      const res = await queryable.query(sql, normalizePgParams(params));
      return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
      const res = await queryable.query(sql, normalizePgParams(params));
      return (res.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []) {
      const res = await queryable.query(sql, normalizePgParams(params));
      return { rowCount: res.rowCount ?? 0 };
    },
    async execScript(sql: string) {
      await queryable.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (!ownerPool) {
        return fn(client);
      }
      const conn = await ownerPool.connect();
      try {
        await conn.query('BEGIN');
        const tx = createPgClientFromQueryable(conn);
        const result = await fn(tx);
        await conn.query('COMMIT');
        return result;
      } catch (err) {
        await conn.query('ROLLBACK');
        throw err;
      } finally {
        conn.release();
      }
    },
    async close() {
      if (ownerPool) {
        await ownerPool.end();
      }
    },
  };
  return client;
}

async function createSqliteClient(rawUrl: string): Promise<DbClient> {
  const { DatabaseSync } = await import('node:sqlite');
  let dbPath = rawUrl;
  if (dbPath.startsWith('sqlite:')) dbPath = dbPath.slice('sqlite:'.length);
  if (dbPath.startsWith('file:')) dbPath = dbPath.slice('file:'.length);

  if (dbPath !== ':memory:') {
    const resolved = path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    dbPath = resolved;
  }

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') {
    sqlite.exec('PRAGMA journal_mode = WAL;');
  }

  const makeClient = (inTx: boolean): DbClient => {
    const client: DbClient = {
      dialect: 'sqlite',
      async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
        const { sql: q, values } = toSqliteParams(sql, params);
        const stmt = sqlite.prepare(q);
        const rows = stmt.all(...values) as T[];
        return { rows, rowCount: rows.length };
      },
      async queryOne<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
        const { sql: q, values } = toSqliteParams(sql, params);
        const stmt = sqlite.prepare(q);
        const row = stmt.get(...values) as T | undefined;
        return row ?? null;
      },
      async execute(sql: string, params: SqlParam[] = []) {
        const { sql: q, values } = toSqliteParams(sql, params);
        const stmt = sqlite.prepare(q);
        const info = stmt.run(...values);
        return { rowCount: Number(info.changes ?? 0) };
      },
      async execScript(sql: string) {
        sqlite.exec(sql);
      },
      async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
        if (inTx) {
          return fn(client);
        }
        sqlite.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(makeClient(true));
          sqlite.exec('COMMIT;');
          return result;
        } catch (err) {
          try {
            sqlite.exec('ROLLBACK;');
          } catch {
            // ignorar erro se transação já foi revertida
          }
          throw err;
        }
      },
      async close() {
        sqlite.close();
      },
    };
    return client;
  };

  return makeClient(false);
}

async function runMigrations(db: DbClient): Promise<void> {
  await db.execScript(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  for (const migration of MIGRATIONS) {
    const existing = await db.queryOne<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM schema_migrations WHERE version = $1',
      [migration.version]
    );
    if (existing) {
      if (existing.checksum !== migration.checksum) {
        throw new Error(`Checksum divergente para migration ${migration.version}; interrompendo inicialização.`);
      }
      continue;
    }

    await db.transaction(async (tx) => {
      await tx.execScript(migration.sql);
      await tx.execute('INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES ($1, $2, $3, $4)', [
        migration.version,
        migration.name,
        migration.checksum,
        new Date().toISOString(),
      ]);
    });
  }
}

let dbPromise: Promise<DbClient> | null = null;
let currentDbUrl: string | null = null;

export async function getDb(): Promise<DbClient> {
  const url = getDatabaseUrl();
  if (dbPromise && currentDbUrl === url) {
    return dbPromise;
  }

  currentDbUrl = url;
  dbPromise = (async () => {
    let client: DbClient;
    if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
      const pgModule = await import('pg');
      const PoolCtor = pgModule.Pool ?? pgModule.default?.Pool;
      const pool = new PoolCtor({
        connectionString: url,
        ssl: isDatabaseSslEnabled() ? { rejectUnauthorized: true } : false,
        max: 10,
        idleTimeoutMillis: 30_000,
      });
      client = createPgClientFromQueryable(pool, pool);
    } else {
      client = await createSqliteClient(url);
    }

    await runMigrations(client);
    return client;
  })();

  return dbPromise;
}

export async function getAppliedMigrations(): Promise<Array<{ version: string; name: string; applied_at: string }>> {
  const db = await getDb();
  const res = await db.query<{ version: string; name: string; applied_at: string }>(
    'SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC'
  );
  return res.rows;
}

export async function resetDbConnectionForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.close();
    } catch {
      // ignorar
    }
  }
  dbPromise = null;
  currentDbUrl = null;
}
