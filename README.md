# LançaPage — SaaS de Venda de Landing Pages (Astro v7 + Tailwind CSS v4)

Transformação do template **AstroWind** (MIT) em uma plataforma SaaS em português brasileiro para venda, briefing e gestão de landing pages de alta conversão.

> **Importante:** Este repositório implementa apenas **demonstração local**. Não há pagamentos, autenticação, backend ou publicação real; configurar credenciais em `.env` não ativa essas funcionalidades. Elas precisam ser implementadas e testadas antes do lançamento.

## O que foi construído

- **Identidade de marca completa em pt-BR**: logo SVG geométrica, favicon, barra de aviso, navegação e rodapé adaptados, paleta **Indigo + Emerald** com suporte a modo claro e escuro (`src/components/CustomStyles.astro`).
- **Página inicial SaaS (`/`)**: hero com mockup interativo HTML/CSS (`HeroMockup.astro`), prova social, recursos, vitrine filtrável de templates (`TemplateShowcase.astro`), passo a passo, planos com alternância mensal/anual (`Pricing.astro`), depoimentos ilustrativos, FAQs, CTA e metadados JSON-LD (`WebSite`, `Organization`, `SoftwareApplication`).
- **Catálogo de templates (`/templates`)**: 6 modelos com busca, filtro por categoria e links diretos para prévias ao vivo nas rotas `/landing/*` preservadas do AstroWind.
- **Planos e comparativo (`/pricing`)**: planos em Reais (BRL) — **Starter** (R$ 97/mês ou R$ 970/ano), **Pro** (R$ 197/mês ou R$ 1.970/ano) e **Agência** (R$ 497/mês ou R$ 4.970/ano) — com matriz comparativa completa e sincronização do parâmetro `?billing=` nos links de contratação.
- **Checkout e briefing (`/checkout`)**: fluxo interativo para assinatura ou template avulso, escolha entre Pix, Cartão ou Boleto (simulado), cálculo dinâmico em R$, persistência em `localStorage` (`lancapage_orders_v1` e `lancapage_pages_v1`) e confirmação com código `LP-2026-XXXX`.
- **Painel do cliente (`/dashboard`)**: KPIs, abas de _Minhas páginas_, _Pedidos & briefings_ e _Integrações `.env`_, ações de prévia, publicar/pausar, exportar JSON, remover e restaurar dados de demonstração.
- **Contato e páginas legais (`/contact`, `/terms`, `/privacy`)**: formulário de contato com confirmação local, Termos de Uso e Política de Privacidade alinhada à LGPD (modelos base para revisão jurídica).

## Estrutura principal

```text
src/
├── assets/favicons/favicon.svg      # Ícone geométrico LançaPage
├── components/
│   ├── CustomStyles.astro           # Paleta Indigo + Emerald (light/dark)
│   ├── Logo.astro                   # Wordmark LançaPage
│   ├── saas/
│   │   ├── HeroMockup.astro         # Mockup do painel e fluxo de checkout no Hero
│   │   └── TemplateShowcase.astro   # Vitrine filtrável e pesquisável (<lp-template-gallery>)
│   └── widgets/
│       ├── Announcement.astro       # Faixa de anúncio em pt-BR
│       └── Pricing.astro            # Cards de preço + sincronização ?billing=
├── data/saas.ts                     # Fonte única de planos, templates, FAQs e integrações
├── navigation.ts                    # Menu superior e rodapé em pt-BR
└── pages/
    ├── index.astro                  # Homepage SaaS
    ├── templates.astro              # Catálogo completo
    ├── pricing.astro                # Planos + comparativo
    ├── checkout.astro               # Checkout + briefing demo (<lp-checkout>)
    ├── dashboard.astro              # Painel demo (<lp-dashboard>)
    ├── contact.astro                # Contato demo (<lp-contact-form>)
    ├── terms.md                     # Termos de Uso (modelo pt-BR)
    ├── privacy.md                   # Política de Privacidade / LGPD (modelo pt-BR)
    └── landing/*                    # Prévias ao vivo preservadas do AstroWind
```

## Como rodar localmente

Requer **Node.js >= 22.22.3**.

```bash
npm install
cp .env.example .env
npm run dev
```

Comandos úteis:

| Comando           | Ação                                               |
| :---------------- | :------------------------------------------------- |
| `npm run dev`     | Servidor local em `http://localhost:4321`          |
| `npm run build`   | Gera o build estático otimizado em `./dist/`       |
| `npm run preview` | Serve o build gerado localmente para inspeção      |
| `npm run check`   | Executa `astro check`, ESLint e `prettier --check` |
| `npm run fix`     | Corrige lints automáticos e formata com Prettier   |

## Integrações previstas (`.env.example`)

As credenciais chegam vazias por padrão para evitar qualquer chave fictícia no código. As variáveis listadas são apenas referências para integrações futuras:

- **Modo de checkout**: `PUBLIC_CHECKOUT_MODE=demo` é uma indicação documental; o checkout atual sempre funciona como demonstração. Um modo real requer implementação no servidor.
- **Pagamentos**: Stripe (`PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), Mercado Pago (`MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`) ou Asaas (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`).
- **Banco e autenticação**: Supabase (`PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Métricas**: GA4 (`PUBLIC_GA4_MEASUREMENT_ID`) e Meta Pixel (`PUBLIC_META_PIXEL_ID`).

## Licença

Baseado em [AstroWind](https://github.com/arthelokyo/astrowind), licenciado sob **MIT**. Consulte [LICENSE.md](./LICENSE.md).
