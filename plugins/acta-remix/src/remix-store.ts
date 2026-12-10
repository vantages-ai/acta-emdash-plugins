/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-remix/src/remix-store.ts
 * STAGE-SEN-599: Native @emdash-cms/cloudflare StorageCollection persistence for
 * `@vantages/acta-remix` (`remix_templates`, `remix_drafts`: get, put, compareAndSet, query).
 * Strict immutable versioning with RFC 8785 hash-lock conflict detection, atomic CAS,
 * tenant-isolated idempotency keys, and unconditional DRAFT_UNSEALED clamp.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import {
  BUILT_IN_REMIX_TEMPLATES,
  REMIX_PLUGIN_ID,
  REMIX_STAGES,
  clampDraftUnsealedStatus,
  computeTemplateHashLock,
  type RemixDraftRecord,
  type RemixStage,
  type RemixTemplateRecord,
} from './remix-crypto.js';

const MAX_SCAN = 100;

interface NativeStorageCollection<T = Record<string, unknown>> {
  get(id: string): Promise<T | null>;
  put(id: string, data: T): Promise<void>;
  compareAndSet?(id: string, expectedRevision: number | null, data: T): Promise<{ applied: boolean }>;
  query(options?: {
    where?: Record<string, unknown>;
    limit?: number;
    cursor?: string;
  }): Promise<{ items: Array<{ id: string; data: T }>; cursor: string | null }>;
}

function getCollection<T>(ctx: any, name: string): NativeStorageCollection<T> | null {
  const col = ctx?.storage?.[name];
  if (col && typeof col.get === 'function' && typeof col.put === 'function' && typeof col.query === 'function') {
    return col as NativeStorageCollection<T>;
  }
  return null;
}

export function resolveRemixTenantId(ctx: any, routeCtx?: any): string {
  const explicit =
    routeCtx?.user?.tenantId ||
    routeCtx?.tenantId ||
    ctx?.tenant?.id ||
    ctx?.user?.tenantId ||
    '';
  const safe = String(explicit || 'default').trim();
  return safe || 'default';
}

export function resolveRemixActorId(routeCtx?: any, ctx?: any): string {
  return (
    String(
      routeCtx?.user?.email ||
        routeCtx?.user?.id ||
        ctx?.user?.email ||
        ctx?.user?.id ||
        'contributor',
    ).trim() || 'contributor'
  );
}

async function computeBuiltInSeedRecords(tenantId: string): Promise<RemixTemplateRecord[]> {
  const out: RemixTemplateRecord[] = [];
  for (const seed of BUILT_IN_REMIX_TEMPLATES) {
    const hashLockSha256 = await computeTemplateHashLock({
      tenantId,
      templateKey: seed.templateKey,
      version: 1,
      stage: seed.stage,
      title: seed.title,
      bodyTemplate: seed.bodyTemplate,
      parentHashLockSha256: '',
    });
    const clamped = clampDraftUnsealedStatus();
    out.push({
      id: `tpl_${tenantId}_${seed.templateKey}_v1`,
      tenantId,
      templateKey: seed.templateKey,
      version: 1,
      stage: seed.stage,
      title: seed.title,
      bodyTemplate: seed.bodyTemplate,
      parentHashLockSha256: '',
      hashLockSha256,
      status: clamped.status,
      vos_notary_status: clamped.vos_notary_status,
      builtIn: true,
      createdBy: 'system',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  }
  return out;
}

async function queryAllBounded<T>(
  col: NativeStorageCollection<T>,
  where: Record<string, unknown>,
  maxPages = 5,
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const res = await col.query(cursor ? { where, limit: MAX_SCAN, cursor } : { where, limit: MAX_SCAN });
    const items = Array.isArray(res?.items) ? res.items : [];
    for (const entry of items) {
      if (entry?.data) out.push(entry.data);
    }
    if (!res?.cursor || items.length === 0) break;
    cursor = res.cursor;
  }
  return out;
}

export async function listRemixTemplates(
  ctx: any,
  tenantId: string,
  filter?: { templateKey?: string; stage?: string; limit?: number },
): Promise<RemixTemplateRecord[]> {
  const col = getCollection<RemixTemplateRecord>(ctx, 'remix_templates');
  const limit = Math.min(Math.max(1, Number(filter?.limit ?? 50) || 50), MAX_SCAN);
  let stored: RemixTemplateRecord[] = [];
  if (col) {
    const raw = await queryAllBounded(col, { tenantId });
    stored = raw.filter((t): t is RemixTemplateRecord => Boolean(t && t.templateKey && t.tenantId === tenantId));
  }

  // Always seed built-in base templates so custom templates never hide built-ins
  const byId = new Map<string, RemixTemplateRecord>();
  const defaults = await computeBuiltInSeedRecords(tenantId);
  for (const tpl of defaults) {
    byId.set(tpl.id, tpl);
  }
  for (const tpl of stored) {
    byId.set(tpl.id, tpl);
  }

  let list = Array.from(byId.values());
  if (filter?.templateKey) {
    const k = String(filter.templateKey).trim().toLowerCase();
    list = list.filter((t) => t.templateKey.toLowerCase() === k);
  }
  if (filter?.stage) {
    const s = String(filter.stage).trim().toUpperCase();
    list = list.filter((t) => t.stage === s);
  }
  list.sort((a, b) => {
    if (a.templateKey !== b.templateKey) return a.templateKey.localeCompare(b.templateKey);
    return b.version - a.version;
  });
  return list.slice(0, limit);
}

export async function getLatestRemixTemplate(
  ctx: any,
  tenantId: string,
  templateKey: string,
): Promise<RemixTemplateRecord | null> {
  const safeKey = String(templateKey || '').trim().toLowerCase();
  if (!safeKey) return null;
  const all = await listRemixTemplates(ctx, tenantId, { templateKey: safeKey, limit: MAX_SCAN });
  return all.length > 0 ? all[0] : null;
}

export async function createVersionedRemixTemplate(
  ctx: any,
  tenantId: string,
  input: Record<string, unknown>,
  actorId: string,
): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  expectedHash?: string;
  template?: RemixTemplateRecord;
  persisted: boolean;
  creditsDebited: 0;
}> {
  const col = getCollection<RemixTemplateRecord>(ctx, 'remix_templates');
  const templateKey = String(input.templateKey || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,48}$/.test(templateKey)) {
    return { ok: false, statusCode: 400, error: 'INVALID_TEMPLATE_KEY', persisted: false, creditsDebited: 0 };
  }
  const rawStage = String(input.stage || 'E1_INTAKE').trim().toUpperCase();
  if (!(REMIX_STAGES as readonly string[]).includes(rawStage)) {
    return { ok: false, statusCode: 400, error: 'INVALID_REMIX_STAGE', persisted: false, creditsDebited: 0 };
  }
  const stage = rawStage as RemixStage;
  const title = String(input.title || '').trim().slice(0, 140);
  const bodyTemplate = String(input.bodyTemplate || '').trim().slice(0, 8000);
  if (!title || !bodyTemplate) {
    return { ok: false, statusCode: 400, error: 'MISSING_TITLE_OR_BODY_TEMPLATE', persisted: false, creditsDebited: 0 };
  }

  // Merge persisted versions and any built-in seed so hash-lock chain stays continuous
  const persistedVersions: RemixTemplateRecord[] = [];
  if (col) {
    const raw = await queryAllBounded(col, { tenantId, templateKey });
    for (const t of raw) {
      if (t && t.templateKey === templateKey && t.tenantId === tenantId) {
        persistedVersions.push(t);
      }
    }
  }
  const byId = new Map<string, RemixTemplateRecord>();
  const builtIns = await computeBuiltInSeedRecords(tenantId);
  for (const b of builtIns) {
    if (b.templateKey === templateKey) byId.set(b.id, b);
  }
  for (const p of persistedVersions) {
    byId.set(p.id, p);
  }
  const existingVersions = Array.from(byId.values()).sort((a, b) => b.version - a.version);
  const latest = existingVersions[0] || null;
  const latestHash = latest ? latest.hashLockSha256 : '';
  const hasProvidedParent = input.expectedParentHash !== undefined && input.expectedParentHash !== null;
  const providedParent = hasProvidedParent ? String(input.expectedParentHash).trim() : '';

  if (latest !== null) {
    if (!providedParent || providedParent !== latestHash) {
      return {
        ok: false,
        statusCode: 409,
        error: 'HASH_LOCK_CONFLICT',
        expectedHash: latestHash,
        persisted: false,
        creditsDebited: 0,
      };
    }
  } else if (hasProvidedParent && providedParent !== '') {
    return {
      ok: false,
      statusCode: 409,
      error: 'HASH_LOCK_CONFLICT',
      expectedHash: '',
      persisted: false,
      creditsDebited: 0,
    };
  }

  const nextVersion = latest ? latest.version + 1 : 1;
  const id = `tpl_${tenantId}_${templateKey}_v${nextVersion}`;
  const hashLockSha256 = await computeTemplateHashLock({
    tenantId,
    templateKey,
    version: nextVersion,
    stage,
    title,
    bodyTemplate,
    parentHashLockSha256: latestHash,
  });

  // Security boundary: Role 20 contributors & all writers are strictly clamped to DRAFT_UNSEALED
  const clamped = clampDraftUnsealedStatus();
  const record: RemixTemplateRecord = {
    id,
    tenantId,
    templateKey,
    version: nextVersion,
    stage,
    title,
    bodyTemplate,
    parentHashLockSha256: latestHash,
    hashLockSha256,
    status: clamped.status,
    vos_notary_status: clamped.vos_notary_status,
    builtIn: false,
    createdBy: actorId,
    createdAt: new Date().toISOString(),
  };

  let persisted = false;
  if (col) {
    if (typeof col.compareAndSet === 'function') {
      const cas = await col.compareAndSet(id, null, record);
      if (!cas?.applied) {
        return {
          ok: false,
          statusCode: 409,
          error: 'HASH_LOCK_CONFLICT',
          expectedHash: latestHash,
          persisted: false,
          creditsDebited: 0,
        };
      }
    } else {
      await col.put(id, record);
    }
    persisted = true;
  }

  return {
    ok: true,
    statusCode: 201,
    template: record,
    persisted,
    creditsDebited: 0,
  };
}

export async function listRemixDrafts(ctx: any, tenantId: string, limit = 20): Promise<RemixDraftRecord[]> {
  const col = getCollection<RemixDraftRecord>(ctx, 'remix_drafts');
  if (!col) return [];
  const res = await col.query({ where: { tenantId }, limit: Math.min(Math.max(1, limit), MAX_SCAN) });
  const items = Array.isArray(res?.items) ? res.items : [];
  return items
    .map((entry) => entry.data)
    .filter((d): d is RemixDraftRecord => Boolean(d && d.draftId && d.tenantId === tenantId))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function createIdempotentRemixDraft(params: {
  ctx: any;
  tenantId: string;
  title: string;
  templateKey?: string;
  idempotencyKey?: string;
}): Promise<{
  ok: true;
  record: RemixDraftRecord;
  deduplicated: boolean;
  persisted: boolean;
  creditsDebited: 0;
}> {
  const { ctx, tenantId, title, templateKey, idempotencyKey } = params;
  const col = getCollection<RemixDraftRecord>(ctx, 'remix_drafts');
  const legacyStore = !col && typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection('remix_drafts') : null;
  const safeIdemKey = idempotencyKey && /^[a-z0-9_-]{8,64}$/i.test(idempotencyKey) ? idempotencyKey : '';
  const draftId = safeIdemKey ? `draft_${safeIdemKey}` : `draft_${Date.now()}`;
  const storageKey = `${tenantId}:${draftId}`;

  if (safeIdemKey) {
    let existing = col
      ? await col.get(storageKey)
      : legacyStore && typeof legacyStore.get === 'function'
        ? ((await legacyStore.get(storageKey)) as RemixDraftRecord | null)
        : null;
    if (!existing && tenantId === 'default') {
      existing = col
        ? await col.get(draftId)
        : legacyStore && typeof legacyStore.get === 'function'
          ? ((await legacyStore.get(draftId)) as RemixDraftRecord | null)
          : null;
    }
    if (existing && (!existing.tenantId || existing.tenantId === tenantId)) {
      const clamped = clampDraftUnsealedStatus();
      return {
        ok: true,
        record: { ...existing, tenantId, status: clamped.status, vos_notary_status: clamped.vos_notary_status },
        deduplicated: true,
        persisted: Boolean(col || legacyStore),
        creditsDebited: 0,
      };
    }
  }

  let templateHashLockSha256: string | undefined;
  const cleanTemplateKey = String(templateKey || '').trim().toLowerCase();
  if (cleanTemplateKey) {
    const tpl = await getLatestRemixTemplate(ctx, tenantId, cleanTemplateKey);
    if (tpl) templateHashLockSha256 = tpl.hashLockSha256;
  }

  const clamped = clampDraftUnsealedStatus();
  const record: RemixDraftRecord = {
    draftId,
    tenantId,
    pluginId: REMIX_PLUGIN_ID,
    ...(cleanTemplateKey ? { templateKey: cleanTemplateKey } : {}),
    ...(templateHashLockSha256 ? { templateHashLockSha256 } : {}),
    status: clamped.status,
    vos_notary_status: clamped.vos_notary_status,
    title: String(title || 'Untitled Evidence Draft').trim() || 'Untitled Evidence Draft',
    createdAt: new Date().toISOString(),
  };

  let persisted = false;
  if (col) {
    await col.put(storageKey, record);
    persisted = true;
  } else if (legacyStore && (typeof legacyStore.put === 'function' || typeof legacyStore.set === 'function')) {
    if (typeof legacyStore.put === 'function') await legacyStore.put(storageKey, record);
    else await legacyStore.set(storageKey, record);
    persisted = true;
  }

  return {
    ok: true,
    record,
    deduplicated: false,
    persisted,
    creditsDebited: 0,
  };
}
