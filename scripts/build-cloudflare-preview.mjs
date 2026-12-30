import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const rootDir = process.cwd();
const distClientDir = resolve(rootDir, 'dist', 'client');
const distServerEntry = resolve(rootDir, 'dist', 'server', 'entry.mjs');
const outDir = resolve(rootDir, 'dist-cloudflare');

const FORBIDDEN_DIRS = new Set(['server', 'node_modules']);
const FORBIDDEN_EXTENSIONS = ['.sqlite', '.sqlite-shm', '.sqlite-wal', '.db', '.env'];
const FORBIDDEN_FILES = new Set(['entry.mjs', 'virtual_astro_middleware.mjs']);

const STATIC_ROUTES = [
  '/',
  '/original',
  '/templates',
  '/pricing',
  '/about',
  '/services',
  '/contact',
  '/privacy',
  '/terms',
  '/homes/saas',
  '/homes/startup',
  '/homes/mobile-app',
  '/homes/personal',
  '/landing/product',
  '/landing/sales',
  '/landing/click-through',
  '/landing/lead-generation',
  '/landing/pre-launch',
  '/landing/subscription',
];

function ensureSafeOutputDir(dir, isRoot = true) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.name.startsWith('.env') || FORBIDDEN_FILES.has(entry.name)) {
      throw new Error(`Arquivo não permitido detectado em dist-cloudflare: ${fullPath}`);
    }
    if (FORBIDDEN_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      throw new Error(`Arquivo sensível detectado em dist-cloudflare: ${fullPath}`);
    }
    if (entry.isDirectory()) {
      if (isRoot && FORBIDDEN_DIRS.has(entry.name)) {
        throw new Error(`Diretório não permitido detectado em dist-cloudflare: ${entry.name}`);
      }
      ensureSafeOutputDir(fullPath, false);
    }
  }
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Não foi possível obter uma porta livre.')));
        return;
      }
      const { port } = addr;
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // servidor ainda iniciando
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Servidor SSR temporário não respondeu em ${baseUrl}/api/health dentro de ${timeoutMs}ms.`);
}

function resolveLocalImageHref(rawUrl) {
  const decoded = rawUrl.replace(/&amp;/g, '&');
  const idx = decoded.indexOf('/_image?');
  if (idx === -1) return rawUrl;
  const prefix = decoded.slice(0, idx);
  try {
    const parsed = new URL(decoded.slice(idx), 'http://127.0.0.1');
    const href = parsed.searchParams.get('href');
    if (href) {
      if (href.startsWith('/_astro/')) {
        return prefix ? `${prefix}${href}` : href;
      }
      if (href.startsWith('https://') || href.startsWith('http://')) {
        return href;
      }
    }
  } catch {
    // manter original se URL inválida
  }
  return rawUrl;
}

function rewriteImageEndpoints(html) {
  // Normaliza atributos src="/_image?href=...", content=".../_image?href=..." e srcset="/_image?href=... 640w, ..."
  let updated = html.replace(/\bsrc=(["'])(\/_image\?[^"']+)\1/g, (_match, quote, url) => {
    return `src=${quote}${resolveLocalImageHref(url)}${quote}`;
  });

  updated = updated.replace(/\bcontent=(["'])([^"']*\/_image\?[^"']+)\1/g, (_match, quote, url) => {
    return `content=${quote}${resolveLocalImageHref(url)}${quote}`;
  });

  updated = updated.replace(/\bsrcset=(["'])([^"']+)\1/g, (_match, quote, srcsetVal) => {
    if (!srcsetVal.includes('/_image?')) return _match;
    const seen = new Set();
    const parts = srcsetVal
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const spaceIdx = item.search(/\s/);
        const urlPart = spaceIdx === -1 ? item : item.slice(0, spaceIdx);
        const descriptor = spaceIdx === -1 ? '' : item.slice(spaceIdx);
        const resolved = resolveLocalImageHref(urlPart);
        if (resolved.startsWith('/_astro/') || resolved.startsWith('https://') || resolved.startsWith('http://')) {
          if (seen.has(resolved)) return null;
          seen.add(resolved);
          return `${resolved}${descriptor}`;
        }
        return item;
      })
      .filter(Boolean);
    if (parts.length === 1) {
      return `srcset=${quote}${parts[0].replace(/\s+\d+[wx]$/, '')}${quote}`;
    }
    return `srcset=${quote}${parts.join(', ')}${quote}`;
  });

  return updated;
}

function injectPreviewNotice(html, route) {
  const is404 = route === '/404';
  const badgeText = is404
    ? 'Prévia estática Cloudflare (PR #1): acesso à conta, painel, formulários, publicação e pagamentos exigem uma implantação com servidor.'
    : 'Prévia estática Cloudflare · Conta, painel, formulários, publicação e pagamentos indisponíveis nesta prévia';

  const quickLinks = is404
    ? `<span style="margin-left:8px;white-space:nowrap;"><a href="/" style="text-decoration:underline;font-weight:600;color:inherit;">Início</a> · <a href="/original" style="text-decoration:underline;font-weight:600;color:inherit;">Original</a> · <a href="/templates" style="text-decoration:underline;font-weight:600;color:inherit;">Templates</a> · <a href="/blog/" style="text-decoration:underline;font-weight:600;color:inherit;">Blog</a></span>`
    : `<span style="margin-left:8px;white-space:nowrap;"><a href="/original" style="text-decoration:underline;font-weight:600;color:inherit;">Ver home original</a></span>`;

  const notice = `<div data-cf-preview-notice style="border-top:1px solid rgba(148,163,184,0.28);background:rgba(15,23,42,0.03);padding:10px 16px;text-align:center;font-size:12px;line-height:1.45;color:#64748b;font-family:var(--aw-font-sans,Inter,system-ui,sans-serif);">${badgeText}${quickLinks}</div>`;

  if (html.includes('</body>')) {
    return html.replace('</body>', `${notice}\n</body>`);
  }
  return `${html}\n${notice}`;
}

function finalizeStaticHtml(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      finalizeStaticHtml(path);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      let html = readFileSync(path, 'utf8');
      // Formulários reais exigem servidor. Preservar method="dialog", usado para fechar diálogos.
      html = html.replace(/<form\b[^>]*>/gi, (formTag) => {
        if (/\bmethod\s*=\s*["']dialog["']/i.test(formTag)) return formTag;
        const notice =
          '<p role="note" style="font-size:0.875rem;color:#64748b;">Formulário indisponível nesta prévia estática.</p>';
        return `${notice}${formTag.replace(/^<form\b/i, '<form inert aria-disabled="true"')}`;
      });
      if (/<meta\s+name=["']robots["']/i.test(html)) {
        html = html.replace(
          /<meta\s+name=["']robots["']\s+content=["'][^"']*["']\s*\/?>/i,
          '<meta name="robots" content="noindex, nofollow">'
        );
      } else if (html.includes('</head>')) {
        html = html.replace('</head>', '<meta name="robots" content="noindex, nofollow">\n</head>');
      }
      html = injectPreviewNotice(html, path === join(outDir, '404.html') ? '/404' : '');
      writeFileSync(path, html, 'utf8');
    }
  }
}

function sanitizeHtmlForStaticPreview(html, baseUrl) {
  let out = html;
  // Garantir que URLs locais efêmeras não vazem no HTML
  out = out.replaceAll(baseUrl, 'https://lancapage.com.br');
  // Reescrever endpoints SSR /_image para os ativos estáticos em /_astro/
  out = rewriteImageEndpoints(out);
  return out;
}

function writeRouteHtml(route, html) {
  if (route === '/') {
    writeFileSync(join(outDir, 'index.html'), html, 'utf8');
    return;
  }
  if (route === '/404') {
    writeFileSync(join(outDir, '404.html'), html, 'utf8');
    return;
  }
  const clean = route.replace(/^\/+|\/+$/g, '');
  const targetPath = join(outDir, clean, 'index.html');
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, html, 'utf8');
}

if (!existsSync(distClientDir)) {
  throw new Error('Diretório dist/client não encontrado. Execute "astro build" antes de gerar o preview Cloudflare.');
}
if (!existsSync(distServerEntry)) {
  throw new Error('Arquivo dist/server/entry.mjs não encontrado. Execute "astro build" antes de gerar o preview.');
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

cpSync(distClientDir, outDir, {
  recursive: true,
  filter: (src) => !src.includes(join('dist', 'server')),
});

const tempDbDir = mkdtempSync(join(tmpdir(), 'lancapage-cf-preview-'));
const tempSqlitePath = join(tempDbDir, 'preview.sqlite');
const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;

let childLogs = '';
const child = spawn(process.execPath, [distServerEntry], {
  cwd: rootDir,
  env: {
    PATH: process.env.PATH,
    HOME: tempDbDir,
    HOST: '127.0.0.1',
    PORT: String(port),
    NODE_ENV: 'production',
    SQLITE_PATH: tempSqlitePath,
    DATABASE_URL: '',
    APP_URL: baseUrl,
    PUBLIC_APP_URL: baseUrl,
    SESSION_SECRET: randomBytes(32).toString('hex'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

child.stdout?.on('data', (chunk) => {
  childLogs += chunk.toString();
});
child.stderr?.on('data', (chunk) => {
  childLogs += chunk.toString();
});

try {
  await waitForServer(baseUrl);

  for (const route of STATIC_ROUTES) {
    const res = await fetch(`${baseUrl}${route}`);
    if (!res.ok) {
      throw new Error(`Falha ao pré-renderizar ${route}: HTTP ${res.status}\n${childLogs}`);
    }
    const html = await res.text();
    writeRouteHtml(route, sanitizeHtmlForStaticPreview(html, baseUrl));
  }

  // Capturar página 404 real do AstroWind
  const res404 = await fetch(`${baseUrl}/__cf-preview-404-template__`);
  const html404 = await res404.text();
  writeRouteHtml('/404', sanitizeHtmlForStaticPreview(html404, baseUrl));
} finally {
  if (!child.killed) {
    child.kill('SIGTERM');
    await new Promise((resolveExit) => {
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // processo já encerrado
        }
        resolveExit();
      }, 3000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolveExit();
      });
    });
  }
  rmSync(tempDbDir, { recursive: true, force: true });
}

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

finalizeStaticHtml(outDir);
ensureSafeOutputDir(outDir);
console.log(
  `[cf-preview] dist-cloudflare gerado com layout real AstroWind (${STATIC_ROUTES.length} rotas + 404.html, sem artefatos de dist/server/).`
);
