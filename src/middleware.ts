import { defineMiddleware } from 'astro:middleware';
import { ensureCsrfCookie, getSessionFromToken, SESSION_COOKIE_NAME } from './lib/server/auth';
import { generateId } from './lib/server/crypto';
import { resolveVerifiedDomainPageSlug } from './lib/server/domains';
import { getBaseDomain, isProduction } from './lib/server/env';
import { isSameOriginRequest, jsonResponse, verifyCsrfHeader } from './lib/server/http';
import { getPublishedPageBySlug } from './lib/server/pages';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_PREFIXES = [
  '/api/webhooks/',
  '/api/public/',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/health',
  '/api/ready',
];

function applySecurityHeaders(headers: Headers, requestUrl: URL, requestId: string): void {
  headers.set('X-Request-Id', requestId);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "img-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self' https:",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );

  if (isProduction() && requestUrl.protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
}

export const onRequest = defineMiddleware(async (context, next) => {
  const requestId = context.request.headers.get('x-request-id')?.slice(0, 64) || generateId('req');
  context.locals.requestId = requestId;
  context.locals.user = null;
  context.locals.workspace = null;
  context.locals.role = null;
  context.locals.sessionId = null;
  context.locals.csrfToken = null;
  context.locals.customDomainPageSlug = null;

  const url = context.url;
  const pathname = url.pathname;

  // Ignorar resolução de sessão/domínio para assets estáticos
  const isStaticAsset =
    pathname.startsWith('/_astro/') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/robots.txt') ||
    pathname.startsWith('/sitemap') ||
    /\.(css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(pathname);

  if (isStaticAsset) {
    const res = await next();
    const out = new Response(res.body, res);
    applySecurityHeaders(out.headers, url, requestId);
    return out;
  }

  // 1. Resolução de domínio customizado ou subdomínio (fora de /api e localhost)
  const hostname = url.hostname.toLowerCase();
  const baseDomain = getBaseDomain();
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
  const isPrimaryHost = hostname === baseDomain || hostname === `www.${baseDomain}` || hostname === `app.${baseDomain}`;

  if (!isLocalHost && !isPrimaryHost && !pathname.startsWith('/api/')) {
    let targetSlug: string | null = null;
    if (hostname.endsWith(`.${baseDomain}`)) {
      const sub = hostname.slice(0, -1 * `.${baseDomain}`.length);
      if (sub && !sub.includes('.') && sub !== 'www' && sub !== 'app' && sub !== 'cname') {
        const pub = await getPublishedPageBySlug(sub);
        if (pub) targetSlug = pub.page.slug;
      }
    } else {
      targetSlug = await resolveVerifiedDomainPageSlug(hostname);
    }

    if (targetSlug && (pathname === '/' || pathname === '')) {
      context.locals.customDomainPageSlug = targetSlug;
      const rewritten = await context.rewrite(`/p/${targetSlug}`);
      const out = new Response(rewritten.body, rewritten);
      applySecurityHeaders(out.headers, url, requestId);
      return out;
    }
  }

  // 2. Carregar sessão real do banco via hash SHA-256 do cookie HTTP-only
  const sessionToken = context.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionToken) {
    const session = await getSessionFromToken(sessionToken);
    if (session) {
      context.locals.sessionId = session.sessionId;
      context.locals.user = session.user;
      context.locals.workspace = session.workspace;
      context.locals.role = session.role;
    }
  }

  // Garantir token CSRF em navegações HTML e sessões autenticadas
  if (!pathname.startsWith('/api/webhooks/')) {
    context.locals.csrfToken = ensureCsrfCookie(context.cookies, url);
  }

  // 3. Verificação Origin + CSRF em mutações /api/*
  if (pathname.startsWith('/api/') && !SAFE_METHODS.has(context.request.method.toUpperCase())) {
    const isWebhook = pathname.startsWith('/api/webhooks/');
    if (!isWebhook && !isSameOriginRequest(context.request, url)) {
      const res = jsonResponse({ error: 'Origem da requisição não autorizada.', code: 'ORIGIN_MISMATCH' }, 403);
      applySecurityHeaders(res.headers, url, requestId);
      return res;
    }

    const isExempt = CSRF_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    if (!isExempt && sessionToken) {
      const csrfValid = verifyCsrfHeader(context.request, context.request.headers.get('cookie'));
      if (!csrfValid) {
        const res = jsonResponse({ error: 'Token CSRF inválido ou ausente.', code: 'CSRF_INVALID' }, 403);
        applySecurityHeaders(res.headers, url, requestId);
        return res;
      }
    }
  }

  const response = await next();
  const out = new Response(response.body, response);
  applySecurityHeaders(out.headers, url, requestId);
  return out;
});
