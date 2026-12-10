/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-submissions.ts
 * STAGE-SEN-592: Governance-adapted IndexNow instant push, DSL rules, Ring 1 intake,
 * and native Block Kit UI (`Submissions` + `Push Settings`) for `@vantages/acta-seals` v1.9.0.
 *
 * Pure Web Crypto / Web Standards, zero `node:*` imports, pure 7-bit ASCII, <= 700 LOC.
 */

import {
  PLUGIN_ID,
  canonicalJcs,
  computeActaContentDigestV1,
  getSealsStore,
  isStewardActor,
  readPluginSettings,
  sha256HexWebCrypto,
  summarizeRecordState,
} from './seals-helpers.js';

export type GovernancePingEventType =
  | 'UPSERT_GUARDED'
  | 'UNPUBLISHED_WITHDRAWN'
  | 'DELETED_TOMBSTONE'
  | 'VOIDED_ON_DRIFT'
  | 'EXPIRED_UNPUBLISHED';

export const DEFAULT_CLEARINGHOUSE_PING_ENDPOINT =
  'https://vantages.app/_emdash/api/plugins/r_wrlaqngqttpwu6wv/ping-intake';

export const DEFAULT_GOVERNANCE_URL_RULES = [
  'sigil_claims * -',
  'listings * /listings/{slug} vos_notary_status!=VOIDED_ON_DRIFT',
  'atlas * /atlas/{slug} vos_notary_status!=VOIDED_ON_DRIFT',
  'docs * /docs/{slug}',
  'posts * /blog/{slug}',
  'pages * /{slug}',
  'changelog * /changelog/{slug}',
  'roadmap * /roadmap/{slug}',
  'lms_courses * /courses/{slug}',
].join('\n');

const DEFAULT_CHECKED_COLLECTIONS = new Set([
  'pages',
  'posts',
  'changelog',
  'roadmap',
  'listings',
  'docs',
  'lms_courses',
]);

export const FALLBACK_COLLECTIONS = [
  { slug: 'pages', label: 'Pages' },
  { slug: 'posts', label: 'Posts' },
  { slug: 'changelog', label: 'Notary Releases' },
  { slug: 'roadmap', label: 'Roadmap' },
  { slug: 'listings', label: 'Listings' },
  { slug: 'sigil_claims', label: 'Sigil Claims' },
  { slug: 'atlas', label: 'Atlas' },
  { slug: 'docs', label: 'Help articles' },
  { slug: 'faq', label: 'FAQs' },
  { slug: 'lms_courses', label: 'Courses' },
  { slug: 'lms_lessons', label: 'Lessons' },
  { slug: 'products', label: 'Products' },
  { slug: 'events', label: 'Turnaround Windows' },
];

export interface GovernancePushSettings {
  submitGovernancePings: boolean;
  domainVerificationKey: string;
  clearinghouseEndpoint: string;
  pushCollections: string[];
  hasSavedCollections: boolean;
  siteUrl: string;
  governanceUrlRules: string;
}

function getSafeStorageCol(ctx: any, collectionName: string) {
  const nativeStore = ctx?.storage?.[collectionName];
  if (nativeStore && typeof nativeStore.get === 'function') {
    return nativeStore;
  }
  return typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection(collectionName) : null;
}

export function getSubmissionsStore(ctx: any) {
  const store = getSafeStorageCol(ctx, 'seal_submissions');
  if (!store) {
    return {
      put: async () => {},
      listAll: async () => [] as any[],
    };
  }
  return {
    async put(key: string, data: Record<string, unknown>) {
      if (typeof store.put === 'function') return store.put(key, data);
      if (typeof store.set === 'function') return store.set(key, data);
    },
    async listAll(limit = 100) {
      let rows: any[] = [];
      if (typeof store.query === 'function') {
        const res = await store.query({ limit, orderBy: { submittedAt: 'desc' } });
        rows = Array.isArray(res?.items) ? res.items.map((it: any) => it?.data || it) : [];
      } else if (typeof store.list === 'function') {
        const listed = await store.list({ limit });
        rows = Array.isArray(listed) ? listed : Array.isArray(listed?.items) ? listed.items : [];
      }
      return rows.sort((a, b) => String(b?.submittedAt || '').localeCompare(String(a?.submittedAt || '')));
    },
  };
}

function normalizeSiteUrl(raw: unknown): string {
  const s = String(raw || '').trim().replace(/\/+$/, '');
  if (!s) return 'https://vantages.app';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'https://vantages.app';
    return `${u.protocol}//${u.host}`;
  } catch {
    return 'https://vantages.app';
  }
}

function sanitizeHexKey(raw: unknown, fallback: string): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  return /^[a-f0-9]{16,64}$/.test(cleaned) ? cleaned : fallback;
}

export async function readPushSettings(ctx: any): Promise<GovernancePushSettings> {
  const colStore = getSafeStorageCol(ctx, 'seals_settings');
  const saved =
    colStore && typeof colStore.get === 'function'
      ? await Promise.resolve()
          .then(() => colStore.get('push_config'))
          .catch(() => null)
      : null;

  const readSetting = async (k: string) => {
    if (ctx?.settings && typeof ctx.settings.get === 'function') {
      const v = await Promise.resolve()
        .then(() => ctx.settings.get(k))
        .catch(() => undefined);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return saved && saved[k] !== undefined ? saved[k] : undefined;
  };

  const siteUrl = normalizeSiteUrl(await readSetting('siteUrl'));
  const defaultKey = (await sha256HexWebCrypto(`acta-sealnow:${siteUrl}:${PLUGIN_ID}`)).slice(0, 32);
  const submitRaw = await readSetting('submitGovernancePings');
  const submitGovernancePings = submitRaw === true || submitRaw === 'true';
  const domainVerificationKey = sanitizeHexKey(await readSetting('domainVerificationKey'), defaultKey);
  const endpointRaw = String((await readSetting('clearinghouseEndpoint')) || DEFAULT_CLEARINGHOUSE_PING_ENDPOINT).trim();
  const clearinghouseEndpoint = endpointRaw === 'local' ? 'local' : DEFAULT_CLEARINGHOUSE_PING_ENDPOINT;
  const colsRaw = await readSetting('pushCollections');
  const hasSavedCollections = Array.isArray(colsRaw) || Boolean(saved?.hasSavedCollections);
  const pushCollections = Array.isArray(colsRaw)
    ? colsRaw.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
    : [...DEFAULT_CHECKED_COLLECTIONS];
  const rulesRaw = await readSetting('governanceUrlRules');
  const governanceUrlRules =
    typeof rulesRaw === 'string' && rulesRaw.trim() ? rulesRaw : DEFAULT_GOVERNANCE_URL_RULES;

  return {
    submitGovernancePings,
    domainVerificationKey,
    clearinghouseEndpoint,
    pushCollections,
    hasSavedCollections,
    siteUrl,
    governanceUrlRules,
  };
}

export async function savePushSettings(ctx: any, values: Record<string, unknown>): Promise<GovernancePushSettings> {
  const current = await readPushSettings(ctx);
  const siteUrl = normalizeSiteUrl(values?.siteUrl ?? current.siteUrl);
  const defaultKey = (await sha256HexWebCrypto(`acta-sealnow:${siteUrl}:${PLUGIN_ID}`)).slice(0, 32);
  const next: GovernancePushSettings = {
    submitGovernancePings: values?.submitGovernancePings === true || values?.submitGovernancePings === 'true',
    domainVerificationKey: sanitizeHexKey(values?.domainVerificationKey, defaultKey),
    clearinghouseEndpoint:
      String(values?.clearinghouseEndpoint || '').trim() === 'local'
        ? 'local'
        : DEFAULT_CLEARINGHOUSE_PING_ENDPOINT,
    pushCollections: Array.isArray(values?.pushCollections)
      ? values.pushCollections.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
      : [],
    hasSavedCollections: true,
    siteUrl,
    governanceUrlRules:
      typeof values?.governanceUrlRules === 'string' && values.governanceUrlRules.trim()
        ? values.governanceUrlRules.replace(/[^\x20-\x7E\r\n]/g, '').slice(0, 4000)
        : DEFAULT_GOVERNANCE_URL_RULES,
  };

  const colStore = getSafeStorageCol(ctx, 'seals_settings');
  if (colStore) {
    if (typeof colStore.put === 'function') await colStore.put('push_config', next);
    else if (typeof colStore.set === 'function') await colStore.set('push_config', next);
  }
  if (ctx?.settings && typeof ctx.settings.set === 'function') {
    const schemaSettings = {
      submitGovernancePings: next.submitGovernancePings,
      domainVerificationKey: next.domainVerificationKey,
      clearinghouseEndpoint: next.clearinghouseEndpoint,
      siteUrl: next.siteUrl,
      governanceUrlRules: next.governanceUrlRules,
    };
    for (const [k, v] of Object.entries(schemaSettings)) {
      await Promise.resolve()
        .then(() => ctx.settings.set(k, v))
        .catch(() => {});
    }
  }
  return next;
}

function readEntryField(entry: any, sealRecord: any, field: string): unknown {
  if (entry && typeof entry === 'object') {
    if (entry[field] !== undefined) return entry[field];
    if (entry.data && typeof entry.data === 'object' && entry.data[field] !== undefined) {
      return entry.data[field];
    }
  }
  if (sealRecord && typeof sealRecord === 'object' && sealRecord[field] !== undefined) {
    return sealRecord[field];
  }
  return undefined;
}

function matchesConditions(tokens: string[], entry: any, sealRecord: any): boolean {
  for (const cond of tokens) {
    const eqIdx = cond.indexOf('!=');
    if (eqIdx > 0) {
      const k = cond.slice(0, eqIdx);
      const expected = cond.slice(eqIdx + 2);
      const actual = String(readEntryField(entry, sealRecord, k) ?? '').trim();
      if (actual === expected) return false;
      continue;
    }
    const assignIdx = cond.indexOf('=');
    if (assignIdx > 0) {
      const k = cond.slice(0, assignIdx);
      const expected = cond.slice(assignIdx + 1);
      const actual = String(readEntryField(entry, sealRecord, k) ?? '').trim();
      if (actual !== expected) return false;
      continue;
    }
    if (cond.startsWith('!') && cond.length > 1) {
      const actual = readEntryField(entry, sealRecord, cond.slice(1));
      if (actual !== undefined && actual !== null && actual !== '' && actual !== false) return false;
      continue;
    }
    const actual = readEntryField(entry, sealRecord, cond);
    if (actual === undefined || actual === null || actual === '' || actual === false) return false;
  }
  return true;
}

export function resolveGovernedTargetUrl(params: {
  collection: string;
  entryId: string;
  entry?: any;
  sealRecord?: any;
  rulesText: string;
  siteUrl: string;
}): { matched: boolean; excluded: boolean; url: string | null } {
  const col = String(params.collection || 'posts').trim().toLowerCase();
  const id = String(params.entryId || '').trim();
  const slug = String(readEntryField(params.entry, params.sealRecord, 'slug') || id).trim();
  const locale = String(readEntryField(params.entry, params.sealRecord, 'locale') || 'en').trim();
  const siteBase = normalizeSiteUrl(params.siteUrl);

  const lines = String(params.rulesText || DEFAULT_GOVERNANCE_URL_RULES).split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 3) continue;
    const [ruleCol, ruleLocale, pattern, ...conds] = parts;
    if (ruleCol !== '*' && ruleCol.toLowerCase() !== col) continue;
    if (ruleLocale !== '*' && ruleLocale.toLowerCase() !== locale.toLowerCase()) continue;
    if (!matchesConditions(conds, params.entry, params.sealRecord)) continue;
    if (pattern === '-') return { matched: true, excluded: true, url: null };
    const pathResolved = pattern
      .replace(/\{slug\}/g, encodeURIComponent(slug))
      .replace(/\{id\}/g, encodeURIComponent(id))
      .replace(/\{locale\}/g, encodeURIComponent(locale));
    const normalizedPath = pathResolved.startsWith('/') ? pathResolved : `/${pathResolved}`;
    return { matched: true, excluded: false, url: `${siteBase}${normalizedPath}` };
  }

  if (col === 'sigil_claims') return { matched: true, excluded: true, url: null };
  return { matched: false, excluded: false, url: `${siteBase}/${col}/${encodeURIComponent(slug)}` };
}

export async function dispatchGovernanceSubmission(
  ctx: any,
  params: {
    eventType: GovernancePingEventType;
    collection: string;
    entryId: string;
    entry?: any;
    sealRecord?: any;
    digest?: string | null;
  },
) {
  const col = String(params.collection || 'posts').trim().toLowerCase();
  const entryId = String(params.entryId || '').trim();
  if (!entryId) return { ok: false, skipped: true, reason: 'MISSING_ENTRY_ID' };

  const pushSettings = await readPushSettings(ctx);
  if (pushSettings.pushCollections.length > 0 && !pushSettings.pushCollections.includes(col)) {
    return { ok: true, skipped: true, reason: 'COLLECTION_NOT_SELECTED' };
  }

  const resolved = resolveGovernedTargetUrl({
    collection: col,
    entryId,
    entry: params.entry,
    sealRecord: params.sealRecord,
    rulesText: pushSettings.governanceUrlRules,
    siteUrl: pushSettings.siteUrl,
  });
  if (resolved.excluded || !resolved.url) {
    return { ok: true, skipped: true, reason: 'EXCLUDED_BY_RULE' };
  }

  const nowIso = new Date().toISOString();
  const digest =
    params.eventType === 'UPSERT_GUARDED' && params.entry
      ? await computeActaContentDigestV1(params.entry)
      : params.digest ||
        params.sealRecord?.approvedDigest ||
        (params.entry ? await computeActaContentDigestV1(params.entry) : await sha256HexWebCrypto(`${col}:${entryId}:${nowIso}`));
  const state = params.sealRecord ? summarizeRecordState(params.sealRecord, nowIso) : params.eventType;
  const siteHost = new URL(pushSettings.siteUrl).host;
  const payload = {
    schema: 'acta_governance_ping.v1',
    host: siteHost,
    key: pushSettings.domainVerificationKey,
    keyLocation: `${pushSettings.siteUrl}/${pushSettings.domainVerificationKey}.txt`,
    eventType: params.eventType,
    collection: col,
    entryId,
    url: resolved.url,
    contentDigestSha256: digest,
    sealId: params.sealRecord?.sealId || null,
    state,
    occurredAt: nowIso,
  };

  const settings = await readPluginSettings(ctx);
  const canPushRemote =
    pushSettings.submitGovernancePings &&
    pushSettings.clearinghouseEndpoint !== 'local' &&
    Boolean(settings.roomLicenseKey) &&
    typeof ctx?.http?.fetch === 'function';

  let status: 'LOCAL_ONLY' | 'ATTESTED' | 'FAILED' = 'LOCAL_ONLY';
  let httpStatus = 0;
  let receiptId: string | null = null;
  let errorMsg: string | null = null;

  if (canPushRemote) {
    try {
      const res = await ctx.http.fetch(pushSettings.clearinghouseEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.roomLicenseKey}`,
          'X-VOS-Room-Key': settings.roomLicenseKey,
          'X-VOS-Domain-Key': pushSettings.domainVerificationKey,
        },
        body: canonicalJcs(payload),
      });
      httpStatus = Number(res?.status || 0);
      const rawJson = await res?.json?.().catch(() => null);
      const body = rawJson?.data && typeof rawJson.data === 'object' ? rawJson.data : rawJson;
      if (res?.ok && body?.ok === true) {
        status = 'ATTESTED';
        receiptId = typeof body?.receiptId === 'string' ? body.receiptId : `rcpt_${digest.slice(0, 12)}`;
      } else {
        status = 'FAILED';
        httpStatus = Number(body?.statusCode || httpStatus || 500);
        errorMsg = String(body?.error || `HTTP_${httpStatus || 500}`);
      }
    } catch (err) {
      status = 'FAILED';
      httpStatus = 0;
      errorMsg = err instanceof Error ? err.message.slice(0, 120) : 'NETWORK_ERROR';
    }
  } else {
    receiptId = `local_${digest.slice(0, 12)}`;
  }

  const subKey = `${Date.now()}_${col}_${entryId}_${digest.slice(0, 6)}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
  const record = {
    id: subKey,
    collection: col,
    entryId,
    url: resolved.url,
    eventType: params.eventType,
    contentDigestSha256: digest,
    status,
    httpStatus,
    receiptId,
    error: errorMsg,
    submittedAt: nowIso,
  };
  await getSubmissionsStore(ctx).put(subKey, record);
  return { ok: status !== 'FAILED', status, httpStatus, receiptId, url: resolved.url };
}

export async function handleResubmitAllGoverned(ctx: any, user: any) {
  if (!isStewardActor(user)) {
    return { ok: false, count: 0, message: 'Role 50 Steward required for bulk governed resubmission.' };
  }
  const records = await getSealsStore(ctx).listAll(50);
  const nowIso = new Date().toISOString();
  let dispatched = 0;
  let failed = 0;
  for (const rec of records) {
    if (!rec?.collection || !rec?.entryId) continue;
    const eff = summarizeRecordState(rec, nowIso);
    if (eff === 'PENDING_APPROVAL' || eff === 'UNVERIFIED') continue;
    const eventType: GovernancePingEventType =
      eff === 'VOIDED_ON_DRIFT'
        ? 'VOIDED_ON_DRIFT'
        : eff === 'EXPIRED_UNPUBLISHED'
          ? 'EXPIRED_UNPUBLISHED'
          : 'UPSERT_GUARDED';
    const liveEntry = ctx?.content?.get ? await ctx.content.get(rec.collection, rec.entryId).catch(() => null) : null;
    if (liveEntry && liveEntry.status && liveEntry.status !== 'published' && eventType === 'UPSERT_GUARDED') {
      continue;
    }
    const res = await dispatchGovernanceSubmission(ctx, {
      eventType,
      collection: rec.collection,
      entryId: rec.entryId,
      entry: liveEntry || { id: rec.entryId, title: rec.title, vos_notary_status: eff },
      sealRecord: rec,
      digest: rec.approvedDigest || null,
    });
    if (!res.skipped) {
      if (res.ok) dispatched += 1;
      else failed += 1;
    }
  }
  return {
    ok: failed === 0,
    count: dispatched,
    failed,
    message: `Processed ${dispatched + failed} governed entries (${dispatched} ok, ${failed} failed).`,
  };
}
