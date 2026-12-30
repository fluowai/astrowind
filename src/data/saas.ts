export type BillingCycle = 'monthly' | 'yearly';

export interface SaasPlan {
  id: 'starter' | 'pro' | 'agencia';
  title: string;
  subtitle: string;
  priceMonthly: number;
  priceYearly: number;
  note?: string;
  highlight?: boolean;
  hasRibbon?: boolean;
  ribbonTitle?: string;
  maxPages: string;
  domainLabel: string;
  features: string[];
  ctaText: string;
}

export interface LandingTemplate {
  slug: string;
  title: string;
  category: 'Vendas' | 'Leads' | 'SaaS' | 'Lançamento';
  badge?: string;
  shortDescription: string;
  previewHref: string;
  image: string;
  imageAlt: string;
  standalonePrice: number;
  includedFrom: 'Starter' | 'Pro';
  conversionLift: string;
  deliveryTime: string;
  tags: string[];
  highlights: string[];
}

export interface IntegrationInfo {
  id: string;
  name: string;
  category: string;
  envKeys: string[];
  description: string;
}

export const SAAS_META = {
  brand: 'LançaPage',
  tagline: 'SaaS de Landing Pages para o Brasil',
  supportEmail: 'contato@lancapage.com.br',
  domainSuffix: '.lancapage.com.br',
  storageKeyOrders: 'lancapage_orders_v1',
  storageKeyPages: 'lancapage_pages_v1',
};

export const PLANS: SaasPlan[] = [
  {
    id: 'starter',
    title: 'Starter',
    subtitle: 'Ideal para autônomos, clínicas e primeiro produto digital.',
    priceMonthly: 97,
    priceYearly: 970,
    note: 'Equivale a 2 meses grátis no plano anual',
    maxPages: '1 landing page ativa',
    domainLabel: 'Subdomínio incluso',
    features: [
      '1 landing page publicada em alta velocidade',
      'Subdomínio gratuito (.lancapage.com.br)',
      'Botão flutuante de WhatsApp e captura de leads',
      'SSL automático e CDN global',
      'Acesso a 3 templates essenciais',
      'SEO básico e Open Graph configurados',
    ],
    ctaText: 'Escolher Starter',
  },
  {
    id: 'pro',
    title: 'Pro',
    subtitle: 'Para infoprodutores, SaaS e negócios que rodam tráfego pago.',
    priceMonthly: 197,
    priceYearly: 1970,
    note: 'Economize R$ 394/ano no ciclo anual',
    highlight: true,
    hasRibbon: true,
    ribbonTitle: 'Popular',
    maxPages: 'Até 5 landing pages',
    domainLabel: 'Domínio próprio',
    features: [
      'Até 5 landing pages publicadas simultaneamente',
      'Domínio próprio ilimitado com DNS assistido',
      'Todos os 6 templates de alta conversão',
      'Integração pronta para Pix, cartão e boleto',
      'Pixel Meta, Google Ads e GA4 em 1 clique',
      'Testes A/B de headline e botão principal',
      'Suporte prioritário em português',
    ],
    ctaText: 'Assinar plano Pro',
  },
  {
    id: 'agencia',
    title: 'Agência',
    subtitle: 'Para agências, gestores de tráfego e estúdios web.',
    priceMonthly: 497,
    priceYearly: 4970,
    note: 'Mais margem para entregar páginas para clientes',
    maxPages: 'Páginas ilimitadas',
    domainLabel: 'White-label completo',
    features: [
      'Landing pages ilimitadas para múltiplos clientes',
      'Painel white-label com sua marca',
      'Até 10 membros da equipe',
      'Exportação do código-fonte Astro + Tailwind',
      'Relatórios executivos de conversão por campanha',
      'Onboarding dedicado e SLA comercial',
    ],
    ctaText: 'Falar / Assinar Agência',
  },
];

export const TEMPLATES: LandingTemplate[] = [
  {
    slug: 'lead-generation',
    title: 'Captação de Leads',
    category: 'Leads',
    badge: 'Mais usado',
    shortDescription:
      'Estrutura enxuta focada em trocar diagnóstico, e-book ou demonstração pelo contato qualificado do cliente.',
    previewHref: '/landing/lead-generation',
    image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Dashboard de métricas de marketing e captação de leads',
    standalonePrice: 249,
    includedFrom: 'Starter',
    conversionLift: '+34% em leads',
    deliveryTime: 'Pronto em 5 min',
    tags: ['Tráfego pago', 'Formulário curto', 'B2B & Clínicas'],
    highlights: ['Hero com proposta clara', 'Prova social acima da dobra', 'FAQ com Schema JSON-LD'],
  },
  {
    slug: 'sales',
    title: 'Página de Vendas',
    category: 'Vendas',
    badge: 'Alta conversão',
    shortDescription:
      'Carta de vendas longa (long-form) com quebra de objeções, bônus, garantia e CTA repetido estrategicamente.',
    previewHref: '/landing/sales',
    image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Equipe analisando performance de vendas em notebooks',
    standalonePrice: 349,
    includedFrom: 'Pro',
    conversionLift: '+41% em checkout',
    deliveryTime: 'Pronto em 10 min',
    tags: ['Infoproduto', 'Oferta direta', 'Pix & Cartão'],
    highlights: ['Ancoragem de valor e bônus', 'Blocos de depoimentos reais', 'Seção de garantia de 7 dias'],
  },
  {
    slug: 'subscription',
    title: 'SaaS & Assinatura',
    category: 'SaaS',
    badge: 'Recorrência',
    shortDescription:
      'Feito para vender planos mensais e anuais com comparativo visual, alternância de cobrança e onboarding em 3 passos.',
    previewHref: '/landing/subscription',
    image: 'https://images.unsplash.com/photo-1516321497487-e288fb19713f?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Ambiente moderno de trabalho com SaaS aberto no laptop',
    standalonePrice: 329,
    includedFrom: 'Pro',
    conversionLift: '+29% em upgrades',
    deliveryTime: 'Pronto em 8 min',
    tags: ['SaaS', 'Mensal/Anual', 'Comparativo'],
    highlights: ['Toggle mensal/anual nativo', 'Tabela comparativa de planos', 'Integração com CRM'],
  },
  {
    slug: 'product',
    title: 'Produto & Serviço',
    category: 'Vendas',
    shortDescription:
      'Apresente diferenciais visuais, especificações e benefícios objetivos para fechar orçamentos ou compras diretas.',
    previewHref: '/landing/product',
    image: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Time de produto planejando lançamento de serviço',
    standalonePrice: 279,
    includedFrom: 'Starter',
    conversionLift: '+26% em contatos',
    deliveryTime: 'Pronto em 6 min',
    tags: ['Serviço local', 'E-commerce', 'High ticket'],
    highlights: ['Galeria de benefícios em grade', 'Seção de dúvidas frequentes', 'CTA para WhatsApp/Checkout'],
  },
  {
    slug: 'click-through',
    title: 'Click-Through / Campanha',
    category: 'Lançamento',
    shortDescription:
      'Página ultra-rápida para aquecer tráfego frio de Meta Ads ou Google Ads antes de levar para o checkout ou oferta.',
    previewHref: '/landing/click-through',
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Arquitetura moderna simbolizando escala digital',
    standalonePrice: 199,
    includedFrom: 'Starter',
    conversionLift: '+38% no CTR',
    deliveryTime: 'Pronto em 4 min',
    tags: ['Meta Ads', 'Google Ads', 'Ultra leve'],
    highlights: ['Zero distrações de navegação', 'Carregamento abaixo de 1s', 'Foco único em clique'],
  },
  {
    slug: 'pre-launch',
    title: 'Pré-Lançamento & Espera',
    category: 'Lançamento',
    shortDescription:
      'Valide demanda antes de investir no produto completo com contagem regressiva e lista de espera VIP.',
    previewHref: '/landing/pre-launch',
    image: 'https://images.unsplash.com/photo-1453738773917-9c3eff1db985?auto=format&fit=crop&w=1200&q=80',
    imageAlt: 'Foco visual criativo representando lançamento de produto',
    standalonePrice: 229,
    includedFrom: 'Pro',
    conversionLift: '+47% na lista VIP',
    deliveryTime: 'Pronto em 5 min',
    tags: ['Lista VIP', 'Countdown', 'Validação'],
    highlights: ['Contador regressivo nativo', 'Captura rápida de e-mail', 'Compartilhamento social otimizado'],
  },
];

export const TESTIMONIALS = [
  {
    name: 'Mariana Costa',
    job: 'Head de Growth · Clínica Viva (exemplo)',
    testimonial:
      'Saímos de páginas lentas em construtores pesados para landing pages que abrem instantaneamente no 4G. Nosso custo por lead no Meta Ads caiu logo na primeira semana.',
    rating: 5,
    image: {
      src: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
      alt: 'Retrato ilustrativo de Mariana Costa',
    },
  },
  {
    name: 'Rafael Mendes',
    job: 'Fundador · Agência Pulso Digital (exemplo)',
    testimonial:
      'Antes levávamos 5 dias para subir uma página de campanha para cada cliente. Com o catálogo e o briefing padronizado da LançaPage, entregamos no mesmo dia com margem muito melhor.',
    rating: 5,
    image: {
      src: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      alt: 'Retrato ilustrativo de Rafael Mendes',
    },
  },
  {
    name: 'Camila Rocha',
    job: 'Criadora de Produto · Método Foco (exemplo)',
    testimonial:
      'O que mais gostei foi não ficar refém de plataforma fechada. A página é rápida, pronta para Pix e cartão e ainda posso exportar o código Astro quando precisar escalar.',
    rating: 5,
    image: {
      src: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=200&q=80',
      alt: 'Retrato ilustrativo de Camila Rocha',
    },
  },
];

export const SAAS_FAQS = [
  {
    title: 'O checkout e o painel já estão cobrando de verdade?',
    description:
      'Não. Nesta versão o checkout e o painel operam em <strong>modo demonstração local</strong> (salvo no seu navegador via <code>localStorage</code>), sem nenhuma cobrança real e sem chaves de produção gravadas no código. As variáveis para plugar Stripe, Mercado Pago, Asaas e Supabase já estão documentadas em <code>.env.example</code>.',
  },
  {
    title: 'Posso comprar apenas uma landing page avulsa em vez de assinar?',
    description:
      'Sim. No fluxo de checkout você pode alternar entre <strong>assinatura mensal/anual</strong> (Starter, Pro ou Agência) e <strong>compra avulsa de template</strong>, escolhendo o modelo que melhor se adapta à sua campanha.',
  },
  {
    title: 'Como funcionam as prévias ao vivo dos templates?',
    description:
      'Cada template do catálogo abre uma página real e navegável construída em Astro v7 + Tailwind CSS v4 (ex.: Captação de Leads, Página de Vendas, Assinatura/SaaS, Pré-Lançamento), permitindo testar desktop, celular e modo escuro antes de escolher.',
  },
  {
    title: 'Consigo usar meu próprio domínio e integrar Pix ou WhatsApp?',
    description:
      'A arquitetura suporta domínio próprio (planos Pro e Agência), botão direto para WhatsApp e ganchos para gateways brasileiros (Mercado Pago / Asaas) ou internacionais (Stripe) assim que as credenciais forem adicionadas no ambiente de deploy.',
  },
  {
    title: 'Qual a vantagem técnica sobre construtores tradicionais de landing page?',
    description:
      'O site gera HTML/CSS estático ultraleve com Astro v7, Tailwind CSS v4, otimização nativa de imagens e quase zero JavaScript bloqueante — o que melhora Core Web Vitals, qualidade no Google Ads e conversão no mobile.',
  },
  {
    title: 'Fico preso à plataforma ou tenho acesso ao código?',
    description:
      'Sem lock-in. A base é open source sob licença MIT (AstroWind). No plano Agência — e neste próprio repositório — você pode versionar, personalizar e publicar em Vercel, Netlify, Cloudflare Pages ou servidor próprio.',
  },
];

export const INTEGRATIONS_SPEC: IntegrationInfo[] = [
  {
    id: 'stripe',
    name: 'Stripe Billing',
    category: 'Pagamentos Globais',
    envKeys: ['PUBLIC_STRIPE_PUBLISHABLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    description: 'Assinaturas recorrentes, portal do cliente e webhooks de pagamento.',
  },
  {
    id: 'mercadopago',
    name: 'Mercado Pago',
    category: 'Pix & Cartão BR',
    envKeys: ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET'],
    description: 'Checkout transparente com Pix instantâneo, boleto e parcelamento no cartão.',
  },
  {
    id: 'asaas',
    name: 'Asaas',
    category: 'Cobrança BR',
    envKeys: ['ASAAS_API_KEY', 'ASAAS_WEBHOOK_TOKEN'],
    description: 'Recorrência brasileira via Pix, boleto registrado e nota fiscal automatizada.',
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Banco & Auth',
    envKeys: ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    description: 'Persistência de contas, pedidos, briefings, leads e domínios customizados.',
  },
];

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}
