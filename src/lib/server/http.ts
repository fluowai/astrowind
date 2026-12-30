import { CSRF_COOKIE_NAME } from './auth';
import { safeEqualString, sha256Hex } from './crypto';
import { getAppUrl, trustProxy } from './env';

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(extraHeaders ?? {}),
  });
  return new Response(JSON.stringify(body), { status, headers });
}

export function getClientIp(request: Request): string {
  if (trustProxy()) {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
      const first = forwarded.split(',')[0]?.trim();
      if (first) return first;
    }
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  return 'local';
}

export function getClientIpHash(request: Request): string {
  return sha256Hex(getClientIp(request)).slice(0, 24);
}

export function isSameOriginRequest(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');

  const allowedOrigins = new Set<string>([url.origin]);
  try {
    allowedOrigins.add(new URL(getAppUrl(url.origin)).origin);
  } catch {
    // ignorar APP_URL inválida
  }

  if (origin) {
    if (origin === 'null') return false;
    try {
      return allowedOrigins.has(new URL(origin).origin);
    } catch {
      return false;
    }
  }

  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  // Requisições server-to-server sem Origin/Referer (ex.: curl/testes de integração com cookie)
  // Ainda serão checadas pelo token CSRF quando autenticadas por cookie.
  return true;
}

export function verifyCsrfHeader(request: Request, cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  const cookies = Object.fromEntries(
    cookieHeader
      .split(';')
      .map((pair) => {
        const idx = pair.indexOf('=');
        if (idx === -1) return ['', ''];
        return [pair.slice(0, idx).trim(), decodeURIComponent(pair.slice(idx + 1).trim())];
      })
      .filter(([k]) => Boolean(k))
  );
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = request.headers.get('x-csrf-token')?.trim();
  if (!cookieToken || !headerToken) return false;
  return safeEqualString(cookieToken, headerToken);
}

export async function readJsonBody<T = unknown>(request: Request): Promise<T | null> {
  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
