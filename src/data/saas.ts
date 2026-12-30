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
      '1 landing page para personalizar e publicar',
      'Subdomínio gratuito (.lancapage.com.br)',
      'Botão flutuante de WhatsApp e captura de leads',
      'Publicação depende do ambiente configurado',
      'Acesso a 3 templates essenciais',
      'Campos de SEO básico e Open Graph para configurar',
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
      'Domínio próprio, sujeito à configuração de DNS e hospedagem',
      'Acesso aos 6 templates do catálogo',
      'Checkout depende de gateway e credenciais configurados',
      'Não inclui configuração automática de pixels ou analytics',
      'Não inclui ferramenta de testes A/B',
      'Consulte disponibilidade de atendimento em português',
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
    domainLabel: 'Consulte opções de domínio',
    features: [
      'Landing pages ilimitadas para múltiplos clientes',
      'Não inclui painel white-label',
      'Limite de membros não especificado',
      'Não inclui exportação de código pelo painel',
      'Não inclui relatórios de conversão por campanha',
      'Condições de atendimento a confirmar antes da contratação',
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
    tags: ['Meta Ads', 'Google Ads', 'Ultra leve'],
    highlights: ['Zero distrações de navegação', 'Desempenho depende da página e hospedagem', 'Foco único em clique'],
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
    conversionLift: 'Sem dado de aumento comprovado',
    deliveryTime: 'Prazo depende da configuração',
    tags: ['Lista VIP', 'Countdown', 'Validação'],
    highlights: ['Contador regressivo nativo', 'Captura rápida de e-mail', 'Compartilhamento social otimizado'],
  },
];

export const TESTIMONIALS = [
  {
    name: 'Mariana Costa',
    job: 'Head de Growth · Clínica Viva (exemplo)',
    testimonial:
      'Exemplo ilustrativo de uso: uma clínica pode adaptar este modelo para apresentar seus serviços e receber contatos.',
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
      'Exemplo ilustrativo de uso: uma agência pode explorar os modelos do catálogo como ponto de partida para campanhas de clientes.',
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
      'Exemplo ilustrativo de uso: um negócio digital pode adaptar um modelo de página para apresentar uma oferta.',
    rating: 5,
    image: {
      src: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=200&q=80',
      alt: 'Retrato ilustrativo de Camila Rocha',
    },
  },
];

export const SAAS_FAQS = [
  {
    title: 'O checkout e os recursos estão disponíveis em qualquer implantação?',
    description:
      'O projeto contém páginas e código de integração configurável. A disponibilidade de cada recurso depende da implantação, das credenciais e dos serviços conectados. Confirme a configuração no ambiente antes de usar pagamentos ou considerar o serviço pronto para produção.',
  },
  {
    title: 'Posso comprar apenas uma landing page avulsa em vez de assinar?',
    description:
      'Os preços de assinatura e os valores avulsos do catálogo aparecem nesta página. A contratação depende das opções efetivamente habilitadas no checkout.',
  },
  {
    title: 'Como conheço os templates?',
    description:
      'Consulte as demonstrações disponíveis no catálogo para conhecer a estrutura visual dos modelos antes de escolher.',
  },
  {
    title: 'Consigo usar meu próprio domínio e integrar Pix ou WhatsApp?',
    description:
      'As opções de domínio, WhatsApp e pagamento dependem dos recursos habilitados na implantação. Gateways exigem credenciais válidas e configuração; confirme a disponibilidade antes de contratar.',
  },
  {
    title: 'Qual a vantagem técnica sobre construtores tradicionais de landing page?',
    description:
      'O projeto usa Astro e Tailwind CSS. Desempenho, indicadores Core Web Vitals e resultados de anúncios variam conforme conteúdo, configuração e hospedagem; não há garantia de pontuação ou aumento de conversões.',
  },
  {
    title: 'Fico preso à plataforma ou tenho acesso ao código?',
    description:
      'O código deste projeto parte do AstroWind, sob licença MIT. Isso não significa que exista exportação de código pelo produto ou que todos os planos incluam suporte para publicação em outros provedores.',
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
    name: 'PostgreSQL / Resend',
    category: 'Banco & E-mail',
    envKeys: ['DATABASE_URL', 'RESEND_API_KEY', 'EMAIL_FROM'],
    description: 'Banco relacional em produção (compatível com Supabase Postgres/RDS/Neon) e e-mail transacional.',
  },
];

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}
