export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizePlainText(input: unknown, maxLength = 500): string {
  const raw = String(input ?? '');
  let withoutCtrl = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f) || code === 0x7f) {
      continue;
    }
    withoutCtrl += raw[i];
  }
  const cleaned = withoutCtrl.replace(/<[^>]*>/g, '').trim();
  return cleaned.slice(0, maxLength);
}

export function sanitizeSafeUrl(input: unknown): string {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw.slice(0, 500);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeHexColor(input: unknown, fallback = '#4f46e5'): string {
  const raw = String(input ?? '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) return raw.toLowerCase();
  return fallback;
}

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'pagina';
}

const RESERVED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

export function normalizeHostname(input: string): string | null {
  const raw = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  if (!raw || raw.length > 253) return null;
  if (RESERVED_HOSTNAMES.has(raw)) return null;
  // Bloquear endereços IPv4 puros
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) return null;
  // Deve ter pelo menos um ponto e apenas labels DNS válidos
  const labels = raw.split('.');
  if (labels.length < 2) return null;
  for (const label of labels) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) return null;
  }
  return raw;
}

export interface LandingPageFeature {
  title: string;
  description: string;
}

export interface LandingPageFaq {
  question: string;
  answer: string;
}

export interface LandingPageContent {
  tagline: string;
  headline: string;
  subheadline: string;
  ctaText: string;
  ctaUrl: string;
  whatsappNumber: string;
  guaranteeText: string;
  heroImageUrl: string;
  features: LandingPageFeature[];
  faqs: LandingPageFaq[];
  footerText: string;
}

export function sanitizeLandingPageContent(raw: Partial<LandingPageContent>): LandingPageContent {
  const features = Array.isArray(raw.features)
    ? raw.features.slice(0, 6).map((f) => ({
        title: sanitizePlainText(f?.title, 100),
        description: sanitizePlainText(f?.description, 280),
      }))
    : [];

  const faqs = Array.isArray(raw.faqs)
    ? raw.faqs.slice(0, 8).map((f) => ({
        question: sanitizePlainText(f?.question, 160),
        answer: sanitizePlainText(f?.answer, 500),
      }))
    : [];

  const waDigits = String(raw.whatsappNumber ?? '')
    .replace(/\D/g, '')
    .slice(0, 15);

  return {
    tagline: sanitizePlainText(raw.tagline, 80),
    headline: sanitizePlainText(raw.headline, 180) || 'Sua oferta de alto impacto',
    subheadline: sanitizePlainText(raw.subheadline, 400),
    ctaText: sanitizePlainText(raw.ctaText, 60) || 'Quero garantir agora',
    ctaUrl: sanitizeSafeUrl(raw.ctaUrl) || '#captura-lead',
    whatsappNumber: waDigits,
    guaranteeText: sanitizePlainText(raw.guaranteeText, 240),
    heroImageUrl: sanitizeSafeUrl(raw.heroImageUrl),
    features: features.filter((f) => f.title.length > 0),
    faqs: faqs.filter((f) => f.question.length > 0 && f.answer.length > 0),
    footerText: sanitizePlainText(raw.footerText, 180),
  };
}
