import dns from 'node:dns/promises';
import { writeAuditLog } from './audit';
import { generateId, randomToken } from './crypto';
import { getDb } from './db';
import { getWorkspaceEntitlements } from './entitlements';
import { getCustomDomainCnameTarget } from './env';
import { normalizeHostname } from './sanitize';

export interface CustomDomainRecord {
  id: string;
  workspace_id: string;
  page_id: string;
  hostname: string;
  status: string;
  verification_token: string;
  txt_record_name: string;
  txt_record_value: string;
  cname_target: string;
  last_checked_at: string | null;
  last_error: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function listWorkspaceDomains(workspaceId: string): Promise<CustomDomainRecord[]> {
  const db = await getDb();
  const res = await db.query<CustomDomainRecord>(
    'SELECT * FROM custom_domains WHERE workspace_id = $1 ORDER BY created_at DESC',
    [workspaceId]
  );
  return res.rows;
}

export async function createCustomDomain(input: {
  workspaceId: string;
  userId: string;
  pageId: string;
  hostname: string;
}): Promise<{ ok: true; domain: CustomDomainRecord } | { ok: false; httpStatus: number; message: string }> {
  const normalized = normalizeHostname(input.hostname);
  if (!normalized) {
    return {
      ok: false,
      httpStatus: 400,
      message: 'Informe um domínio válido (ex.: ofertas.suaempresa.com.br).',
    };
  }

  const entitlements = await getWorkspaceEntitlements(input.workspaceId);
  if (!entitlements.allowCustomDomains) {
    return {
      ok: false,
      httpStatus: 403,
      message: 'Domínios customizados estão disponíveis nos planos Pro e Agência.',
    };
  }

  const db = await getDb();
  const page = await db.queryOne<{ id: string }>('SELECT id FROM landing_pages WHERE id = $1 AND workspace_id = $2', [
    input.pageId,
    input.workspaceId,
  ]);
  if (!page) {
    return { ok: false, httpStatus: 404, message: 'Landing page não encontrada neste workspace.' };
  }

  const existing = await db.queryOne<{ id: string }>('SELECT id FROM custom_domains WHERE hostname = $1', [normalized]);
  if (existing) {
    return { ok: false, httpStatus: 409, message: 'Este domínio já está cadastrado.' };
  }

  const id = generateId('dom');
  const verificationToken = randomToken(16);
  const txtRecordName = `_lancapage.${normalized}`;
  const txtRecordValue = `lancapage-verify=${verificationToken}`;
  const cnameTarget = getCustomDomainCnameTarget();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO custom_domains (
      id, workspace_id, page_id, hostname, status, verification_token,
      txt_record_name, txt_record_value, cname_target, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $9)`,
    [
      id,
      input.workspaceId,
      input.pageId,
      normalized,
      verificationToken,
      txtRecordName,
      txtRecordValue,
      cnameTarget,
      now,
    ]
  );

  const created = await db.queryOne<CustomDomainRecord>('SELECT * FROM custom_domains WHERE id = $1', [id]);
  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: 'domain.created',
    resourceType: 'custom_domain',
    resourceId: id,
    metadata: { hostname: normalized, pageId: input.pageId },
  });

  return { ok: true, domain: created! };
}

export async function verifyCustomDomainDns(input: {
  workspaceId: string;
  userId: string;
  domainId: string;
}): Promise<
  | { ok: true; domain: CustomDomainRecord; txtMatched: boolean; cnameMatched: boolean }
  | { ok: false; httpStatus: number; message: string }
> {
  const db = await getDb();
  const domain = await db.queryOne<CustomDomainRecord>(
    'SELECT * FROM custom_domains WHERE id = $1 AND workspace_id = $2',
    [input.domainId, input.workspaceId]
  );
  if (!domain) {
    return { ok: false, httpStatus: 404, message: 'Domínio não encontrado.' };
  }

  let txtMatched = false;
  let cnameMatched = false;
  const errors: string[] = [];

  try {
    const txtRecords = await dns.resolveTxt(domain.txt_record_name);
    const flat = txtRecords.map((chunks) => chunks.join('').trim());
    txtMatched = flat.includes(domain.txt_record_value);
    if (!txtMatched) {
      errors.push(`TXT encontrado em ${domain.txt_record_name}, mas não corresponde ao valor esperado.`);
    }
  } catch (err) {
    errors.push(`TXT pendente (${err instanceof Error ? err.message : 'sem registro'}).`);
  }

  try {
    const cnameRecords = await dns.resolveCname(domain.hostname);
    const target = domain.cname_target.toLowerCase().replace(/\.$/, '');
    cnameMatched = cnameRecords.some((rec) => rec.toLowerCase().replace(/\.$/, '') === target);
    if (!cnameMatched) {
      errors.push(`CNAME de ${domain.hostname} não aponta para ${target}.`);
    }
  } catch (err) {
    errors.push(`CNAME pendente (${err instanceof Error ? err.message : 'sem registro'}).`);
  }

  const verified = txtMatched && cnameMatched;
  const now = new Date().toISOString();
  const status = verified ? 'verified' : 'pending';
  const lastError = verified ? null : errors.join(' ');

  await db.execute(
    `UPDATE custom_domains
     SET status = $1, last_checked_at = $2, last_error = $3,
         verified_at = CASE WHEN $1 = 'verified' THEN COALESCE(verified_at, $2) ELSE verified_at END,
         updated_at = $2
     WHERE id = $4 AND workspace_id = $5`,
    [status, now, lastError, domain.id, input.workspaceId]
  );

  const updated = await db.queryOne<CustomDomainRecord>('SELECT * FROM custom_domains WHERE id = $1', [domain.id]);
  await writeAuditLog({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: verified ? 'domain.verified' : 'domain.verify_pending',
    resourceType: 'custom_domain',
    resourceId: domain.id,
    metadata: { hostname: domain.hostname, txtMatched, cnameMatched },
  });

  return { ok: true, domain: updated!, txtMatched, cnameMatched };
}

export async function resolveVerifiedDomainPageSlug(hostname: string): Promise<string | null> {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return null;
  const db = await getDb();
  const row = await db.queryOne<{ slug: string }>(
    `SELECT lp.slug
     FROM custom_domains cd
     INNER JOIN landing_pages lp ON lp.id = cd.page_id
     WHERE cd.hostname = $1 AND cd.status = 'verified' AND lp.status = 'published'
     LIMIT 1`,
    [normalized]
  );
  return row?.slug ?? null;
}
