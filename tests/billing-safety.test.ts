import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRealCheckoutOrder } from '../src/lib/server/billing';

const checkoutInput = {
  workspaceId: 'ws_test',
  userId: 'user_test',
  userEmail: 'billing-test@example.invalid',
  userName: 'Billing Test',
  mode: 'subscription' as const,
  planId: 'starter' as const,
  billingCycle: 'monthly' as const,
  provider: 'stripe' as const,
  paymentMethod: 'card' as const,
  projectName: 'Projeto de teste',
};

describe('bloqueio preventivo de billing', () => {
  it('mantém NOT_CONFIGURED quando não há credenciais do provedor', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;

    const result = await createRealCheckoutOrder(checkoutInput);

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.httpStatus, 503);
      assert.equal(result.code, 'NOT_CONFIGURED');
      assert.ok(result.missingEnvKeys?.includes('STRIPE_SECRET_KEY'));
    }
  });

  it('bloqueia incondicionalmente a criação quando há credenciais, antes de DB/API', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake_only';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_fake_only';

    const result = await createRealCheckoutOrder(checkoutInput);

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.httpStatus, 503);
      assert.equal(result.code, 'BILLING_NOT_READY');
      assert.match(result.message, /nenhuma cobrança foi criada/i);
    }

    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });
});
