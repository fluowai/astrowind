import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

const TEST_DB_PATH = join(tmpdir(), `lancapage-unit-${Date.now()}-${process.pid}.sqlite`);
process.env.DATABASE_URL = `sqlite:${TEST_DB_PATH}`;
process.env.SESSION_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_stripe_secret_123';
process.env.MERCADOPAGO_WEBHOOK_SECRET = 'mp_test_webhook_secret_123';
process.env.ASAAS_WEBHOOK_TOKEN = 'asaas_test_token_123';
// Garante que nenhuma chave de API de gateway está configurada para testar 503 NOT_CONFIGURED
delete process.env.STRIPE_SECRET_KEY;
delete process.env.PUBLIC_STRIPE_PUBLISHABLE_KEY;
delete process.env.MERCADOPAGO_ACCESS_TOKEN;
delete process.env.ASAAS_API_KEY;

import {
  authenticateUser,
  getSessionFromToken,
  hasMinRole,
  issuePasswordResetToken,
  registerUserWithWorkspace,
  resetPasswordWithToken,
  revokeSessionById,
} from '../src/lib/server/auth';
import { createRealCheckoutOrder, processVerifiedWebhookEvent } from '../src/lib/server/billing';
import { verifyAsaasWebhookToken } from '../src/lib/server/billing/asaas';
import { verifyMercadoPagoWebhookSignature } from '../src/lib/server/billing/mercadopago';
import { verifyStripeWebhookSignature } from '../src/lib/server/billing/stripe';
import { generateId, hmacSha256Hex, hashPassword, verifyPassword } from '../src/lib/server/crypto';
import { getAppliedMigrations, getDb, resetDbConnectionForTests } from '../src/lib/server/db';
import { createCustomDomain } from '../src/lib/server/domains';
import { getWorkspaceEntitlements } from '../src/lib/server/entitlements';
import { isSameOriginRequest, verifyCsrfHeader } from '../src/lib/server/http';
import {
  createLandingPage,
  createLandingPageVersion,
  getPublishedPageBySlug,
  listWorkspacePages,
  publishLandingPage,
  recordPageLead,
  rollbackLandingPage,
  unpublishLandingPage,
} from '../src/lib/server/pages';
import { checkRateLimit, resetRateLimitStore } from '../src/lib/server/rate-limit';
import {
  escapeHtml,
  normalizeHostname,
  sanitizeHexColor,
  sanitizeLandingPageContent,
  sanitizeSafeUrl,
  slugify,
} from '../src/lib/server/sanitize';

before(async () => {
  await resetDbConnectionForTests();
  await getDb();
});

after(async () => {
  await resetDbConnectionForTests();
  for (const suffix of ['', '-shm', '-wal']) {
    const file = `${TEST_DB_PATH}${suffix}`;
    if (existsSync(file)) rmSync(file, { force: true });
  }
});

describe('1. Persistência e Migrations', () => {
  it('aplica migrations de forma idempotente e cria todas as tabelas principais', async () => {
    const first = await getAppliedMigrations();
    assert.ok(first.length >= 1);
    assert.equal(first[0].version, '001');

    // Reexecutar conexão deve manter migrations sem duplicar
    await resetDbConnectionForTests();
    const db = await getDb();
    const second = await getAppliedMigrations();
    assert.equal(second.length, first.length);

    const tables = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC"
    );
    const names = new Set(tables.rows.map((r) => r.name));
    for (const required of [
      'workspaces',
      'users',
      'workspace_members',
      'sessions',
      'password_reset_tokens',
      'subscriptions',
      'orders',
      'webhook_events',
      'landing_pages',
      'landing_page_versions',
      'custom_domains',
      'leads',
      'contact_messages',
      'audit_logs',
      'schema_migrations',
    ]) {
      assert.ok(names.has(required), `Tabela obrigatória ausente: ${required}`);
    }
  });
});

describe('2. Segurança, Criptografia, Auth, RBAC e Multi-tenancy', () => {
  it('gera e valida senha com scrypt', async () => {
    const hash = await hashPassword('SenhaForte@2026!');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(await verifyPassword('SenhaForte@2026!', hash), true);
    assert.equal(await verifyPassword('SenhaErrada', hash), false);
  });

  it('registra usuários em workspaces isolados, cria/revoga sessão e faz reset assinado', async () => {
    const regA = await registerUserWithWorkspace({
      name: 'Alice Dona',
      email: 'alice@tenant-a.test',
      password: 'PasswordA!2026',
      workspaceName: 'Agência Alpha',
    });
    assert.equal(regA.ok, true);
    if (!regA.ok) return;

    const regB = await registerUserWithWorkspace({
      name: 'Bob Dono',
      email: 'bob@tenant-b.test',
      password: 'PasswordB!2026',
      workspaceName: 'Agência Beta',
    });
    assert.equal(regB.ok, true);
    if (!regB.ok) return;

    // E-mail duplicado deve ser rejeitado
    const dup = await registerUserWithWorkspace({
      name: 'Alice Dup',
      email: 'alice@tenant-a.test',
      password: 'PasswordA!2026',
      workspaceName: 'Outro',
    });
    assert.equal(dup.ok, false);

    // Login real
    const login = await authenticateUser({
      email: 'alice@tenant-a.test',
      password: 'PasswordA!2026',
    });
    assert.equal(login.ok, true);
    if (!login.ok) return;

    const session = await getSessionFromToken(login.sessionToken);
    assert.ok(session);
    assert.equal(session.user.email, 'alice@tenant-a.test');
    assert.equal(session.role, 'owner');

    // Revogação imediata
    await revokeSessionById(session.sessionId);
    const afterRevoke = await getSessionFromToken(login.sessionToken);
    assert.equal(afterRevoke, null);

    // RBAC
    assert.equal(hasMinRole('owner', 'admin'), true);
    assert.equal(hasMinRole('admin', 'member'), true);
    assert.equal(hasMinRole('member', 'admin'), false);
    assert.equal(hasMinRole('admin', 'owner'), false);

    // Reset de senha assinado HMAC
    const issued = await issuePasswordResetToken('alice@tenant-a.test');
    assert.ok(issued);
    assert.ok(issued.token);
    const resetRes = await resetPasswordWithToken(issued.token, 'NovaSenhaForte@2026');
    assert.equal(resetRes.ok, true);

    const oldPass = await authenticateUser({ email: 'alice@tenant-a.test', password: 'PasswordA!2026' });
    assert.equal(oldPass.ok, false);
    const newPass = await authenticateUser({ email: 'alice@tenant-a.test', password: 'NovaSenhaForte@2026' });
    assert.equal(newPass.ok, true);
  });

  it('valida Origin, CSRF double-submit e rate limiting', () => {
    const url = new URL('https://lancapage.com.br/api/pages');
    const okReq = new Request(url, {
      method: 'POST',
      headers: {
        Origin: 'https://lancapage.com.br',
        'X-CSRF-Token': 'abc123token',
      },
    });
    const badOriginReq = new Request(url, {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    });

    assert.equal(isSameOriginRequest(okReq, url), true);
    assert.equal(isSameOriginRequest(badOriginReq, url), false);
    assert.equal(verifyCsrfHeader(okReq, 'lp_session=x; lp_csrf=abc123token'), true);
    assert.equal(verifyCsrfHeader(okReq, 'lp_session=x; lp_csrf=outro'), false);

    resetRateLimitStore();
    assert.equal(checkRateLimit('ip:1', 2, 60_000).allowed, true);
    assert.equal(checkRateLimit('ip:1', 2, 60_000).allowed, true);
    assert.equal(checkRateLimit('ip:1', 2, 60_000).allowed, false);
  });

  it('sanitiza HTML/XSS, URLs perigosas, cores e hostnames', () => {
    assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
    assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeSafeUrl('data:text/html,<script>x</script>'), '');
    assert.equal(sanitizeSafeUrl('https://lancapage.com.br/ok'), 'https://lancapage.com.br/ok');
    assert.equal(sanitizeHexColor('red;background:url(x)', '#123456'), '#123456');
    assert.equal(sanitizeHexColor('#0f172a'), '#0f172a');
    assert.equal(slugify('Landing Page Promoção 2026!'), 'landing-page-promocao-2026');
    assert.equal(normalizeHostname('OFERTAS.Cliente.com.br.'), 'ofertas.cliente.com.br');
    assert.equal(normalizeHostname('http://bad/path'), null);
    assert.equal(normalizeHostname('localhost'), null);

    const content = sanitizeLandingPageContent({
      headline: '<img src=x onerror=alert(1)>Oferta',
      ctaUrl: 'javascript:evil()',
    });
    assert.equal(content.ctaUrl, '#captura-lead');
    assert.ok(content.headline.includes('Oferta'));
  });
});

describe('3. Entitlements, Versionamento, Publicação, Rollback, Leads e Isolamento', () => {
  it('bloqueia publicação no plano free, libera no plano pro, faz rollback e captura leads reais', async () => {
    const tenantA = await registerUserWithWorkspace({
      name: 'Owner A',
      email: 'owner-pages-a@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Páginas A',
    });
    const tenantB = await registerUserWithWorkspace({
      name: 'Owner B',
      email: 'owner-pages-b@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Páginas B',
    });
    assert.equal(tenantA.ok, true);
    assert.equal(tenantB.ok, true);
    if (!tenantA.ok || !tenantB.ok) return;

    // Cria rascunho em A
    const created = await createLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      title: 'Campanha Teste',
      slug: 'campanha-teste-prod',
      templateSlug: 'lead-generation',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // Isolamento: B não enxerga páginas de A
    const pagesB = await listWorkspacePages(tenantB.workspace.id);
    assert.equal(pagesB.length, 0);

    // Plano free não pode publicar
    const blockedPub = await publishLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
    });
    assert.equal(blockedPub.ok, false);
    if (!blockedPub.ok) assert.equal(blockedPub.httpStatus, 403);

    // Plano free não pode cadastrar domínio customizado
    const blockedDomain = await createCustomDomain({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
      hostname: 'lp.empresa-teste.com.br',
    });
    assert.equal(blockedDomain.ok, false);

    // Cria ordem + ativa assinatura Pro via webhook verificado e idempotente
    const db = await getDb();
    const orderId = generateId('ord');
    await db.execute(
      `INSERT INTO orders (
        id, order_code, workspace_id, user_id, mode, plan_id, billing_cycle, provider,
        payment_method, amount_cents, currency, status, project_name, briefing_json, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, 'subscription', 'pro', 'monthly', 'stripe', 'card', 19700, 'BRL', 'pending', 'Teste Pro', '{}', $5, $5)`,
      [orderId, 'LP-TEST-PRO1', tenantA.workspace.id, tenantA.user.id, new Date().toISOString()]
    );

    const wh1 = await processVerifiedWebhookEvent({
      provider: 'stripe',
      eventId: 'evt_test_pro_001',
      eventType: 'checkout.session.completed',
      rawPayload: JSON.stringify({ id: 'evt_test_pro_001' }),
      orderId,
      providerPaymentId: 'pi_test_001',
      outcome: 'paid',
    });
    assert.equal(wh1.duplicate, false);
    assert.equal(wh1.processed, true);

    // Reenvio idempotente do mesmo event_id deve ser ignorado
    const whDup = await processVerifiedWebhookEvent({
      provider: 'stripe',
      eventId: 'evt_test_pro_001',
      eventType: 'checkout.session.completed',
      rawPayload: JSON.stringify({ id: 'evt_test_pro_001' }),
      orderId,
      providerPaymentId: 'pi_test_001',
      outcome: 'paid',
    });
    assert.equal(whDup.duplicate, true);

    const ent = await getWorkspaceEntitlements(tenantA.workspace.id);
    assert.equal(ent.planId, 'pro');
    assert.equal(ent.allowCustomDomains, true);

    // Agora pode publicar
    const pub1 = await publishLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
    });
    assert.equal(pub1.ok, true);

    // Nova versão + publicação + rollback
    const v2 = await createLandingPageVersion({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
      content: { headline: 'Headline Versão 2' },
    });
    assert.equal(v2.ok, true);
    if (!v2.ok) return;

    await publishLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
      versionId: v2.version.id,
    });
    let live = await getPublishedPageBySlug('campanha-teste-prod');
    assert.ok(live);
    assert.equal(JSON.parse(live.version.content_json).headline, 'Headline Versão 2');

    // Rollback para v1
    const rb = await rollbackLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
      targetVersionId: created.version.id,
    });
    assert.equal(rb.ok, true);
    live = await getPublishedPageBySlug('campanha-teste-prod');
    assert.ok(live);
    assert.equal(live.version.id, created.version.id);

    // Captura real de lead
    const leadRes = await recordPageLead({
      slug: 'campanha-teste-prod',
      name: 'Maria Lead',
      email: 'maria@cliente.com.br',
      phone: '11999999999',
      ipHash: 'hash_ip_teste',
    });
    assert.equal(leadRes.ok, true);

    // Cadastro de domínio customizado liberado no plano Pro
    const domRes = await createCustomDomain({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
      hostname: 'ofertas.empresa-teste.com.br',
    });
    assert.equal(domRes.ok, true);

    // Despublicar remove do ar
    const unpub = await unpublishLandingPage({
      workspaceId: tenantA.workspace.id,
      userId: tenantA.user.id,
      pageId: created.page.id,
    });
    assert.equal(unpub.ok, true);
    assert.equal(await getPublishedPageBySlug('campanha-teste-prod'), null);
  });
});

describe('4. Billing 503 NOT_CONFIGURED e Verificação Criptográfica de Webhooks', () => {
  it('retorna 503 NOT_CONFIGURED sem simular aprovação quando faltam chaves de gateway', async () => {
    const reg = await registerUserWithWorkspace({
      name: 'Cliente Billing',
      email: 'billing-test@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Billing',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    const checkout = await createRealCheckoutOrder({
      workspaceId: reg.workspace.id,
      userId: reg.user.id,
      userEmail: 'billing-test@test.local',
      userName: 'Cliente Billing',
      mode: 'subscription',
      planId: 'starter',
      billingCycle: 'monthly',
      provider: 'stripe',
      paymentMethod: 'card',
      projectName: 'Site Teste',
      originUrl: 'https://lancapage.com.br',
    });
    assert.equal(checkout.ok, false);
    if (!checkout.ok) {
      assert.equal(checkout.httpStatus, 503);
      assert.equal(checkout.code, 'NOT_CONFIGURED');
      assert.ok(checkout.missingEnvKeys?.includes('STRIPE_SECRET_KEY'));
    }
  });

  it('valida assinatura HMAC-SHA256 da Stripe e rejeita assinatura inválida ou expirada', () => {
    const rawBody = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
    const ts = Math.floor(Date.now() / 1000);
    const sig = hmacSha256Hex('whsec_test_stripe_secret_123', `${ts}.${rawBody}`);

    assert.equal(verifyStripeWebhookSignature(rawBody, `t=${ts},v1=${sig}`), true);
    assert.equal(verifyStripeWebhookSignature(rawBody, `t=${ts},v1=deadbeef`), false);
    assert.equal(verifyStripeWebhookSignature(rawBody, `t=${ts - 999},v1=${sig}`), false);
    assert.equal(verifyStripeWebhookSignature(rawBody, null), false);
  });

  it('valida assinatura HMAC-SHA256 do Mercado Pago', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const manifest = `id:pay_123;request-id:req_abc;ts:${ts};`;
    const sig = hmacSha256Hex('mp_test_webhook_secret_123', manifest);

    assert.equal(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId: 'req_abc',
        dataId: 'PAY_123',
      }),
      true
    );
    assert.equal(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=invalido`,
        xRequestId: 'req_abc',
        dataId: 'PAY_123',
      }),
      false
    );
  });

  it('valida token timing-safe do Asaas', () => {
    assert.equal(verifyAsaasWebhookToken('asaas_test_token_123'), true);
    assert.equal(verifyAsaasWebhookToken('asaas_token_errado'), false);
    assert.equal(verifyAsaasWebhookToken(null), false);
  });

  it('impede regressão de estado, divergência de valor, cross-provider e permite cancelamento por provider_subscription_id', async () => {
    const reg = await registerUserWithWorkspace({
      name: 'Cliente Webhook Guard',
      email: 'webhook-guard@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Webhook Guard',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    const db = await getDb();
    const orderId = generateId('ord');
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO orders (
        id, order_code, workspace_id, user_id, mode, plan_id, billing_cycle, provider,
        payment_method, amount_cents, currency, status, project_name, briefing_json, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, 'subscription', 'starter', 'monthly', 'asaas', 'pix', 9700, 'BRL', 'pending', 'Teste Guard', '{}', $5, $5)`,
      [orderId, 'LP-GUARD-1', reg.workspace.id, reg.user.id, now]
    );

    // Provedor errado não encontra nem altera o pedido
    const wrongProvider = await processVerifiedWebhookEvent({
      provider: 'stripe',
      eventId: 'evt_wrong_prov_1',
      eventType: 'checkout.session.completed',
      rawPayload: '{}',
      orderId,
      outcome: 'paid',
    });
    assert.equal(wrongProvider.orderId, undefined);

    // Valor divergente não ativa assinatura
    const badAmount = await processVerifiedWebhookEvent({
      provider: 'asaas',
      eventId: 'evt_bad_amount_1',
      eventType: 'PAYMENT_RECEIVED',
      rawPayload: '{}',
      orderId,
      observedAmountCents: 100,
      observedCurrency: 'BRL',
      outcome: 'paid',
    });
    assert.equal(badAmount.action, 'ignored_amount_mismatch');
    assert.equal((await getWorkspaceEntitlements(reg.workspace.id)).planId, 'free');

    // Pagamento correto ativa assinatura e grava provider_subscription_id
    const paid = await processVerifiedWebhookEvent({
      provider: 'asaas',
      eventId: 'evt_ok_1',
      eventType: 'PAYMENT_RECEIVED',
      rawPayload: '{}',
      orderId,
      observedAmountCents: 9700,
      observedCurrency: 'BRL',
      providerSubscriptionId: 'sub_asaas_guard_1',
      outcome: 'paid',
    });
    assert.equal(paid.action, 'paid');
    assert.equal((await getWorkspaceEntitlements(reg.workspace.id)).planId, 'starter');

    // Evento failed tardio não regride pedido pago
    const lateFailed = await processVerifiedWebhookEvent({
      provider: 'asaas',
      eventId: 'evt_late_fail_1',
      eventType: 'PAYMENT_OVERDUE',
      rawPayload: '{}',
      orderId,
      outcome: 'failed',
    });
    assert.equal(lateFailed.action, 'ignored_terminal_status');
    const orderAfter = await db.queryOne<{ status: string }>('SELECT status FROM orders WHERE id = $1', [orderId]);
    assert.equal(orderAfter?.status, 'paid');

    // Reprocessamento de evento em erro funciona (não fica travado como duplicate)
    await db.execute(
      `INSERT INTO webhook_events (id, provider, event_id, event_type, signature_valid, payload_sha256, payload_json, status, created_at)
       VALUES ($1, 'asaas', 'evt_retry_1', 'SUBSCRIPTION_DELETED', 1, 'abc', '{}', 'error', $2)`,
      [generateId('wh'), now]
    );
    const canceled = await processVerifiedWebhookEvent({
      provider: 'asaas',
      eventId: 'evt_retry_1',
      eventType: 'SUBSCRIPTION_DELETED',
      rawPayload: '{}',
      providerSubscriptionId: 'sub_asaas_guard_1',
      outcome: 'subscription_canceled',
    });
    assert.equal(canceled.duplicate, false);
    assert.equal(canceled.action, 'subscription_canceled');
    assert.equal((await getWorkspaceEntitlements(reg.workspace.id)).planId, 'free');
  });

  it('invalida sessão quando membro é removido do workspace', async () => {
    const owner = await registerUserWithWorkspace({
      name: 'Owner Team',
      email: 'owner-team@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Team',
    });
    const member = await registerUserWithWorkspace({
      name: 'Member Team',
      email: 'member-team@test.local',
      password: 'Password!2026',
      workspaceName: 'Workspace Pessoal',
    });
    assert.equal(owner.ok, true);
    assert.equal(member.ok, true);
    if (!owner.ok || !member.ok) return;

    const db = await getDb();
    await db.execute(
      `INSERT INTO workspace_members (workspace_id, user_id, role, created_at) VALUES ($1, $2, 'member', $3)`,
      [owner.workspace.id, member.user.id, new Date().toISOString()]
    );
    const { createSession } = await import('../src/lib/server/auth');
    const switched = await createSession(member.user.id, owner.workspace.id);
    const active = await getSessionFromToken(switched.token);
    assert.ok(active);
    assert.equal(active.workspace.id, owner.workspace.id);
    assert.equal(active.role, 'member');

    await db.execute('DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2', [
      owner.workspace.id,
      member.user.id,
    ]);
    assert.equal(await getSessionFromToken(switched.token), null);
  });
});
