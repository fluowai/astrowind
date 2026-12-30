import { TEMPLATES } from '../../data/saas';
import { writeAuditLog } from './audit';
import { generateId, randomToken } from './crypto';
import { getDb } from './db';
import { getWorkspaceEntitlements } from './entitlements';
import {
  sanitizeHexColor,
  sanitizeLandingPageContent,
  sanitizePlainText,
  sanitizeSafeUrl,
  slugify,
  type LandingPageContent,
} from './sanitize';

export interface LandingPageRow {
  id: string;
  workspace_id: string;
  order_id: string | null;
  slug: string;
  title: string;
  template_slug: string;
  status: 'draft' | 'published' | 'archived';
  published_version_id: string | null;
  views_count: number;
  leads_count: number;
  created_at: string;
  updated_at: string;
}

export interface LandingPageVersionRow {
  id: string;
  page_id: string;
  workspace_id: string;
  version_number: number;
  title: string;
  seo_title: string | null;
  seo_description: string | null;
  og_image_url: string | null;
  primary_color: string;
  content_json: string;
  created_by: string;
  created_at: string;
}

export function buildDefaultPageContent(title: string, templateSlug: string): LandingPageContent {
  const tpl = TEMPLATES.find((t) => t.slug === templateSlug);
  return sanitizeLandingPageContent({
    tagline: tpl ? `${tpl.category} · ${tpl.title}` : 'Alta conversão',
    headline: title || 'Transforme visitantes em clientes todos os dias',
    subheadline:
      tpl?.shortDescription ||
      'Página leve, rápida e responsiva construída para campanhas de tráfego pago com foco em conversão.',
    ctaText: 'Quero saber mais',
    ctaUrl: '#captura-lead',
    guaranteeText: 'Seus dados estão protegidos e você pode falar com nossa equipe quando quiser.',
    heroImageUrl: tpl?.image || '',
    features: [
      { title: 'Carregamento instantâneo', description: 'HTML otimizado para mobile e anúncios de alta performance.' },
      {
        title: 'Captação direta de leads',
        description: 'Formulário integrado com gravação imediata no painel do SaaS.',
      },
      {
        title: 'SEO e Open Graph prontos',
        description: 'Metatags configuradas para compartilhamento no WhatsApp e redes sociais.',
      },
    ],
    faqs: [
      {
        question: 'Como recebo atendimento após preencher o formulário?',
        answer: 'Nossa equipe recebe seu contato em tempo real e retorna pelo e-mail ou WhatsApp informado.',
      },
      {
        question: 'Posso personalizar as informações desta página?',
        answer: 'Sim. Todas as alterações geram versões no painel e podem ser publicadas ou revertidas com rollback.',
      },
    ],
    footerText: 'Página publicada com LançaPage',
  });
}

async function ensureUniqueSlug(desired: string): Promise<string> {
  const db = await getDb();
  const base = slugify(desired);
  const existing = await db.queryOne<{ id: string }>('SELECT id FROM landing_pages WHERE slug = $1', [base]);
  if (!existing) return base;
  const suffix = randomToken(3)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')
    .slice(0, 4);
  return `${base.slice(0, 58)}-${suffix}`;
}

export async function listWorkspacePages(workspaceId: string): Promise<LandingPageRow[]> {
  const db = await getDb();
  const res = await db.query<LandingPageRow>(
    'SELECT * FROM landing_pages WHERE workspace_id = $1 ORDER BY updated_at DESC',
    [workspaceId]
  );
  return res.rows;
}

export async function getWorkspacePageWithVersions(
  workspaceId: string,
  pageId: string
): Promise<{
  page: LandingPageRow;
  versions: LandingPageVersionRow[];
} | null> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    pageId,
    workspaceId,
  ]);
  if (!page) return null;
  const versions = await db.query<LandingPageVersionRow>(
    'SELECT * FROM landing_page_versions WHERE page_id = $1 AND workspace_id = $2 ORDER BY version_number DESC',
    [pageId, workspaceId]
  );
  return { page, versions: versions.rows };
}

export async function createLandingPage(input: {
  workspaceId: string;
  userId: string;
  title: string;
  slug?: string;
  templateSlug: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  primaryColor?: string;
  content?: Partial<LandingPageContent>;
}): Promise<
  | { ok: true; page: LandingPageRow; version: LandingPageVersionRow }
  | { ok: false; httpStatus: number; message: string }
> {
  const entitlements = await getWorkspaceEntitlements(input.workspaceId);
  if (entitlements.totalPagesCount >= entitlements.maxDraftPages) {
    return {
      ok: false,
      httpStatus: 403,
      message: `Limite de páginas atingido (${entitlements.maxDraftPages}) para o plano atual (${entitlements.planId}). Faça upgrade para criar mais páginas.`,
    };
  }

  const tpl = TEMPLATES.find((t) => t.slug === input.templateSlug);
  if (!tpl) {
    return { ok: false, httpStatus: 400, message: 'Template selecionado é inválido.' };
  }
  if (tpl.includedFrom === 'Pro' && !entitlements.allowAllTemplates && entitlements.planId !== 'free') {
    return {
      ok: false,
      httpStatus: 403,
      message: 'Este template está incluído a partir do plano Pro ou por compra avulsa.',
    };
  }

  const title = sanitizePlainText(input.title, 120);
  if (!title) {
    return { ok: false, httpStatus: 400, message: 'Informe um título para a landing page.' };
  }

  const slug = await ensureUniqueSlug(input.slug?.trim() || title);
  const pageId = generateId('lp');
  const versionId = generateId('lpv');
  const now = new Date().toISOString();
  const baseContent = buildDefaultPageContent(title, tpl.slug);
  const mergedContent = sanitizeLandingPageContent({
    ...baseContent,
    ...(input.content ?? {}),
  });

  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO landing_pages (
        id, workspace_id, slug, title, template_slug, status, views_count, leads_count, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, 'draft', 0, 0, $6, $6)`,
      [pageId, input.workspaceId, slug, title, tpl.slug, now]
    );
    await tx.execute(
      `INSERT INTO landing_page_versions (
        id, page_id, workspace_id, version_number, title, seo_title, seo_description, og_image_url,
        primary_color, content_json, created_by, created_at
      ) VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        versionId,
        pageId,
        input.workspaceId,
        title,
        sanitizePlainText(input.seoTitle ?? title, 120),
        sanitizePlainText(input.seoDescription ?? mergedContent.subheadline, 240),
        sanitizeSafeUrl(input.ogImageUrl ?? mergedContent.heroImageUrl),
        sanitizeHexColor(input.primaryColor),
        JSON.stringify(mergedContent),
        input.userId,
        now,
      ]
    );
  });

  const page = (await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1', [pageId]))!;
  const version = (await db.queryOne<LandingPageVersionRow>('SELECT * FROM landing_page_versions WHERE id = $1', [
    versionId,
  ]))!;

  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'page.created',
    resourceType: 'landing_page',
    resourceId: pageId,
    metadata: { slug, templateSlug: tpl.slug },
  });

  return { ok: true, page, version };
}

export async function createLandingPageVersion(input: {
  workspaceId: string;
  userId: string;
  pageId: string;
  title?: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  primaryColor?: string;
  content: Partial<LandingPageContent>;
}): Promise<
  | { ok: true; page: LandingPageRow; version: LandingPageVersionRow }
  | { ok: false; httpStatus: number; message: string }
> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    input.pageId,
    input.workspaceId,
  ]);
  if (!page) {
    return { ok: false, httpStatus: 404, message: 'Landing page não encontrada.' };
  }

  const latest = await db.queryOne<{
    version_number: number;
    primary_color: string;
    seo_title: string | null;
    seo_description: string | null;
    og_image_url: string | null;
    content_json: string;
  }>(
    'SELECT version_number, primary_color, seo_title, seo_description, og_image_url, content_json FROM landing_page_versions WHERE page_id = $1 ORDER BY version_number DESC LIMIT 1',
    [page.id]
  );
  const nextNumber = (latest ? Number(latest.version_number) : 0) + 1;
  const previousContent = latest ? (JSON.parse(latest.content_json) as Partial<LandingPageContent>) : {};
  const mergedContent = sanitizeLandingPageContent({ ...previousContent, ...input.content });
  const title = sanitizePlainText(input.title ?? page.title, 120) || page.title;
  const versionId = generateId('lpv');
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO landing_page_versions (
        id, page_id, workspace_id, version_number, title, seo_title, seo_description, og_image_url,
        primary_color, content_json, created_by, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        versionId,
        page.id,
        input.workspaceId,
        nextNumber,
        title,
        sanitizePlainText(input.seoTitle ?? latest?.seo_title ?? title, 120),
        sanitizePlainText(input.seoDescription ?? latest?.seo_description ?? mergedContent.subheadline, 240),
        sanitizeSafeUrl(input.ogImageUrl ?? latest?.og_image_url ?? mergedContent.heroImageUrl),
        sanitizeHexColor(input.primaryColor ?? latest?.primary_color),
        JSON.stringify(mergedContent),
        input.userId,
        now,
      ]
    );
    await tx.execute('UPDATE landing_pages SET title = $1, updated_at = $2 WHERE id = $3 AND workspace_id = $4', [
      title,
      now,
      page.id,
      input.workspaceId,
    ]);
  });

  const updatedPage = (await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1', [page.id]))!;
  const version = (await db.queryOne<LandingPageVersionRow>('SELECT * FROM landing_page_versions WHERE id = $1', [
    versionId,
  ]))!;

  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'page.version_created',
    resourceType: 'landing_page',
    resourceId: page.id,
    metadata: { versionNumber: nextNumber },
  });

  return { ok: true, page: updatedPage, version };
}

export async function publishLandingPage(input: {
  workspaceId: string;
  userId: string;
  pageId: string;
  versionId?: string;
}): Promise<{ ok: true; page: LandingPageRow } | { ok: false; httpStatus: number; code?: string; message: string }> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    input.pageId,
    input.workspaceId,
  ]);
  if (!page) {
    return { ok: false, httpStatus: 404, message: 'Landing page não encontrada.' };
  }

  if (page.status !== 'published') {
    const entitlements = await getWorkspaceEntitlements(input.workspaceId);
    if (!entitlements.canPublishAnother) {
      return {
        ok: false,
        httpStatus: 403,
        code: 'PLAN_LIMIT_REACHED',
        message:
          entitlements.maxPublishedPages === 0
            ? 'Para publicar uma landing page em produção, ative um plano (Starter, Pro ou Agência) ou adquira um template avulso.'
            : `Limite de páginas publicadas atingido (${entitlements.maxPublishedPages}) para o plano ${entitlements.planId}.`,
      };
    }
  }

  const version = input.versionId
    ? await db.queryOne<LandingPageVersionRow>(
        'SELECT * FROM landing_page_versions WHERE id = $1 AND page_id = $2 AND workspace_id = $3',
        [input.versionId, page.id, input.workspaceId]
      )
    : await db.queryOne<LandingPageVersionRow>(
        'SELECT * FROM landing_page_versions WHERE page_id = $1 AND workspace_id = $2 ORDER BY version_number DESC LIMIT 1',
        [page.id, input.workspaceId]
      );

  if (!version) {
    return { ok: false, httpStatus: 404, message: 'Versão da landing page não encontrada.' };
  }

  const now = new Date().toISOString();
  await db.execute(
    `UPDATE landing_pages
     SET status = 'published', published_version_id = $1, title = $2, updated_at = $3
     WHERE id = $4 AND workspace_id = $5`,
    [version.id, version.title, now, page.id, input.workspaceId]
  );

  const updated = (await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1', [page.id]))!;
  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'page.published',
    resourceType: 'landing_page',
    resourceId: page.id,
    metadata: { versionId: version.id, versionNumber: version.version_number, slug: page.slug },
  });

  return { ok: true, page: updated };
}

export async function unpublishLandingPage(input: {
  workspaceId: string;
  userId: string;
  pageId: string;
}): Promise<{ ok: true; page: LandingPageRow } | { ok: false; httpStatus: number; message: string }> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    input.pageId,
    input.workspaceId,
  ]);
  if (!page) {
    return { ok: false, httpStatus: 404, message: 'Landing page não encontrada.' };
  }

  await db.execute(`UPDATE landing_pages SET status = 'draft', updated_at = $1 WHERE id = $2 AND workspace_id = $3`, [
    new Date().toISOString(),
    page.id,
    input.workspaceId,
  ]);

  const updated = (await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1', [page.id]))!;
  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'page.unpublished',
    resourceType: 'landing_page',
    resourceId: page.id,
    metadata: { slug: page.slug },
  });

  return { ok: true, page: updated };
}

export async function rollbackLandingPage(input: {
  workspaceId: string;
  userId: string;
  pageId: string;
  targetVersionId: string;
}): Promise<
  | { ok: true; page: LandingPageRow; version: LandingPageVersionRow }
  | { ok: false; httpStatus: number; message: string }
> {
  const db = await getDb();
  const target = await db.queryOne<LandingPageVersionRow>(
    'SELECT * FROM landing_page_versions WHERE id = $1 AND page_id = $2 AND workspace_id = $3',
    [input.targetVersionId, input.pageId, input.workspaceId]
  );
  if (!target) {
    return { ok: false, httpStatus: 404, message: 'Versão alvo não encontrada.' };
  }

  const now = new Date().toISOString();
  await db.execute(
    `UPDATE landing_pages SET published_version_id = $1, title = $2, updated_at = $3 WHERE id = $4 AND workspace_id = $5`,
    [target.id, target.title, now, input.pageId, input.workspaceId]
  );

  const page = (await db.queryOne<LandingPageRow>('SELECT * FROM landing_pages WHERE id = $1', [input.pageId]))!;
  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'page.rolled_back',
    resourceType: 'landing_page',
    resourceId: page.id,
    metadata: { targetVersionId: target.id, targetVersionNumber: target.version_number },
  });

  return { ok: true, page, version: target };
}

export async function getPublishedPageBySlug(slug: string): Promise<{
  page: LandingPageRow;
  version: LandingPageVersionRow;
  content: LandingPageContent;
} | null> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>(
    `SELECT * FROM landing_pages WHERE slug = $1 AND status = 'published' AND published_version_id IS NOT NULL`,
    [slug.toLowerCase()]
  );
  if (!page || !page.published_version_id) return null;

  const version = await db.queryOne<LandingPageVersionRow>('SELECT * FROM landing_page_versions WHERE id = $1', [
    page.published_version_id,
  ]);
  if (!version) return null;

  const rawContent = JSON.parse(version.content_json) as Partial<LandingPageContent>;
  return {
    page,
    version,
    content: sanitizeLandingPageContent(rawContent),
  };
}

export async function incrementPageViews(pageId: string): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE landing_pages SET views_count = views_count + 1 WHERE id = $1', [pageId]);
}

export async function recordPageLead(input: {
  slug: string;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  sourceUrl?: string;
  utm?: Record<string, string>;
  ipHash?: string;
  userAgent?: string;
}): Promise<{ ok: true; leadId: string } | { ok: false; httpStatus: number; message: string }> {
  const db = await getDb();
  const page = await db.queryOne<LandingPageRow>(
    `SELECT * FROM landing_pages WHERE slug = $1 AND status = 'published'`,
    [input.slug.toLowerCase()]
  );
  if (!page) {
    return { ok: false, httpStatus: 404, message: 'Landing page não encontrada ou não publicada.' };
  }

  const leadId = generateId('lead');
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO leads (
        id, workspace_id, page_id, name, email, phone, message, source_url, utm_json, ip_hash, user_agent, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        leadId,
        page.workspace_id,
        page.id,
        sanitizePlainText(input.name, 120),
        sanitizePlainText(input.email, 180).toLowerCase(),
        input.phone ? sanitizePlainText(input.phone, 40) : null,
        input.message ? sanitizePlainText(input.message, 1000) : null,
        input.sourceUrl ? sanitizeSafeUrl(input.sourceUrl) : null,
        input.utm ? JSON.stringify(input.utm) : null,
        input.ipHash ?? null,
        input.userAgent ? input.userAgent.slice(0, 300) : null,
        now,
      ]
    );
    await tx.execute('UPDATE landing_pages SET leads_count = leads_count + 1, updated_at = $1 WHERE id = $2', [
      now,
      page.id,
    ]);
  });

  return { ok: true, leadId };
}
