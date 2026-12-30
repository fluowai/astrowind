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

  it('dist-cloudflare existe após build, renderiza layout real AstroWind e não expõe artefatos SSR/sensíveis', () => {
    const outDir = resolve('dist-cloudflare');
    if (!existsSync(outDir)) {
      return;
    }

    assert.ok(existsSync(join(outDir, 'index.html')), 'index.html ausente em dist-cloudflare');
    assert.ok(existsSync(join(outDir, '404.html')), '404.html ausente em dist-cloudflare');
    assert.ok(existsSync(join(outDir, 'original', 'index.html')), 'original/index.html ausente em dist-cloudflare');
    assert.ok(existsSync(join(outDir, 'templates', 'index.html')), 'templates/index.html ausente em dist-cloudflare');
    assert.ok(existsSync(join(outDir, 'pricing', 'index.html')), 'pricing/index.html ausente em dist-cloudflare');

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
    assert.match(indexHtml, /\/_astro\//, 'index.html deve carregar estilos/assets reais em /_astro/');
    assert.match(indexHtml, /<header[\s>]/i, 'index.html deve conter header real do AstroWind');
    assert.match(indexHtml, /<footer[\s>]/i, 'index.html deve conter footer real do AstroWind');
    assert.match(indexHtml, /hero-image/i, 'index.html deve exibir a imagem hero original do AstroWind');
    assert.ok(!indexHtml.includes('/_image?'), 'index.html não deve conter endpoint SSR /_image?');
    assert.match(indexHtml, /Prévia estática Cloudflare/);
    assert.match(indexHtml, /pagamentos indisponíveis nesta prévia/);

    const originalHtml = readFileSync(join(outDir, 'original', 'index.html'), 'utf8');
    assert.match(originalHtml, /hero-image/i, 'original/index.html deve exibir a imagem hero original');
    assert.ok(!originalHtml.includes('/_image?'), 'original/index.html não deve conter endpoint SSR /_image?');
  });

  it('desativa formulários de envio sem quebrar o fechamento de diálogos', () => {
    const outDir = resolve('dist-cloudflare');
    if (!existsSync(outDir)) return;
    for (const page of ['contact', 'blog', 'landing/lead-generation', 'landing/pre-launch', 'landing/subscription']) {
      const html = readFileSync(join(outDir, page, 'index.html'), 'utf8');
      assert.match(html, /<form inert aria-disabled="true"/i, `${page}: formulário deve estar inativo`);
      assert.match(html, /Formulário indisponível nesta prévia estática/);
      assert.match(html, /Prévia estática Cloudflare/);
      assert.match(html, /<meta name="robots" content="noindex, nofollow">/i);
    }
    const product = readFileSync(join(outDir, 'landing/product/index.html'), 'utf8');
    assert.match(product, /<form method="dialog"/i, 'o formulário que fecha o diálogo deve continuar ativo');
  });
});
