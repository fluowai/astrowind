import crypto from 'node:crypto';

let ephemeralDevSecret: string | null = null;

function readEnv(key: string): string {
  return (process.env[key] ?? '').trim();
}

export function isProduction(): boolean {
  return readEnv('NODE_ENV') === 'production';
}

export function getAppUrl(fallbackOrigin?: string): string {
  const configured = readEnv('APP_URL');
  if (configured) return configured.replace(/\/+$/, '');
  if (fallbackOrigin) return fallbackOrigin.replace(/\/+$/, '');
  const port = readEnv('PORT') || '4321';
  return `http://localhost:${port}`;
}

export function getBaseDomain(): string {
  return (readEnv('BASE_DOMAIN') || 'lancapage.com.br').toLowerCase().replace(/^\.+|\.+$/g, '');
}

export function getCustomDomainCnameTarget(): string {
  return (readEnv('CUSTOM_DOMAIN_CNAME_TARGET') || `cname.${getBaseDomain()}`).toLowerCase();
}

export function getDatabaseUrl(): string {
  return readEnv('DATABASE_URL') || 'sqlite:./data/lancapage.sqlite';
}

export function isDatabaseSslEnabled(): boolean {
  return readEnv('DATABASE_SSL').toLowerCase() === 'true';
}

export function getSessionTtlHours(): number {
  const parsed = Number.parseInt(readEnv('SESSION_TTL_HOURS') || '168', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 168;
  return Math.min(parsed, 24 * 30);
}

export function shouldUseSecureCookie(requestUrl?: URL): boolean {
  const explicit = readEnv('COOKIE_SECURE').toLowerCase();
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  if (requestUrl) return requestUrl.protocol === 'https:';
  return isProduction();
}

export function trustProxy(): boolean {
  return readEnv('TRUST_PROXY').toLowerCase() === 'true';
}

export function getSessionSecret(): string {
  const configured = readEnv('SESSION_SECRET');
  if (configured.length >= 16) return configured;

  if (isProduction()) {
    throw new Error(
      'SESSION_SECRET não configurado (mínimo 16 caracteres; recomendado 64 hex via openssl rand -hex 32).'
    );
  }

  // Em desenvolvimento/testes locais sem SESSION_SECRET, gera segredo efêmero por processo
  // (nunca grava segredo fixo no repositório).
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

export interface ProviderStatus {
  id: 'stripe' | 'mercadopago' | 'asaas' | 'resend' | 'postgres';
  label: string;
  configured: boolean;
  missingEnvKeys: string[];
  mode?: string;
}

export function getProvidersStatus(): ProviderStatus[] {
  const stripeMissing = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'].filter((k) => !readEnv(k));
  const mpMissing = ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET'].filter((k) => !readEnv(k));
  const asaasMissing = ['ASAAS_API_KEY', 'ASAAS_WEBHOOK_TOKEN'].filter((k) => !readEnv(k));
  const resendMissing = ['RESEND_API_KEY', 'EMAIL_FROM'].filter((k) => !readEnv(k));
  const dbUrl = getDatabaseUrl();
  const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');

  return [
    {
      id: 'stripe',
      label: 'Stripe Billing',
      configured: stripeMissing.length === 0,
      missingEnvKeys: stripeMissing,
    },
    {
      id: 'mercadopago',
      label: 'Mercado Pago (Pix / Cartão / Boleto)',
      configured: mpMissing.length === 0,
      missingEnvKeys: mpMissing,
    },
    {
      id: 'asaas',
      label: 'Asaas (Pix / Boleto / Recorrência)',
      configured: asaasMissing.length === 0,
      missingEnvKeys: asaasMissing,
      mode: readEnv('ASAAS_ENV') || 'production',
    },
    {
      id: 'resend',
      label: 'Resend (E-mail transacional)',
      configured: resendMissing.length === 0,
      missingEnvKeys: resendMissing,
    },
    {
      id: 'postgres',
      label: isPostgres ? 'PostgreSQL (DATABASE_URL)' : 'SQLite local (arquivo)',
      configured: true,
      missingEnvKeys: isPostgres ? [] : ['DATABASE_URL (opcional p/ PostgreSQL em prod)'],
      mode: isPostgres ? 'postgresql' : 'sqlite',
    },
  ];
}

export function getEnvValue(key: string): string {
  return readEnv(key);
}

export function getRateLimitConfig() {
  return {
    windowMs: Math.max(1000, Number.parseInt(readEnv('RATE_LIMIT_WINDOW_MS') || '60000', 10) || 60000),
    authMax: Math.max(1, Number.parseInt(readEnv('RATE_LIMIT_AUTH_MAX') || '10', 10) || 10),
    publicMax: Math.max(1, Number.parseInt(readEnv('RATE_LIMIT_PUBLIC_MAX') || '30', 10) || 30),
  };
}
