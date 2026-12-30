# LançaPage — SaaS de Landing Pages (Astro v7 SSR + Tailwind CSS v4)

Plataforma SaaS multi-tenant em português brasileiro para criação, versionamento, publicação, captura de leads e comercialização de landing pages de alta conversão, construída sobre **Astro v7 (Node standalone SSR)** e **Tailwind CSS v4**.

O repositório contém fluxos de servidor para autenticação, persistência, billing e publicação. Isso não significa prontidão para produção: integrações externas, segurança operacional, conformidade e operação precisam ser configuradas e validadas no ambiente de destino. Não há simulações de pagamento aprovadas nem persistência de negócio em `localStorage` nos fluxos de servidor.

## Arquitetura implementada (não equivale a certificação de produção)

- **Persistência relacional dual (`src/lib/server/db/`)**:
  - Adaptador PostgreSQL via `DATABASE_URL` (`postgresql://...`); a compatibilidade com servidores e plataformas externas ainda precisa ser testada.
  - Local / Testes sem dependências externas: SQLite real via `node:sqlite` (`sqlite:./data/lancapage.sqlite`, WAL + foreign keys ON).
  - Migrations SQL versionadas com verificação de checksum SHA-256 (`schema_migrations`) que interrompe a inicialização em caso de divergência e criam 14 tabelas: `workspaces`, `users`, `workspace_members`, `sessions`, `password_reset_tokens`, `subscriptions`, `orders`, `webhook_events`, `landing_pages`, `landing_page_versions`, `custom_domains`, `leads`, `contact_messages`, `audit_logs`.
- **Autenticação, RBAC e Multi-tenancy (`src/lib/server/auth.ts`, `src/middleware.ts`)**:
  - Senhas com `scrypt` e salt aleatório por usuário.
  - Sessões revogáveis armazenadas como hash SHA-256 no banco (`lp_session` HTTP-only, `SameSite=Lax`, `Secure` em HTTPS/produção).
  - Proteção CSRF _double-submit_ (`lp_csrf` + header `X-CSRF-Token`) e validação de `Origin` em mutações autenticadas.
  - Recuperação de senha com token assinado HMAC-SHA256 e expiração.
  - Papéis por workspace (`owner`, `admin`, `member`) e isolamento estrito por `workspace_id`.
  - Rate limiting por rota/IP e headers de segurança (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
- **Billing Plugável e Webhooks (`src/lib/server/billing/`)**:
  - Adaptadores em desenvolvimento para **Stripe**, **Mercado Pago** e **Asaas**. A integração não está homologada; não conecte credenciais ou webhooks de produção até validar cobranças, renovação, cancelamentos, reembolsos e reconciliação em sandbox.
  - A criação de cobranças e os endpoints de webhooks estão bloqueados preventivamente com HTTP **`503 BILLING_NOT_READY`**, inclusive se houver credenciais. O checkout informa **`503 NOT_CONFIGURED`** quando faltam as chaves. Reprocessamento, concorrência, verificação de eventos e ciclo de assinaturas precisam ser concluídos antes de remover o bloqueio.
- **Motor de Publicação de Landing Pages (`src/lib/server/pages.ts`, `src/pages/p/[slug].astro`)**:
  - Versionamento completo, publicação/despublicação e rollback no painel `/dashboard`.
  - Limites (`entitlements`) aplicados no servidor por plano (`free`, `starter`, `pro`, `agencia`).
  - Sanitização XSS estrita na renderização SSR, SEO/Open Graph, incremento real de visualizações e captura real de leads com honeypot anti-spam.
  - Resolução de subdomínios e domínios customizados no middleware com verificação DNS real (`TXT` + `CNAME` via `node:dns/promises`).
- **Operação e Observabilidade**:
  - `/api/health` é liveness (não consulta o banco); `/api/ready` consulta banco e migrations. O healthcheck do Docker/Compose usa `/api/health`, portanto não comprova prontidão do banco.
  - `Dockerfile` multi-stage Node 24 standalone e `docker-compose.yml` (`app` + `postgres:16-alpine`).
  - Suíte automatizada via `npm test` (`tests/run.mjs`, que transpila os testes e chama `node --test`).

## Rotas Principais

| Rota                                                                  | Tipo            | Descrição                                                                    |
| :-------------------------------------------------------------------- | :-------------- | :--------------------------------------------------------------------------- |
| `/`                                                                   | SSR             | Homepage SaaS LançaPage                                                      |
| `/templates`                                                          | SSR             | Catálogo filtrável de 6 templates                                            |
| `/pricing`                                                            | SSR             | Planos em BRL (Starter, Pro, Agência) e comparativo                          |
| `/register`, `/login`, `/forgot-password`, `/reset-password`          | SSR             | Fluxo real de autenticação                                                   |
| `/dashboard`                                                          | SSR (protegido) | Páginas & versões, Domínios, Leads, Pedidos, Equipe, Auditoria e Integrações |
| `/checkout`                                                           | SSR             | Checkout plugável conectado a `/api/billing/checkout`                        |
| `/p/[slug]`                                                           | SSR dinâmico    | Renderizador público de landing pages publicadas + captura de leads          |
| `/contact`, `/terms`, `/privacy`                                      | SSR             | Contato persistido no banco e páginas legais LGPD                            |
| `/api/health`, `/api/ready`                                           | API             | Health checks de produção                                                    |
| `/api/auth/*`                                                         | API             | `register`, `login`, `logout`, `me`, `forgot-password`, `reset-password`     |
| `/api/pages/*`                                                        | API             | CRUD, `versions`, `publish`, `unpublish`, `rollback`                         |
| `/api/domains/*`                                                      | API             | Cadastro, remoção e `verify` (DNS TXT + CNAME)                               |
| `/api/leads`, `/api/public/pages/[slug]/leads`, `/api/public/contact` | API             | Captura real de leads e contato                                              |
| `/api/billing/checkout`, `/api/billing/orders`                        | API             | Checkout bloqueado preventivamente e listagem de pedidos                     |
| `/api/webhooks/{stripe,mercadopago,asaas}`                            | API             | Webhooks bloqueados preventivamente                                          |

## Como Rodar Localmente

Requer **Node.js >= 22.22.3** (recomendado Node 24).

```bash
npm install
cp .env.example .env
# Opcional: defina SESSION_SECRET com: openssl rand -hex 32
npm run build
npm run start:prod
```

Comandos disponíveis:

| Comando                    | Ação                                                                        |
| :------------------------- | :-------------------------------------------------------------------------- |
| `npm run dev`              | Servidor de desenvolvimento em `http://localhost:4321`                      |
| `npm run build`            | Build SSR standalone em `./dist/server/entry.mjs`                           |
| `npm run build:cf-preview` | Gera `./dist-cloudflare/` seguro (sem `dist/server/`) para preview estático |
| `npm run start:prod`       | Inicia o servidor de produção standalone                                    |
| `npm run db:migrate`       | Executa as migrations SQL no `DATABASE_URL` configurado                     |
| `npm test`                 | Executa a suíte de testes automatizados (`tests/*.test.ts`)                 |
| `npm run check`            | Executa `astro check`, ESLint e `prettier --check`                          |
| `npm run fix`              | Aplica correções ESLint e formata com Prettier                              |

### Preview Cloudflare (`wrangler.jsonc`)

Como a aplicação principal usa Astro SSR (`@astrojs/node` standalone) com `node:sqlite`, `pg`, `node:fs` e `node:dns/promises`, ela não pode ser servida diretamente pelo Worker estático do Cloudflare nem expor `./dist` inteiro (o que tornaria `./dist/server/` público). Por isso, `wrangler.jsonc` aponta exclusivamente para `./dist-cloudflare/`, gerado automaticamente ao final de `npm run build` via `scripts/build-cloudflare-preview.mjs` com página de status, `404.html`, `_headers` de segurança e apenas ativos estáticos prerenderizados seguros — sem `dist/server/`. As rotas dinâmicas (`/login`, `/dashboard`, `/checkout`, `/p/[slug]`, `/api/*`) exigem runtime Node.js SSR com PostgreSQL/SQLite.

### Docker Compose (App + PostgreSQL)

```bash
cp .env.example .env
# Defina POSTGRES_PASSWORD, SESSION_SECRET e APP_URL no .env.
# Para a URI montada pelo Compose, use senha PostgreSQL segura para URI
# (ou URL-encode-a); o Compose não codifica credenciais automaticamente.
docker compose up -d --build
```

O Compose não publica a porta do PostgreSQL, usa volume nomeado e aguarda o healthcheck do banco antes de iniciar a aplicação. A aplicação aplica migrations ao abrir a conexão, não por um job separado. O exemplo de Compose é uma base local, não uma configuração completa de produção (TLS/proxy, backups e restore, gestão de segredos, monitoramento, limites de recursos e estratégia de atualização continuam necessários). SQLite é adequado aos testes locais deste projeto; não foi validado para múltiplas réplicas/alta disponibilidade.

## Validação e limites desta auditoria

Na auditoria local foram executados `npm test`, `npm run build` e `npm run check`; esses comandos passaram, com seis avisos de depreciação da API de e-mail do Zod em `astro check`. A suíte cobre SQLite e fluxos selecionados por fixtures, não prova compatibilidade PostgreSQL nem chamadas reais a gateways/e-mail/DNS. Docker e cliente PostgreSQL não estavam instalados neste ambiente, portanto a imagem e `docker compose up` não foram executados. Não houve deploy nem transações pagas.

## Variáveis de Ambiente Necessárias para Produção

Consulte `.env.example` para a lista completa. Principais chaves:

- **Core e Segurança**: `APP_URL`, `BASE_DOMAIN`, `CUSTOM_DOMAIN_CNAME_TARGET`, `SESSION_SECRET`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`.
- **Banco de Dados**: `DATABASE_URL` (`postgresql://...`), `DATABASE_SSL`.
- **Pagamentos** (configure ao menos um):
  - Stripe: `PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
  - Mercado Pago: `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`
  - Asaas: `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_ENV`
- **E-mail transacional** (reset de senha e notificações): `RESEND_API_KEY`, `EMAIL_FROM`.
- **Analytics opcionais**: `PUBLIC_GA4_MEASUREMENT_ID`, `PUBLIC_META_PIXEL_ID`.

## Endereços de webhooks para testes futuros

Não conecte esses endpoints a contas de produção enquanto o fluxo de cobrança e assinatura não estiver homologado.

- Stripe: `POST https://SEU-DOMINIO/api/webhooks/stripe`
- Mercado Pago: `POST https://SEU-DOMINIO/api/webhooks/mercadopago`
- Asaas: `POST https://SEU-DOMINIO/api/webhooks/asaas`

## Licença

Baseado em [AstroWind](https://github.com/arthelokyo/astrowind), licenciado sob **MIT**. Consulte [LICENSE.md](./LICENSE.md).
