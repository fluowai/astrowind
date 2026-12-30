#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function loadDbModule() {
  const prebuilt = resolve('dist-scripts/db.mjs');
  if (existsSync(prebuilt)) {
    return import(pathToFileURL(prebuilt).href);
  }

  const esbuild = await import('esbuild');
  const outFile = join(tmpdir(), `lancapage-migrate-${process.pid}.mjs`);
  await esbuild.build({
    entryPoints: [resolve('src/lib/server/db/index.ts')],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['pg', 'node:*'],
    alias: {
      '~': resolve('src'),
    },
  });
  return import(pathToFileURL(outFile).href);
}

async function main() {
  const dbMod = await loadDbModule();
  await dbMod.getDb();
  const applied = await dbMod.getAppliedMigrations();
  console.log('[migrate] Banco pronto. Migrations aplicadas:');
  for (const m of applied) {
    console.log(`  - v${m.version} (${m.name}) em ${m.applied_at}`);
  }
  if (typeof dbMod.resetDbConnectionForTests === 'function') {
    await dbMod.resetDbConnectionForTests();
  }
}

main().catch((err) => {
  console.error('[migrate] Erro ao aplicar migrations:', err);
  process.exit(1);
});
