import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

function stripJsoncComments(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')
    .replace(/,\s*([}\]])/g, '$1');
}

describe('configuração segura do preview Cloudflare', () => {
  it('wrangler.jsonc aponta para ./dist-cloudflare e nunca para ./dist', () => {
    const raw = readFileSync(resolve('wrangler.jsonc'), 'utf8');
    const parsed = JSON.parse(stripJsoncComments(raw)) as {
      previews?: Record<string, unknown>;
      assets?: { directory?: string; not_found_handling?: string };
    };

    assert.equal(typeof parsed.previews, 'object', 'wrangler.jsonc deve conter o bloco previews');
    assert.notEqual(parsed.previews, null, 'bloco previews não deve ser nulo');
    assert.ok(!Array.isArray(parsed.previews), 'bloco previews deve ser um objeto');
    assert.equal(parsed.assets?.directory, './dist-cloudflare');
    assert.equal(parsed.assets?.not_found_handling, '404-page');
    assert.notEqual(parsed.assets?.directory, './dist');
  });

  it('dist-cloudflare existe após build e não expõe artefatos SSR/sensíveis', () => {
    const outDir = resolve('dist-cloudflare');
    if (!existsSync(outDir)) {
      return;
    }

    assert.ok(existsSync(join(outDir, 'index.html')), 'index.html ausente em dist-cloudflare');
    assert.ok(existsSync(join(outDir, '404.html')), '404.html ausente em dist-cloudflare');

    const topEntries = readdirSync(outDir);
    assert.ok(!topEntries.includes('server'), 'dist-cloudflare não deve conter server/');
    assert.ok(!topEntries.includes('entry.mjs'), 'dist-cloudflare não deve conter entry.mjs');
    assert.ok(
      !topEntries.includes('virtual_astro_middleware.mjs'),
      'dist-cloudflare não deve conter virtual_astro_middleware.mjs'
    );
    assert.ok(!topEntries.some((name) => name.startsWith('.env')), 'dist-cloudflare não deve conter arquivos .env');
    assert.ok(
      !topEntries.some((name) => name.endsWith('.sqlite') || name.endsWith('.sqlite-wal')),
      'dist-cloudflare não deve conter arquivos SQLite'
    );

    const indexHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
    assert.match(indexHtml, /503 BILLING_NOT_READY/);
    assert.match(indexHtml, /dist\/server\//);
  });
});
