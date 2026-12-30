import { hmacSha256Hex, safeEqualString } from '../crypto';
import { getEnvValue } from '../env';

export interface StripeCheckoutInput {
  orderId: string;
  orderCode: string;
  workspaceId: string;
  customerEmail: string;
  title: string;
  amountCents: number;
  mode: 'subscription' | 'payment';
  interval?: 'month' | 'year';
  successUrl: string;
  cancelUrl: string;
}

export function getMissingStripeEnvKeys(): string[] {
  return ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'].filter((k) => !getEnvValue(k));
}

export function isStripeConfigured(): boolean {
  return getMissingStripeEnvKeys().length === 0;
}

export async function createStripeCheckoutSession(
  input: StripeCheckoutInput
): Promise<
  | { ok: true; sessionId: string; checkoutUrl: string }
  | { ok: false; code: 'NOT_CONFIGURED' | 'PROVIDER_ERROR'; message: string; missingEnvKeys?: string[] }
> {
  const secretKey = getEnvValue('STRIPE_SECRET_KEY');
  const missing = getMissingStripeEnvKeys();
  if (!secretKey || missing.length > 0) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'Stripe não configurado neste ambiente. Defina STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET.',
      missingEnvKeys: missing,
    };
  }

  const form = new URLSearchParams();
  form.set('mode', input.mode);
  form.set('success_url', input.successUrl);
  form.set('cancel_url', input.cancelUrl);
  form.set('customer_email', input.customerEmail);
  form.set('client_reference_id', input.orderId);
  form.set('metadata[order_id]', input.orderId);
  form.set('metadata[order_code]', input.orderCode);
  form.set('metadata[workspace_id]', input.workspaceId);
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'brl');
  form.set('line_items[0][price_data][unit_amount]', String(input.amountCents));
  form.set('line_items[0][price_data][product_data][name]', input.title);
  if (input.mode === 'subscription' && input.interval) {
    form.set('line_items[0][price_data][recurring][interval]', input.interval);
  }

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': input.orderId,
      },
      body: form.toString(),
    });

    const data = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!res.ok || !data.id || !data.url) {
      return {
        ok: false,
        code: 'PROVIDER_ERROR',
        message: data.error?.message || `Stripe retornou HTTP ${res.status}.`,
      };
    }

    return { ok: true, sessionId: data.id, checkoutUrl: data.url };
  } catch (err) {
    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: err instanceof Error ? err.message : 'Erro ao comunicar com o Stripe.',
    };
  }
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  toleranceSeconds = 300
): boolean {
  const secret = getEnvValue('STRIPE_WEBHOOK_SECRET');
  if (!secret || !signatureHeader) return false;

  const parts = signatureHeader.split(',').map((p) => p.trim());
  const timestamp = parts.find((p) => p.startsWith('t='))?.slice(2);
  const signatures = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));

  if (!timestamp || signatures.length === 0) return false;
  const tsNum = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(tsNum)) return false;

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNum);
  if (ageSeconds > toleranceSeconds) return false;

  const expected = hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  return signatures.some((sig) => safeEqualString(sig, expected));
}
