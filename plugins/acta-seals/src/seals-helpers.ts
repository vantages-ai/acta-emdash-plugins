/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-helpers.ts
 * STAGE-SEN-579 (`REC-CP-01`): Canonical TypeScript helpers for @vantages/acta-seals v1.9.0.
 * Pure Web Crypto (`crypto.subtle`), zero `node:*` imports, pure 7-bit ASCII.
 */

export const PLUGIN_ID = 'r_wrlaqngqttpwu6wv';
export const MAX_ROWS = 12;
export const WATCHED_COLLECTIONS_DEFAULT = '';
export const ACTA_SEALS_CRON_TASK_NAME = 'acta_seals_hourly_sweep';
export const ACTA_SEALS_CRON_SCHEDULE = '17 * * * *';

const VOLATILE_DIGEST_KEYS = new Set([
  'id',
  'collection',
  'slug',
  'status',
  'version',
  'revision',
  '_rev',
  'authorId',
  'author_id',
  'createdBy',
  'created_by',
  'editedBy',
  'edited_by',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'scheduledAt',
  'deletedAt',
  'liveRevisionId',
  'draftRevisionId',
  'publishedRevisionId',
  'created_at',
  'updated_at',
  'published_at',
  'scheduled_at',
  'deleted_at',
  'live_revision_id',
  'draft_revision_id',
  'published_revision_id',
  'locale',
  'translationGroupId',
  'translation_group_id',
  'kind',
]);

export async function sha256HexWebCrypto(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function canonicalJcs(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJcs).join(',') + ']';
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJcs(rec[k])).join(',') + '}';
}

function normalizeDigestFieldValue(key: string, val: unknown): unknown {
  if (key === 'content' && typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return val;
      }
    }
  }
  return val;
}

function stripVolatileFieldsForDigest(entryOrData: unknown): unknown {
  if (!entryOrData || typeof entryOrData !== 'object' || Array.isArray(entryOrData)) {
    return entryOrData ?? null;
  }
  const src = entryOrData as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  if (src.data && typeof src.data === 'object' && !Array.isArray(src.data)) {
    for (const [dk, dv] of Object.entries(src.data as Record<string, unknown>)) {
      if (dk.startsWith('_') || VOLATILE_DIGEST_KEYS.has(dk)) continue;
      clean[dk] = normalizeDigestFieldValue(dk, dv);
    }
    return clean;
  }
  for (const [key, val] of Object.entries(src)) {
    if (key === 'data' || key.startsWith('_') || VOLATILE_DIGEST_KEYS.has(key)) continue;
    clean[key] = normalizeDigestFieldValue(key, val);
  }
  return clean;
}

export function clampRejectionReason(rawReason: string): string {
  const ascii = String(rawReason || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = ascii || 'Acta Gate: publish blocked pending human review.';
  return safe.length > 500 ? safe.slice(0, 500) : safe;
}

export async function computeActaContentDigestV1(entryOrData: unknown): Promise<string> {
  const payload = {
    schema: 'acta.content_digest.v1',
    body: stripVolatileFieldsForDigest(entryOrData),
  };
  return sha256HexWebCrypto(canonicalJcs(payload));
}

export function clampX402Caps(input: Record<string, unknown> | null | undefined) {
  const rawTx = Number(input?.x402MaxPerTxUsd ?? 50);
  const rawHr = Number(input?.x402MaxPerHourUsd ?? 250);
  const perTxUsd = Number.isFinite(rawTx) ? Math.min(50, Math.max(1, Math.round(rawTx * 100) / 100)) : 50;
  const perHourUsd = Number.isFinite(rawHr) ? Math.min(250, Math.max(perTxUsd, Math.round(rawHr * 100) / 100)) : 250;
  return { perTxUsd, perHourUsd };
}

export function normalizeRouteArgs(arg1: any, arg2: any) {
  if (arg2 && (arg1?.input !== undefined || arg1?.ui !== undefined || arg1?.user !== undefined || arg1?.request)) {
    return {
      req: arg1.request || null,
      routeCtx: arg1,
      ctx: arg2,
      input: arg1.input && typeof arg1.input === 'object' && !Array.isArray(arg1.input) ? arg1.input : null,
      ui: arg1.ui && typeof arg1.ui === 'object' && !Array.isArray(arg1.ui) ? arg1.ui : null,
      user: arg1.user && typeof arg1.user === 'object' && !Array.isArray(arg1.user) ? arg1.user : null,
    };
  }
  return {
    req: arg1 || null,
    routeCtx: null,
    ctx: arg2 || {},
    input: arg2?.input && typeof arg2.input === 'object' && !Array.isArray(arg2.input) ? arg2.input : null,
    ui: arg2?.ui && typeof arg2.ui === 'object' && !Array.isArray(arg2.ui) ? arg2.ui : null,
    user: arg2?.user && typeof arg2.user === 'object' && !Array.isArray(arg2.user) ? arg2.user : arg2?.actor || null,
  };
}

export function readHeaderValue(req: any, routeCtx: any, headerName: string): string {
  const target = headerName.toLowerCase();
  const sources = [req?.headers, routeCtx?.request?.headers];
  for (const h of sources) {
    if (!h) continue;
    if (typeof h.get === 'function') {
      const val = h.get(headerName) ?? h.get(target);
      if (typeof val === 'string' && val.trim()) return val.trim();
    } else if (typeof h === 'object') {
      for (const [k, v] of Object.entries(h)) {
        if (k.toLowerCase() === target && typeof v === 'string' && v.trim()) {
          return v.trim();
        }
      }
    }
  }
  return '';
}

export function extractEmskTokenFromHeaders(req: any, routeCtx: any): string {
  const auth = readHeaderValue(req, routeCtx, 'Authorization');
  if (/^\s*Bearer\s+/i.test(auth)) {
    return auth.replace(/^\s*Bearer\s+/i, '').trim();
  }
  const roomKey = readHeaderValue(req, routeCtx, 'X-VOS-Room-Key');
  return roomKey ? roomKey.trim() : '';
}

export function normalizeSubroute(req: any, fallback: string): string {
  const url = new URL(req?.url || 'https://vantages.app/admin');
  const seg = url.pathname.split('/').filter(Boolean).pop() || fallback;
  return seg.toLowerCase();
}

export function parseWatchedCollections(raw: unknown): string[] {
  const cleanRaw = String(raw ?? '').trim();
  if (!cleanRaw || cleanRaw === '*' || cleanRaw.toLowerCase() === 'auto') {
    return [];
  }
  return cleanRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function resolveWatchedCollections(
  ctx: any,
  configuredRaw: unknown,
): Promise<{ collections: string[]; source: 'configured' | 'schema:read' | 'fallback' }> {
  const configured = parseWatchedCollections(configuredRaw);
  if (configured.length > 0) {
    return { collections: configured, source: 'configured' };
  }
  try {
    if (typeof ctx?.schema?.listCollections === 'function') {
      const cols = await ctx.schema.listCollections();
      if (Array.isArray(cols) && cols.length > 0) {
        const slugs = cols
          .map((c: any) => (typeof c === 'string' ? c : String(c?.slug || c?.name || '')).trim().toLowerCase())
          .filter(Boolean);
        if (slugs.length > 0) {
          return { collections: Array.from(new Set(slugs)), source: 'schema:read' };
        }
      }
    }
  } catch {
    // Fallback to baseline collections when schema:read is unavailable in offline test harness
  }
  return { collections: ['posts', 'pages', 'sigil_claims', 'ec_sigil_claims'], source: 'fallback' };
}

export function getSealsStore(ctx: any) {
  const nativeStore = ctx?.storage?.seals;
  if (nativeStore && typeof nativeStore.get === 'function') {
    return {
      async get(key: string) {
        return nativeStore.get(key);
      },
      async getVersioned(key: string) {
        if (typeof nativeStore.getVersioned === 'function') return nativeStore.getVersioned(key);
        const val = await nativeStore.get(key);
        return val ? { value: val, revision: val._rev || '1' } : null;
      },
      async put(key: string, data: Record<string, unknown>) {
        return nativeStore.put(key, data);
      },
      async compareAndSet(key: string, expectedRevision: string | null, data: Record<string, unknown>) {
        if (typeof nativeStore.compareAndSet === 'function') {
          return nativeStore.compareAndSet(key, expectedRevision, data);
        }
        const cur = await nativeStore.get(key);
        const curRev = cur ? cur._rev || '1' : null;
        if (curRev !== expectedRevision) return { applied: false };
        const nextRev = String(Number(curRev || 0) + 1);
        await nativeStore.put(key, { ...data, _rev: nextRev });
        return { applied: true, revision: nextRev };
      },
      async listAll(limit = 100) {
        if (typeof nativeStore.query === 'function') {
          const res = await nativeStore.query({ limit });
          return Array.isArray(res?.items) ? res.items.map((it: any) => it?.data || it) : [];
        }
        return [];
      },
    };
  }
  const col = typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection('seals') : null;
  if (!col) {
    return {
      get: async () => null,
      getVersioned: async () => null,
      put: async () => {},
      compareAndSet: async () => ({ applied: false }),
      listAll: async () => [],
    };
  }
  return {
    get: async (key: string) => col.get(key),
    getVersioned: async (key: string) => {
      const val = await col.get(key);
      return val ? { value: val, revision: String(val._rev || '1') } : null;
    },
    put: async (key: string, data: Record<string, unknown>) => col.set(key, data),
    compareAndSet: async (key: string, expectedRevision: string | null, data: Record<string, unknown>) => {
      const cur = await col.get(key);
      const curRev = cur ? String(cur._rev || '1') : null;
      if (curRev !== expectedRevision) return { applied: false };
      const nextRev = String(Number(curRev || 0) + 1);
      await col.set(key, { ...data, _rev: nextRev });
      return { applied: true, revision: nextRev };
    },
    listAll: async (limit = 100) => {
      if (typeof col.list !== 'function') return [];
      const rows = await col.list({ limit });
      return Array.isArray(rows) ? rows : [];
    },
  };
}

export async function readPluginSettings(ctx: any) {
  const settingsApi = ctx?.settings;
  const colStore =
    typeof ctx?.storage?.collection === 'function'
      ? ctx.storage.collection('seals_settings')
      : ctx?.storage?.seals_settings && typeof ctx.storage.seals_settings.get === 'function'
        ? ctx.storage.seals_settings
        : null;
  const legacy =
    colStore && typeof colStore.get === 'function'
      ? await Promise.resolve()
          .then(() => colStore.get('active_config'))
          .catch(() => null)
      : null;
  const getVal = async (k: string, fallback: unknown) => {
    if (settingsApi && typeof settingsApi.get === 'function') {
      const v = await Promise.resolve()
        .then(() => settingsApi.get(k))
        .catch(() => undefined);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return legacy && legacy[k] !== undefined ? legacy[k] : fallback;
  };
  const rawGateMode = await getVal('gateMode', 'enforce');
  const gateMode = String(rawGateMode).toLowerCase() === 'observe' ? 'observe' : 'enforce';
  const resolvedWatched = await resolveWatchedCollections(
    ctx,
    await getVal('watchedCollections', WATCHED_COLLECTIONS_DEFAULT),
  );
  const watchedCollections = resolvedWatched.collections;
  const watchedSource = resolvedWatched.source;
  const rawDays = Number(await getVal('reviewIntervalDays', 90));
  const reviewIntervalDays = Number.isFinite(rawDays) ? Math.min(3650, Math.max(1, Math.round(rawDays))) : 90;
  const autoExpireToDraft = (await getVal('autoExpireToDraft', false)) === true;
  const roomLicenseKey = String(await getVal('roomLicenseKey', legacy?.roomLicenseKey || '')).trim();
  const rawClientMode = String(await getVal('clientAttestationMode', 'advisory')).trim().toLowerCase();
  const clientAttestationMode: 'off' | 'advisory' | 'enforce_for_tenant_claims' =
    rawClientMode === 'off' || rawClientMode === 'enforce_for_tenant_claims' ? rawClientMode : 'advisory';
  return {
    gateMode,
    watchedCollections,
    watchedSource,
    reviewIntervalDays,
    autoExpireToDraft,
    roomLicenseKey,
    clientAttestationMode,
  };
}

export function addDaysIso(fromIso: string, days: number): string {
  const ms = Date.parse(fromIso || new Date().toISOString()) || Date.now();
  return new Date(ms + days * 86_400_000).toISOString();
}

export function resolveActorRoleLevel(user: any): number {
  if (!user) return 0;
  if (user.isSteward === true) return 50;
  const rawRole = String(user.role || '').trim().toLowerCase();
  const roleMap: Record<string, number> = {
    admin: 50,
    editor: 40,
    author: 30,
    contributor: 20,
    subscriber: 10,
  };
  const explicit = Number(user.roleLevel ?? user.role);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  return roleMap[rawRole] ?? 0;
}

export function isClientLeadActor(user: any): boolean {
  if (!user) return false;
  if (String(user.role || '').trim().toLowerCase() === 'author') return true;
  return resolveActorRoleLevel(user) === 30;
}

export function isStewardActor(user: any): boolean {
  if (!user) return false;
  if (user.isSteward === true || user.role === 'admin') return true;
  const rl = Number(user.roleLevel ?? user.role ?? 0);
  return Number.isFinite(rl) && rl >= 50;
}

export function isReviewerOrStewardActor(user: any): boolean {
  if (isStewardActor(user)) return true;
  if (!user) return false;
  if (String(user.role || '').toLowerCase() === 'editor') return true;
  const rl = Number(user.roleLevel ?? user.role ?? 0);
  return Number.isFinite(rl) && rl >= 40;
}

export function getActorId(user: any): string {
  return String(user?.id || user?.email || 'anonymous').trim().toLowerCase();
}

export function resolveEntryAuthorId(entry: any): string {
  return String(entry?.authorId || entry?.author_id || entry?.createdBy || '').trim().toLowerCase();
}

export function isValidInteraction(input: unknown): boolean {
  if (input === null || input === undefined) return true;
  if (typeof input !== 'object' || Array.isArray(input)) return false;
  const t = (input as Record<string, unknown>).type;
  return t === undefined || t === 'page_load' || t === 'panel_load' || t === 'block_action' || t === 'form_submit';
}

export function summarizeRecordState(rec: any, nowIso: string): string {
  const raw = String(rec?.state || 'UNVERIFIED').toUpperCase();
  if (raw === 'VOIDED_ON_DRIFT') return 'VOIDED_ON_DRIFT';
  if (raw === 'SEALED_ACTIVE') return 'SEALED_ACTIVE';
  if (raw === 'SEAL_REQUESTED') return 'SEAL_REQUESTED';
  if (raw === 'CLIENT_ATTESTED') return 'CLIENT_ATTESTED';
  if (raw === 'EXPIRED_UNPUBLISHED' || raw === 'EXPIRED_DUE') return raw;
  if (rec?.active && rec?.expiresAt && rec.expiresAt <= nowIso) return 'EXPIRED_DUE';
  if (rec?.due && rec.due <= nowIso) return 'REVIEW_OVERDUE';
  if (rec?.clientAttestedDigest && !rec?.approvedDigest) return 'CLIENT_ATTESTED';
  return raw;
}

export function normalizePagePath(rawPage: unknown, actionId?: unknown): string {
  const act = String(actionId || '').trim().toLowerCase();
  if (act === 'tab_approvals') return '/approvals';
  if (act === 'tab_reviews') return '/reviews';
  if (act === 'tab_expiries') return '/expiries';
  if (act === 'tab_snapshots') return '/snapshots';
  if (act === 'tab_submissions' || act === 'resubmit_all_governed') return '/submissions';
  if (act === 'tab_push_settings' || act === 'save_push_settings') return '/push-settings';
  if (act === 'tab_overview') return '/seals';
  const rawStr = String(rawPage || '/seals').trim().toLowerCase();
  const qTab = rawStr.includes('tab=') ? rawStr.split('tab=')[1]?.split('&')[0] || '' : '';
  const clean = qTab || rawStr.split('?')[0];
  if (clean.endsWith('/approvals') || clean === 'approvals') return '/approvals';
  if (clean.endsWith('/reviews') || clean === 'reviews') return '/reviews';
  if (clean.endsWith('/expiries') || clean === 'expiries') return '/expiries';
  if (clean.endsWith('/snapshots') || clean === 'snapshots') return '/snapshots';
  if (clean.endsWith('/submissions') || clean === 'submissions') return '/submissions';
  if (clean.endsWith('/push-settings') || clean === 'push-settings') return '/push-settings';
  return '/seals';
}
