import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = process.cwd();
const distClientDir = resolve(rootDir, 'dist', 'client');
const outDir = resolve(rootDir, 'dist-cloudflare');

const FORBIDDEN_TOP_LEVEL = new Set(['server', 'node_modules']);
const FORBIDDEN_EXTENSIONS = ['.sqlite', '.sqlite-shm', '.sqlite-wal', '.db', '.env'];

function ensureSafeOutputDir(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (FORBIDDEN_TOP_LEVEL.has(entry.name) || entry.name.startsWith('.env')) {
      throw new Error(`Artefato não permitido detectado em dist-cloudflare: ${entry.name}`);
    }
    if (FORBIDDEN_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      throw new Error(`Arquivo sensível detectado em dist-cloudflare: ${entry.name}`);
    }
    if (entry.name === 'entry.mjs' || entry.name === 'virtual_astro_middleware.mjs') {
      throw new Error(`Arquivo SSR não permitido detectado em dist-cloudflare: ${entry.name}`);
    }
  }
}

function buildIndexHtml() {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>LançaPage — Preview Estático Cloudflare (PR #1)</title>
    <style>
      :root {
        color-scheme: dark;
        --bg: #090b13;
        --card: #111827;
        --border: #1f2937;
        --text: #e5e7eb;
        --muted: #9ca3af;
        --accent: #6366f1;
        --ok: #10b981;
        --warn: #f59e0b;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: var(--bg);
        color: var(--text);
        line-height: 1.55;
      }
      main {
        max-width: 820px;
        margin: 0 auto;
        padding: 40px 20px 64px;
      }
      .badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.02em;
        border: 1px solid rgba(245, 158, 11, 0.45);
        background: rgba(245, 158, 11, 0.14);
        color: #fcd34d;
      }
      h1 {
        margin: 14px 0 10px;
        font-size: clamp(1.7rem, 3.5vw, 2.3rem);
        line-height: 1.15;
      }
      p { margin: 0 0 14px; color: var(--muted); }
      .card {
        margin-top: 20px;
        padding: 18px 20px;
        border: 1px solid var(--border);
        border-radius: 12px;
        background: var(--card);
      }
      .card h2 {
        margin: 0 0 10px;
        font-size: 1rem;
        color: var(--text);
      }
      ul {
        margin: 0;
        padding-left: 18px;
        color: var(--muted);
      }
      li { margin: 6px 0; }
      code {
        padding: 2px 6px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.08);
        color: #f3f4f6;
        font-size: 0.9em;
      }
      .links {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 12px;
      }
      .links a {
        display: inline-block;
        padding: 8px 14px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: rgba(99, 102, 241, 0.16);
        color: #e0e7ff;
        text-decoration: none;
        font-size: 0.92rem;
        font-weight: 500;
      }
      .links a:hover { border-color: var(--accent); }
      .status-ok { color: var(--ok); font-weight: 600; }
      .status-warn { color: var(--warn); font-weight: 600; }
      footer {
        margin-top: 28px;
        font-size: 0.85rem;
        color: var(--muted);
      }
    </style>
  </head>
  <body>
    <main>
      <span class="badge">Preview Estático Cloudflare · PR #1 · Não é Produção</span>
      <h1>LançaPage — Preview seguro sem runtime SSR</h1>
      <p>
        Este preview publica exclusivamente ativos estáticos seguros gerados em
        <code>dist-cloudflare/</code>. O diretório <code>dist/server/</code>
        (código de servidor, autenticação, banco, migrations, webhooks e billing)
        <strong>não é publicado</strong> como asset estático.
      </p>

      <section class="card">
        <h2>Por que as rotas SaaS não rodam neste preview estático?</h2>
        <ul>
          <li>A aplicação principal usa <code>output: 'server'</code> com <code>@astrojs/node</code> (standalone).</li>
          <li>Os módulos de servidor dependem de <code>node:sqlite</code>, <code>pg</code>, <code>node:fs</code>, <code>node:path</code> e <code>node:dns/promises</code>.</li>
          <li>Rotas como <code>/login</code>, <code>/register</code>, <code>/dashboard</code>, <code>/checkout</code>, <code>/p/[slug]</code> e <code>/api/*</code> exigem o servidor Node.js com banco PostgreSQL ou SQLite.</li>
        </ul>
      </section>

      <section class="card">
        <h2>Status real e limites conhecidos</h2>
        <ul>
          <li><span class="status-ok">Proteção aplicada:</span> <code>wrangler.jsonc</code> aponta para <code>./dist-cloudflare</code>, evitando exposição de <code>dist/server/</code>.</li>
          <li><span class="status-warn">Billing e webhooks bloqueados:</span> endpoints Stripe, Mercado Pago e Asaas retornam preventivamente <code>503 BILLING_NOT_READY</code>.</li>
          <li><span class="status-warn">Validações pendentes:</span> PostgreSQL, Docker Compose, DNS externo e gateways reais ainda não foram homologados em ambiente externo.</li>
        </ul>
      </section>

      <section class="card">
        <h2>Páginas estáticas disponíveis neste preview</h2>
        <div class="links">
          <a href="/landing/">Guia de Landing Pages</a>
          <a href="/blog/">Blog (prerenderizado)</a>
          <a href="/rss.xml">Feed RSS</a>
          <a href="/sitemap-index.xml">Sitemap</a>
        </div>
      </section>

      <footer>
        Branch <code>feat/saas-landing-pages</code> · Sem merge em <code>main</code> e sem deploy em produção.
      </footer>
    </main>
  </body>
</html>
`;
}

function buildNotFoundHtml() {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Rota indisponível no Preview Estático — LançaPage</title>
    <style>
      :root { color-scheme: dark; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #090b13;
        color: #e5e7eb;
        padding: 20px;
      }
      main {
        max-width: 560px;
        border: 1px solid #1f2937;
        border-radius: 12px;
        padding: 24px;
        background: #111827;
      }
      h1 { margin: 0 0 10px; font-size: 1.4rem; }
      p { margin: 0 0 14px; color: #9ca3af; line-height: 1.5; }
      code {
        padding: 2px 6px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.08);
        color: #f3f4f6;
      }
      a {
        display: inline-block;
        margin-right: 10px;
        margin-top: 6px;
        padding: 8px 14px;
        border-radius: 8px;
        border: 1px solid #374151;
        background: rgba(99, 102, 241, 0.16);
        color: #e0e7ff;
        text-decoration: none;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>404 — Rota SSR indisponível neste preview estático</h1>
      <p>
        Este deploy do Cloudflare publica apenas ativos estáticos seguros de
        <code>dist-cloudflare/</code> (sem <code>dist/server/</code>). Rotas
        dinâmicas como <code>/login</code>, <code>/dashboard</code>,
        <code>/checkout</code>, <code>/p/[slug]</code> e <code>/api/*</code>
        dependem do runtime Node.js SSR com PostgreSQL ou SQLite.
      </p>
      <p>Billing e webhooks permanecem bloqueados com <code>503 BILLING_NOT_READY</code>.</p>
      <a href="/">Status do preview</a>
      <a href="/blog/">Blog</a>
      <a href="/landing/">Guia</a>
    </main>
  </body>
</html>
`;
}

if (!existsSync(distClientDir)) {
  throw new Error('Diretório dist/client não encontrado. Execute "astro build" antes de gerar o preview Cloudflare.');
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

cpSync(distClientDir, outDir, {
  recursive: true,
  filter: (src) => !src.includes(`${join('dist', 'server')}`),
});

writeFileSync(join(outDir, 'index.html'), buildIndexHtml(), 'utf8');
writeFileSync(join(outDir, '404.html'), buildNotFoundHtml(), 'utf8');

const headersContent = [
  '/_astro/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: SAMEORIGIN',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  X-Robots-Tag: noindex, nofollow',
  '',
].join('\n');
writeFileSync(join(outDir, '_headers'), headersContent, 'utf8');

ensureSafeOutputDir(outDir);
console.log('[cf-preview] dist-cloudflare gerado com sucesso (sem artefatos de dist/server/).');
