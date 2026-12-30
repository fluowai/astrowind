import { PLANS, TEMPLATES, type BillingCycle } from '../../../data/saas';
import { writeAuditLog } from '../audit';
import { generateId, sha256Hex } from '../crypto';
import { getDb } from '../db';
import { getEnvValue } from '../env';
import { getMissingAsaasEnvKeys, isAsaasConfigured } from './asaas';
import { getMissingMercadoPagoEnvKeys, isMercadoPagoConfigured } from './mercadopago';
import { getMissingStripeEnvKeys, isStripeConfigured } from './stripe';

export type PaymentProviderId = 'stripe' | 'mercadopago' | 'asaas';
export type PaymentMethodId = 'pix' | 'card' | 'boleto';

export interface CreateCheckoutInput {
  workspaceId: string;
  userId: string;
  userEmail: string;
  userName: string;
  mode: 'subscription' | 'template';
  planId?: 'starter' | 'pro' | 'agencia';
  billingCycle?: BillingCycle;
  templateSlug?: string;
  paymentMethod: PaymentMethodId;
  provider?: PaymentProviderId;
  projectName: string;
  desiredDomain?: string;
  whatsapp?: string;
  notes?: string;
  originUrl?: string;
}

export function selectProvider(requested?: PaymentProviderId, method?: PaymentMethodId): PaymentProviderId {
  if (requested === 'stripe' || requested === 'mercadopago' || requested === 'asaas') return requested;
  const envDefault = getEnvValue('DEFAULT_PAYMENT_PROVIDER').toLowerCase();
  if (envDefault === 'stripe' || envDefault === 'mercadopago' || envDefault === 'asaas') {
    return envDefault;
  }
  if (method === 'pix' || method === 'boleto') {
    if (isMercadoPagoConfigured()) return 'mercadopago';
    if (isAsaasConfigured()) return 'asaas';
    return 'mercadopago';
  }
  if (isStripeConfigured()) return 'stripe';
  if (isMercadoPagoConfigured()) return 'mercadopago';
  if (isAsaasConfigured()) return 'asaas';
  return 'mercadopago';
}

export function getProviderMissingKeys(provider: PaymentProviderId): string[] {
  if (provider === 'stripe') return getMissingStripeEnvKeys();
  if (provider === 'asaas') return getMissingAsaasEnvKeys();
  return getMissingMercadoPagoEnvKeys();
}

export async function createRealCheckoutOrder(input: CreateCheckoutInput): Promise<
  | {
      ok: true;
      order: {
        id: string;
        orderCode: string;
        provider: PaymentProviderId;
        amountCents: number;
        status: string;
        checkoutUrl?: string;
        pixQrCode?: string;
        pixCopyPaste?: string;
      };
    }
  | {
      ok: false;
      httpStatus: number;
      code: 'VALIDATION_ERROR' | 'NOT_CONFIGURED' | 'BILLING_NOT_READY' | 'PROVIDER_ERROR';
      message: string;
      provider?: PaymentProviderId;
      missingEnvKeys?: string[];
    }
> {
  if (input.mode === 'subscription' && !PLANS.some((p) => p.id === input.planId)) {
    return { ok: false, httpStatus: 400, code: 'VALIDATION_ERROR', message: 'Plano inválido.' };
  }
  if (input.mode === 'template' && !TEMPLATES.some((t) => t.slug === input.templateSlug)) {
    return { ok: false, httpStatus: 400, code: 'VALIDATION_ERROR', message: 'Template inválido.' };
  }

  const provider = selectProvider(input.provider, input.paymentMethod);
  const missingKeys = getProviderMissingKeys(provider);
  if (missingKeys.length > 0) {
    return {
      ok: false,
      httpStatus: 503,
      code: 'NOT_CONFIGURED',
      provider,
      missingEnvKeys: missingKeys,
      message: `Gateway de pagamento (${provider}) não está configurado neste ambiente. Nenhuma cobrança foi simulada ou criada. Defina as variáveis de ambiente: ${missingKeys.join(', ')}.`,
    };
  }

  return {
    ok: false,
    httpStatus: 503,
    code: 'BILLING_NOT_READY',
    provider,
    message:
      'O billing ainda não foi homologado. A criação de cobranças está temporariamente desabilitada; nenhuma cobrança foi criada.',
  };
}

export interface ProcessWebhookResult {
  duplicate: boolean;
  processed: boolean;
  orderId?: string;
  action?: string;
}

export async function processVerifiedWebhookEvent(input: {
  provider: PaymentProviderId;
  eventId: string;
  eventType: string;
  rawPayload: string;
  orderId?: string | null;
  providerCheckoutId?: string | null;
  providerPaymentId?: string | null;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  observedAmountCents?: number | null;
  observedCurrency?: string | null;
  outcome: 'paid' | 'failed' | 'refunded' | 'subscription_canceled' | 'ignored';
}): Promise<ProcessWebhookResult> {
  const db = await getDb();
  const now = new Date().toISOString();
  const webhookDbId = generateId('wh');
  const payloadSha = sha256Hex(input.rawPayload);

  // Inserção idempotente baseada na constraint UNIQUE(provider, event_id)
  const inserted = await db.execute(
    `INSERT INTO webhook_events (
      id, provider, event_id, event_type, signature_valid, payload_sha256, payload_json, status, created_at
    ) VALUES ($1, $2, $3, $4, 1, $5, $6, 'received', $7)
    ON CONFLICT (provider, event_id) DO NOTHING`,
    [webhookDbId, input.provider, input.eventId, input.eventType, payloadSha, input.rawPayload.slice(0, 16000), now]
  );

  let activeWebhookId = webhookDbId;
  if (inserted.rowCount === 0) {
    const existingEvent = await db.queryOne<{ id: string; status: string }>(
      'SELECT id, status FROM webhook_events WHERE provider = $1 AND event_id = $2',
      [input.provider, input.eventId]
    );
    if (!existingEvent || existingEvent.status === 'processed') {
      return { duplicate: true, processed: false, action: 'already_processed' };
    }
    // Permite reprocessar eventos cujo processamento anterior falhou antes de concluir
    activeWebhookId = existingEvent.id;
    await db.execute(`UPDATE webhook_events SET status = 'received' WHERE id = $1`, [activeWebhookId]);
  }

  try {
    let order: {
      id: string;
      workspace_id: string;
      mode: string;
      plan_id: string | null;
      billing_cycle: string | null;
      amount_cents: number;
      currency: string;
      status: string;
    } | null = null;

    if (input.orderId) {
      order = await db.queryOne(
        'SELECT id, workspace_id, mode, plan_id, billing_cycle, amount_cents, currency, status FROM orders WHERE id = $1 AND provider = $2',
        [input.orderId, input.provider]
      );
    }
    if (!order && input.providerCheckoutId) {
      order = await db.queryOne(
        'SELECT id, workspace_id, mode, plan_id, billing_cycle, amount_cents, currency, status FROM orders WHERE provider = $1 AND provider_checkout_id = $2',
        [input.provider, input.providerCheckoutId]
      );
    }

    let action: string = input.outcome;

    if (input.outcome === 'paid' && order) {
      if (order.status === 'refunded') {
        action = 'ignored_already_refunded';
      } else if (order.status === 'paid') {
        action = 'already_paid';
      } else if (
        typeof input.observedAmountCents === 'number' &&
        Number.isFinite(input.observedAmountCents) &&
        input.observedAmountCents !== Number(order.amount_cents)
      ) {
        action = 'ignored_amount_mismatch';
        await writeAuditLog({
          workspaceId: order.workspace_id,
          action: 'billing.webhook_amount_mismatch',
          resourceType: 'order',
          resourceId: order.id,
          metadata: {
            provider: input.provider,
            eventId: input.eventId,
            expectedAmountCents: order.amount_cents,
            observedAmountCents: input.observedAmountCents,
          },
        });
      } else if (
        input.observedCurrency &&
        input.observedCurrency.toUpperCase() !== String(order.currency || 'BRL').toUpperCase()
      ) {
        action = 'ignored_currency_mismatch';
        await writeAuditLog({
          workspaceId: order.workspace_id,
          action: 'billing.webhook_currency_mismatch',
          resourceType: 'order',
          resourceId: order.id,
          metadata: {
            provider: input.provider,
            eventId: input.eventId,
            expectedCurrency: order.currency,
            observedCurrency: input.observedCurrency,
          },
        });
      } else {
        await db.transaction(async (tx) => {
          await tx.execute(
            `UPDATE orders
             SET status = 'paid', provider_payment_id = COALESCE($1, provider_payment_id), paid_at = COALESCE(paid_at, $2), updated_at = $2
             WHERE id = $3`,
            [input.providerPaymentId ?? null, now, order!.id]
          );

          if (order!.mode === 'subscription' && order!.plan_id) {
            const periodDays = order!.billing_cycle === 'yearly' ? 365 : 30;
            const periodEnd = new Date(Date.now() + periodDays * 24 * 60 * 60 * 1000).toISOString();

            const existingSub = await tx.queryOne<{ id: string }>(
              'SELECT id FROM subscriptions WHERE workspace_id = $1',
              [order!.workspace_id]
            );
            if (existingSub) {
              await tx.execute(
                `UPDATE subscriptions
                 SET plan_id = $1, billing_cycle = $2, status = 'active', provider = $3,
                     provider_customer_id = COALESCE($4, provider_customer_id),
                     provider_subscription_id = COALESCE($5, provider_subscription_id),
                     current_period_start = $6, current_period_end = $7, cancel_at_period_end = 0, updated_at = $6
                 WHERE workspace_id = $8`,
                [
                  order!.plan_id,
                  order!.billing_cycle ?? 'monthly',
                  input.provider,
                  input.providerCustomerId ?? null,
                  input.providerSubscriptionId ?? null,
                  now,
                  periodEnd,
                  order!.workspace_id,
                ]
              );
            } else {
              await tx.execute(
                `INSERT INTO subscriptions (
                  id, workspace_id, plan_id, billing_cycle, status, provider,
                  provider_customer_id, provider_subscription_id, current_period_start,
                  current_period_end, cancel_at_period_end, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8, $9, 0, $8, $8)`,
                [
                  generateId('sub'),
                  order!.workspace_id,
                  order!.plan_id,
                  order!.billing_cycle ?? 'monthly',
                  input.provider,
                  input.providerCustomerId ?? null,
                  input.providerSubscriptionId ?? null,
                  now,
                  periodEnd,
                ]
              );
            }

            await tx.execute(
              `UPDATE workspaces SET plan_id = $1, billing_status = 'active', updated_at = $2 WHERE id = $3`,
              [order!.plan_id, now, order!.workspace_id]
            );
          }
        });

        await writeAuditLog({
          workspaceId: order.workspace_id,
          action: 'billing.order_paid',
          resourceType: 'order',
          resourceId: order.id,
          metadata: { provider: input.provider, eventId: input.eventId, eventType: input.eventType },
        });
      }
    } else if (input.outcome === 'failed' && order) {
      if (order.status === 'paid' || order.status === 'refunded') {
        action = 'ignored_terminal_status';
      } else {
        await db.execute(`UPDATE orders SET status = 'failed', updated_at = $1 WHERE id = $2`, [now, order.id]);
      }
    } else if (input.outcome === 'refunded' && order) {
      await db.transaction(async (tx) => {
        await tx.execute(`UPDATE orders SET status = 'refunded', updated_at = $1 WHERE id = $2`, [now, order!.id]);
        if (order!.mode === 'subscription') {
          await tx.execute(`UPDATE subscriptions SET status = 'canceled', updated_at = $1 WHERE workspace_id = $2`, [
            now,
            order!.workspace_id,
          ]);
          await tx.execute(
            `UPDATE workspaces SET plan_id = 'free', billing_status = 'canceled', updated_at = $1 WHERE id = $2`,
            [now, order!.workspace_id]
          );
        }
      });
    } else if (input.outcome === 'subscription_canceled') {
      let targetWorkspaceId: string | null = order?.workspace_id ?? null;
      if (!targetWorkspaceId && input.providerSubscriptionId) {
        const sub = await db.queryOne<{ workspace_id: string }>(
          'SELECT workspace_id FROM subscriptions WHERE provider = $1 AND provider_subscription_id = $2',
          [input.provider, input.providerSubscriptionId]
        );
        targetWorkspaceId = sub?.workspace_id ?? null;
      }
      if (targetWorkspaceId) {
        await db.transaction(async (tx) => {
          await tx.execute(`UPDATE subscriptions SET status = 'canceled', updated_at = $1 WHERE workspace_id = $2`, [
            now,
            targetWorkspaceId,
          ]);
          await tx.execute(
            `UPDATE workspaces SET plan_id = 'free', billing_status = 'canceled', updated_at = $1 WHERE id = $2`,
            [now, targetWorkspaceId]
          );
        });
      } else {
        action = 'ignored_subscription_not_found';
      }
    }

    await db.execute(`UPDATE webhook_events SET status = 'processed', processed_at = $1 WHERE id = $2`, [
      now,
      activeWebhookId,
    ]);

    return {
      duplicate: false,
      processed: true,
      orderId: order?.id,
      action,
    };
  } catch (err) {
    await db.execute(`UPDATE webhook_events SET status = 'error' WHERE id = $1`, [activeWebhookId]);
    throw err;
  }
}
