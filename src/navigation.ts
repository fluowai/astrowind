import { getPermalink, getBlogPermalink, getAsset } from './utils/permalinks';

export const headerData = {
  links: [
    {
      text: 'Templates',
      links: [
        {
          text: 'Todos os templates',
          href: getPermalink('/templates'),
        },
        {
          text: 'Captação de Leads',
          href: getPermalink('/landing/lead-generation'),
        },
        {
          text: 'Página de Vendas',
          href: getPermalink('/landing/sales'),
        },
        {
          text: 'Click-Through',
          href: getPermalink('/landing/click-through'),
        },
        {
          text: 'Produto / Infoproduto',
          href: getPermalink('/landing/product'),
        },
        {
          text: 'Pré-Lançamento',
          href: getPermalink('/landing/pre-launch'),
        },
        {
          text: 'Assinatura / SaaS',
          href: getPermalink('/landing/subscription'),
        },
      ],
    },
    {
      text: 'Recursos',
      href: getPermalink('/#recursos'),
    },
    {
      text: 'Planos',
      href: getPermalink('/pricing'),
    },
    {
      text: 'Painel',
      href: getPermalink('/dashboard'),
    },
    {
      text: 'Contato',
      href: getPermalink('/contact'),
    },
  ],
  actions: [
    { text: 'Entrar', href: getPermalink('/login'), variant: 'secondary' as const },
    { text: 'Criar conta', href: getPermalink('/register'), variant: 'primary' as const },
  ],
};

export const footerData = {
  links: [
    {
      title: 'Produto',
      links: [
        { text: 'Recursos', href: getPermalink('/#recursos') },
        { text: 'Como funciona', href: getPermalink('/#como-funciona') },
        { text: 'Planos e preços', href: getPermalink('/pricing') },
        { text: 'Painel do cliente', href: getPermalink('/dashboard') },
        { text: 'Checkout', href: getPermalink('/checkout') },
      ],
    },
    {
      title: 'Templates',
      links: [
        { text: 'Catálogo completo', href: getPermalink('/templates') },
        { text: 'Captação de Leads', href: getPermalink('/landing/lead-generation') },
        { text: 'Página de Vendas', href: getPermalink('/landing/sales') },
        { text: 'Produto / Serviço', href: getPermalink('/landing/product') },
        { text: 'Pré-Lançamento', href: getPermalink('/landing/pre-launch') },
      ],
    },
    {
      title: 'Recursos',
      links: [
        { text: 'Layout original (AstroWind)', href: getPermalink('/original') },
        { text: 'Demo SaaS', href: getPermalink('/homes/saas') },
        { text: 'Demo Startup', href: getPermalink('/homes/startup') },
        { text: 'Demo App Mobile', href: getPermalink('/homes/mobile-app') },
        { text: 'Blog & Guias', href: getBlogPermalink() },
      ],
    },
    {
      title: 'Empresa',
      links: [
        { text: 'Fale conosco', href: getPermalink('/contact') },
        { text: 'Termos de uso', href: getPermalink('/terms') },
        { text: 'Privacidade (LGPD)', href: getPermalink('/privacy') },
        { text: 'Licença MIT (base)', href: 'https://github.com/fluowai/astrowind' },
      ],
    },
  ],
  secondaryLinks: [
    { text: 'Termos de uso', href: getPermalink('/terms') },
    { text: 'Privacidade', href: getPermalink('/privacy') },
  ],
  socialLinks: [
    { ariaLabel: 'RSS', icon: 'tabler:rss', href: getAsset('/rss.xml') },
    { ariaLabel: 'GitHub', icon: 'tabler:brand-github', href: 'https://github.com/fluowai/astrowind' },
  ],
  footNote: `
    © 2026 <strong class="font-semibold text-heading">LançaPage</strong> · SaaS de Landing Pages em Astro v7 SSR + Tailwind CSS v4 (base MIT).
  `,
};
