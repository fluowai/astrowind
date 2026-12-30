import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import esbuild from 'esbuild';

const files = ['production.test.ts', 'billing-safety.test.ts', 'cloudflare-preview.test.ts'];
const outputFiles = files.map((name) => join(tmpdir(), `lancapage-${process.pid}-${name.replace('.ts', '.mjs')}`));
try {
  for (const [index, file] of files.entries()) {
    await esbuild.build({
      entryPoints: [resolve('tests', file)],
      outfile: outputFiles[index],
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      external: ['pg', 'node:*'],
      alias: { '~': resolve('src') },
    });
  }
  const result = spawnSync(process.execPath, ['--test', ...outputFiles], {
    stdio: 'inherit',
    env: process.env,
  });
  process.exitCode = result.status ?? 1;
} finally {
  for (const file of outputFiles) rmSync(file, { force: true });
}
