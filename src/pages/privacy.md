---
title: 'Política de Privacidade'
layout: '~/layouts/MarkdownLayout.astro'
---

_Última atualização_: 30 de dezembro de 2026

> **Nota de governança.** Este documento é um modelo base alinhado à Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018) para a operação da plataforma **LançaPage**. Preencha os dados societários do controlador e submeta à revisão jurídica antes de abrir vendas públicas.

A **LançaPage** valoriza a privacidade de visitantes, leads e clientes. Este documento descreve como os dados são tratados pela aplicação em modo produção.

## 1. Dados coletados e persistência

Os dados abaixo são persistidos no banco de dados relacional configurado no ambiente (`DATABASE_URL` — PostgreSQL em produção ou SQLite local em testes/homologação):

- **Conta e acesso**: nome, e-mail, hash de senha (`scrypt`), papel no workspace (RBAC) e sessões revogáveis identificadas por hash SHA-256;
- **Landing pages e leads**: conteúdo versionado das páginas publicadas, domínios customizados e leads enviados voluntariamente nos formulários públicos (`/p/[slug]`);
- **Contato comercial**: mensagens enviadas pelo formulário `/contact`;
- **Pedidos e faturamento**: identificador do pedido, plano/template escolhido, status de pagamento e eventos de webhook (sem armazenar número completo de cartão ou CVV — dados sensíveis permanecem exclusivamente nos gateways PCI-DSS: Stripe, Mercado Pago ou Asaas);
- **Auditoria e segurança**: registros técnicos de ações sensíveis (`audit_logs`) para prevenção a fraude e rastreabilidade multi-tenant.

## 2. Cookies e armazenamento local

- `lp_session`: cookie **HTTP-only** e `SameSite=Lax` (com flag `Secure` em HTTPS/produção) usado exclusivamente para autenticação;
- `lp_csrf`: cookie técnico de proteção contra CSRF (_double-submit token_);
- `localStorage.theme`: usado apenas para lembrar a preferência de tema claro/escuro.

Nenhum dado de conta, pedido, lead ou pagamento é salvo em `localStorage`.

## 3. Direitos do titular (LGPD)

Em conformidade com a LGPD, o titular pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade ou eliminação de seus dados pessoais, bem como revogar consentimentos previamente concedidos.

## 4. Segurança técnica

A aplicação aplica headers de segurança (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), isolamento multi-tenant por `workspace_id`, rate limiting, sanitização XSS estrita na renderização de páginas publicadas e verificação criptográfica de assinatura nos webhooks de pagamento.

## 5. Contato e encarregado (DPO)

Solicitações podem ser enviadas pelo formulário de [Contato](/contact) (registrado diretamente no banco de dados da plataforma) ou pelo e-mail configurado no ambiente de produção (`contato@lancapage.com.br`).
