import { getDb } from './db';

export type PlanId = 'free' | 'starter' | 'pro' | 'agencia';

export interface WorkspaceEntitlements {
  planId: PlanId;
  billingStatus: string;
  maxDraftPages: number;
  maxPublishedPages: number;
  paidStandaloneCount: number;
  allowCustomDomains: boolean;
  allowAllTemplates: boolean;
  allowExportCode: boolean;
  maxMembers: number;
  publishedPagesCount: number;
  totalPagesCount: number;
  canPublishAnother: boolean;
}

const PLAN_LIMITS: Record<
  PlanId,
  {
    maxDraftPages: number;
    maxPublishedPages: number;
    allowCustomDomains: boolean;
    allowAllTemplates: boolean;
    allowExportCode: boolean;
    maxMembers: number;
  }
> = {
  free: {
    maxDraftPages: 3,
    maxPublishedPages: 0,
    allowCustomDomains: false,
    allowAllTemplates: false,
    allowExportCode: false,
    maxMembers: 1,
  },
  starter: {
    maxDraftPages: 5,
    maxPublishedPages: 1,
    allowCustomDomains: false,
    allowAllTemplates: false,
    allowExportCode: false,
    maxMembers: 1,
  },
  pro: {
    maxDraftPages: 25,
    maxPublishedPages: 5,
    allowCustomDomains: true,
    allowAllTemplates: true,
    allowExportCode: false,
    maxMembers: 3,
  },
  agencia: {
    maxDraftPages: 9999,
    maxPublishedPages: 9999,
    allowCustomDomains: true,
    allowAllTemplates: true,
    allowExportCode: true,
    maxMembers: 10,
  },
};

export async function getWorkspaceEntitlements(workspaceId: string): Promise<WorkspaceEntitlements> {
  const db = await getDb();

  const workspace = await db.queryOne<{ plan_id: string; billing_status: string }>(
    'SELECT plan_id, billing_status FROM workspaces WHERE id = $1',
    [workspaceId]
  );

  const sub = await db.queryOne<{ plan_id: string; status: string }>(
    'SELECT plan_id, status FROM subscriptions WHERE workspace_id = $1',
    [workspaceId]
  );

  const effectiveStatus = sub?.status ?? workspace?.billing_status ?? 'inactive';
  const rawPlan =
    effectiveStatus === 'active' || effectiveStatus === 'trialing'
      ? (sub?.plan_id ?? workspace?.plan_id ?? 'free')
      : 'free';
  const planId: PlanId = rawPlan === 'starter' || rawPlan === 'pro' || rawPlan === 'agencia' ? rawPlan : 'free';

  const standaloneRow = await db.queryOne<{ cnt: number | string }>(
    `SELECT COUNT(*) AS cnt FROM orders WHERE workspace_id = $1 AND mode = 'template' AND status = 'paid'`,
    [workspaceId]
  );
  const paidStandaloneCount = Number(standaloneRow?.cnt ?? 0);

  const pageCounts = await db.queryOne<{ total: number | string; published: number | string }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published
     FROM landing_pages WHERE workspace_id = $1`,
    [workspaceId]
  );

  const totalPagesCount = Number(pageCounts?.total ?? 0);
  const publishedPagesCount = Number(pageCounts?.published ?? 0);
  const base = PLAN_LIMITS[planId];
  const maxPublishedPages = base.maxPublishedPages >= 9999 ? 9999 : base.maxPublishedPages + paidStandaloneCount;

  return {
    planId,
    billingStatus: effectiveStatus,
    maxDraftPages: base.maxDraftPages + paidStandaloneCount,
    maxPublishedPages,
    paidStandaloneCount,
    allowCustomDomains: base.allowCustomDomains,
    allowAllTemplates: base.allowAllTemplates || paidStandaloneCount > 0,
    allowExportCode: base.allowExportCode,
    maxMembers: base.maxMembers,
    publishedPagesCount,
    totalPagesCount,
    canPublishAnother: publishedPagesCount < maxPublishedPages,
  };
}
