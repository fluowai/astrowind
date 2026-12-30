import { hmacSha256Hex, safeEqualString } from '../crypto';
import { getEnvValue } from '../env';

export interface MercadoPagoCheckoutInput {
  orderId: string;
  orderCode: string;
  workspaceId: string;
  customerEmail: string;
  title: string;
  amountCents: number;
  paymentMethod: 'pix' | 'card' | 'boleto';
  successUrl: string;
  cancelUrl: string;
  notificationUrl: string;
}

export function getMissingMercadoPagoEnvKeys(): string[] {
  return ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET'].filter((k) => !getEnvValue(k));
}

export function isMercadoPagoConfigured(): boolean {
  return getMissingMercadoPagoEnvKeys().length === 0;
}

export async function createMercadoPagoCheckout(input: MercadoPagoCheckoutInput): Promise<
  | {
      ok: true;
      providerCheckoutId: string;
      checkoutUrl?: string;
      pixQrCode?: string;
      pixCopyPaste?: string;
    }
  | { ok: false; code: 'NOT_CONFIGURED' | 'PROVIDER_ERROR'; message: string; missingEnvKeys?: string[] }
> {
  const accessToken = getEnvValue('MERCADOPAGO_ACCESS_TOKEN');
  const missing = getMissingMercadoPagoEnvKeys();
  if (!accessToken || missing.length > 0) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message:
        'Mercado Pago não configurado neste ambiente. Defina MERCADOPAGO_ACCESS_TOKEN e MERCADOPAGO_WEBHOOK_SECRET.',
      missingEnvKeys: missing,
    };
  }

  try {
    if (input.paymentMethod === 'pix') {
      const res = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': input.orderId,
        },
        body: JSON.stringify({
          transaction_amount: Number((input.amountCents / 100).toFixed(2)),
          description: `${input.title} (${input.orderCode})`,
          payment_method_id: 'pix',
          external_reference: input.orderId,
          notification_url: input.notificationUrl,
          payer: { email: input.customerEmail },
        }),
      });
      const data = (await res.json()) as {
        id?: string | number;
        point_of_interaction?: {
          transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string };
        };
        message?: string;
      };
      if (!res.ok || !data.id) {
        return {
          ok: false,
          code: 'PROVIDER_ERROR',
          message: data.message || `Mercado Pago retornou HTTP ${res.status}.`,
        };
      }
      const txData = data.point_of_interaction?.transaction_data;
      return {
        ok: true,
        providerCheckoutId: String(data.id),
        checkoutUrl: txData?.ticket_url,
        pixCopyPaste: txData?.qr_code,
        pixQrCode: txData?.qr_code_base64,
      };
    }

    const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        external_reference: input.orderId,
        notification_url: input.notificationUrl,
        payer: { email: input.customerEmail },
        items: [
          {
            id: input.orderCode,
            title: input.title,
            quantity: 1,
            currency_id: 'BRL',
            unit_price: Number((input.amountCents / 100).toFixed(2)),
          },
        ],
        back_urls: {
          success: input.successUrl,
          failure: input.cancelUrl,
          pending: input.successUrl,
        },
        auto_return: 'approved',
      }),
    });
    const data = (await res.json()) as { id?: string; init_point?: string; message?: string };
    if (!res.ok || !data.id || !data.init_point) {
      return {
        ok: false,
        code: 'PROVIDER_ERROR',
        message: data.message || `Mercado Pago retornou HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      providerCheckoutId: String(data.id),
      checkoutUrl: data.init_point,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: err instanceof Error ? err.message : 'Erro ao comunicar com o Mercado Pago.',
    };
  }
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
}): boolean {
  const secret = getEnvValue('MERCADOPAGO_WEBHOOK_SECRET');
  if (!secret || !params.xSignature || !params.dataId) return false;

  const kv = Object.fromEntries(
    params.xSignature
      .split(',')
      .map((part) => part.trim().split('='))
      .filter((pair): pair is [string, string] => pair.length === 2)
  );
  const ts = kv.ts;
  const v1 = kv.v1;
  if (!ts || !v1) return false;

  const manifestParts = [`id:${params.dataId.toLowerCase()}`];
  if (params.xRequestId) manifestParts.push(`request-id:${params.xRequestId}`);
  manifestParts.push(`ts:${ts}`);
  const manifest = `${manifestParts.join(';')};`;

  const expected = hmacSha256Hex(secret, manifest);
  return safeEqualString(v1, expected);
}

export interface MercadoPagoPaymentDetails {
  id: string;
  status: string;
  externalReference: string | null;
  amountCents: number | null;
  currency: string | null;
}

export async function fetchMercadoPagoPayment(
  paymentId: string
): Promise<{ ok: true; payment: MercadoPagoPaymentDetails } | { ok: false; message: string }> {
  const accessToken = getEnvValue('MERCADOPAGO_ACCESS_TOKEN');
  if (!accessToken) {
    return { ok: false, message: 'MERCADOPAGO_ACCESS_TOKEN não configurado.' };
  }
  try {
    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      return { ok: false, message: `Mercado Pago retornou HTTP ${res.status} ao consultar pagamento ${paymentId}.` };
    }
    const data = (await res.json()) as {
      id?: string | number;
      status?: string;
      external_reference?: string | null;
      transaction_amount?: number;
      currency_id?: string | null;
    };
    if (data.id === undefined || !data.status) {
      return { ok: false, message: 'Resposta incompleta do Mercado Pago.' };
    }
    return {
      ok: true,
      payment: {
        id: String(data.id),
        status: String(data.status).toLowerCase(),
        externalReference: data.external_reference ?? null,
        amountCents:
          typeof data.transaction_amount === 'number' && Number.isFinite(data.transaction_amount)
            ? Math.round(data.transaction_amount * 100)
            : null,
        currency: data.currency_id ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao consultar pagamento no Mercado Pago.',
    };
  }
}
