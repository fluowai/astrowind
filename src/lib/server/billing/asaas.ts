import { safeEqualString } from '../crypto';
import { getEnvValue } from '../env';

export interface AsaasCheckoutInput {
  orderId: string;
  orderCode: string;
  customerName: string;
  customerEmail: string;
  title: string;
  amountCents: number;
  paymentMethod: 'pix' | 'card' | 'boleto';
}

export function getMissingAsaasEnvKeys(): string[] {
  return ['ASAAS_API_KEY', 'ASAAS_WEBHOOK_TOKEN'].filter((k) => !getEnvValue(k));
}

export function isAsaasConfigured(): boolean {
  return getMissingAsaasEnvKeys().length === 0;
}

function getAsaasBaseUrl(): string {
  const env = (getEnvValue('ASAAS_ENV') || 'production').toLowerCase();
  return env === 'sandbox' ? 'https://sandbox.asaas.com/api/v3' : 'https://api.asaas.com/v3';
}

export async function createAsaasCharge(input: AsaasCheckoutInput): Promise<
  | {
      ok: true;
      providerCheckoutId: string;
      checkoutUrl?: string;
      pixQrCode?: string;
      pixCopyPaste?: string;
    }
  | { ok: false; code: 'NOT_CONFIGURED' | 'PROVIDER_ERROR'; message: string; missingEnvKeys?: string[] }
> {
  const apiKey = getEnvValue('ASAAS_API_KEY');
  const missing = getMissingAsaasEnvKeys();
  if (!apiKey || missing.length > 0) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'Asaas não configurado neste ambiente. Defina ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN.',
      missingEnvKeys: missing,
    };
  }

  const baseUrl = getAsaasBaseUrl();
  const billingType =
    input.paymentMethod === 'pix' ? 'PIX' : input.paymentMethod === 'boleto' ? 'BOLETO' : 'CREDIT_CARD';

  try {
    // 1. Buscar ou criar cliente
    const findRes = await fetch(`${baseUrl}/customers?email=${encodeURIComponent(input.customerEmail)}`, {
      headers: { access_token: apiKey },
    });
    const findData = (await findRes.json()) as { data?: Array<{ id: string }> };
    let customerId = findData.data?.[0]?.id;

    if (!customerId) {
      const custRes = await fetch(`${baseUrl}/customers`, {
        method: 'POST',
        headers: { access_token: apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: input.customerName,
          email: input.customerEmail,
        }),
      });
      const custData = (await custRes.json()) as { id?: string; errors?: Array<{ description?: string }> };
      if (!custRes.ok || !custData.id) {
        return {
          ok: false,
          code: 'PROVIDER_ERROR',
          message: custData.errors?.[0]?.description || `Asaas retornou HTTP ${custRes.status} ao criar cliente.`,
        };
      }
      customerId = custData.id;
    }

    // 2. Criar cobrança
    const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const payRes = await fetch(`${baseUrl}/payments`, {
      method: 'POST',
      headers: { access_token: apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer: customerId,
        billingType,
        value: Number((input.amountCents / 100).toFixed(2)),
        dueDate,
        description: `${input.title} (${input.orderCode})`,
        externalReference: input.orderId,
      }),
    });
    const payData = (await payRes.json()) as {
      id?: string;
      invoiceUrl?: string;
      errors?: Array<{ description?: string }>;
    };

    if (!payRes.ok || !payData.id) {
      return {
        ok: false,
        code: 'PROVIDER_ERROR',
        message: payData.errors?.[0]?.description || `Asaas retornou HTTP ${payRes.status} ao criar cobrança.`,
      };
    }

    let pixQrCode: string | undefined;
    let pixCopyPaste: string | undefined;
    if (billingType === 'PIX') {
      const qrRes = await fetch(`${baseUrl}/payments/${encodeURIComponent(payData.id)}/pixQrCode`, {
        headers: { access_token: apiKey },
      });
      if (qrRes.ok) {
        const qrData = (await qrRes.json()) as { encodedImage?: string; payload?: string };
        pixQrCode = qrData.encodedImage;
        pixCopyPaste = qrData.payload;
      }
    }

    return {
      ok: true,
      providerCheckoutId: payData.id,
      checkoutUrl: payData.invoiceUrl,
      pixQrCode,
      pixCopyPaste,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: err instanceof Error ? err.message : 'Erro ao comunicar com o Asaas.',
    };
  }
}

export function verifyAsaasWebhookToken(receivedToken: string | null): boolean {
  const configured = getEnvValue('ASAAS_WEBHOOK_TOKEN');
  if (!configured || !receivedToken) return false;
  return safeEqualString(receivedToken.trim(), configured);
}
