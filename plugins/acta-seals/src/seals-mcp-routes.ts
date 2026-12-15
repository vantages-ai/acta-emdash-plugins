/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-mcp-routes.ts
 * STAGE-SEN-596A (`GAP-596-05`): Extracted MCP route handlers for `@vantages/acta-seals`
 * so `seals-routes.ts` stays <= 550 LOC while preserving identical Role 20/40/50 RBAC
 * and four-eyes CAS gating. Pure Web Standards, zero `node:*` imports, pure 7-bit ASCII.
 */

import {
  PLUGIN_ID,
  addDaysIso,
  canonicalJcs,
  computeActaContentDigestV1,
  extractEmskTokenFromHeaders,
  getActorId,
  getSealsStore,
  isStewardActor,
  normalizeRouteArgs,
  readPluginSettings,
  resolveEntryAuthorId,
  sha256HexWebCrypto,
  summarizeRecordState,
} from './seals-helpers.js';
import { requestNotarialSealBounded } from './seals-editor-guard.js';
import { getSubmissionsStore } from './seals-submissions.js';

export async function handleMcpDocketRoute(arg1: any, arg2: any) {
  const { ctx, input } = normalizeRouteArgs(arg1, arg2);
  const settings = await readPluginSettings(ctx);
  const store = getSealsStore(ctx);
  const nowIso = new Date().toISOString();
  const limitRaw = Number(input?.limit ?? 25);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, Math.round(limitRaw))) : 25;
  const filterCol = typeof input?.collection === 'string' ? input.collection.trim().toLowerCase() : '';
  const filterState = typeof input?.state === 'string' ? input.state.trim().toUpperCase() : '';

  const allRecords = await store.listAll(200);
  const counts = { total: 0, pendingApproval: 0, approvedGuarded: 0, sealedActive: 0, voidedOrOverdue: 0 };
  const matched: Array<Record<string, unknown>> = [];

  for (const rec of allRecords) {
    const eff = summarizeRecordState(rec, nowIso);
    counts.total += 1;
    if (eff === 'PENDING_APPROVAL' || rec?.approvalRequested === true) counts.pendingApproval += 1;
    if (eff === 'APPROVED_GUARDED' || eff === 'SEALED_ACTIVE') counts.approvedGuarded += 1;
    if (eff === 'SEALED_ACTIVE') counts.sealedActive += 1;
    if (eff === 'VOIDED_ON_DRIFT' || eff === 'REVIEW_OVERDUE' || eff === 'EXPIRED_DUE') counts.voidedOrOverdue += 1;

    if (filterCol && String(rec?.collection || '').toLowerCase() !== filterCol) continue;
    if (filterState && eff !== filterState && !(filterState === 'PENDING_APPROVAL' && rec?.approvalRequested === true)) {
      continue;
    }
    if (matched.length < limit) {
      matched.push({
        collection: rec?.collection || 'posts',
        entryId: rec?.entryId || null,
        title: rec?.title || rec?.entryId || null,
        state: eff,
        draftAhead: Boolean(rec?.draftAhead),
        due: rec?.due || null,
        expiresAt: rec?.expiresAt || null,
        sealId: rec?.sealId || null,
      });
    }
  }
  return {
    ok: true,
    pluginId: PLUGIN_ID,
    gateMode: settings.gateMode,
    watchedCollections: settings.watchedCollections,
    counts,
    items: matched,
  };
}

export async function handleMcpSubmitApprovalRoute(arg1: any, arg2: any) {
  const { ctx, input, user } = normalizeRouteArgs(arg1, arg2);
  const col = String(input?.collection || '').trim().toLowerCase();
  const entryId = String(input?.entryId || '').trim();
  if (!/^[a-z][a-z0-9_]*$/.test(col) || !entryId) {
    return { ok: false, statusCode: 400, error: 'COLLECTION_AND_ENTRY_ID_REQUIRED' };
  }
  const key = `${col}:${entryId}`;
  const settings = await readPluginSettings(ctx);
  const store = getSealsStore(ctx);
  const nowIso = new Date().toISOString();
  const actorId = getActorId(user);
  const actorRole = Number(user?.roleLevel ?? user?.role ?? 20);
  const entry = ctx?.content?.get ? await ctx.content.get(col, entryId).catch(() => null) : null;
  if (ctx?.content?.get && !entry) {
    return { ok: false, statusCode: 404, error: 'ENTRY_NOT_FOUND' };
  }
  const entryAuthorId = resolveEntryAuthorId(entry);
  if (!isStewardActor(user) && actorRole < 30 && entryAuthorId && entryAuthorId !== actorId) {
    return { ok: false, statusCode: 403, error: 'FORBIDDEN_NOT_ENTRY_OWNER' };
  }
  let draftEntry = entry;
  if (entry?.draftRevisionId && ctx?.content?.getRevision) {
    const rev = await ctx.content.getRevision(col, entryId, entry.draftRevisionId).catch(() => null);
    if (rev) draftEntry = rev;
  }
  const requestedDigest = draftEntry ? await computeActaContentDigestV1(draftEntry) : null;
  const versioned = await store.getVersioned(key);
  const existing = versioned?.value || null;
  const preserveApprovedState =
    existing &&
    (existing.state === 'SEALED_ACTIVE' || existing.state === 'APPROVED_GUARDED') &&
    Boolean(existing.approvedDigest);
  const nextState = preserveApprovedState ? String(existing.state) : 'PENDING_APPROVAL';
  const draftAhead = preserveApprovedState
    ? Boolean(requestedDigest && requestedDigest !== existing.approvedDigest)
    : Boolean(existing?.draftAhead);
  const dueVal = String(input?.due || addDaysIso(nowIso, settings.reviewIntervalDays)).trim();
  const expVal = String(input?.expiresAt || '').trim();
  const nextRec = {
    ...(existing || {}),
    collection: col,
    entryId,
    title: String(entry?.title || draftEntry?.title || entryId),
    requester: actorId,
    requestedDigest,
    due: dueVal.length === 10 ? `${dueVal}T00:00:00.000Z` : dueVal,
    expiresAt: expVal ? (expVal.length === 10 ? `${expVal}T00:00:00.000Z` : expVal) : null,
    active: Boolean(expVal),
    note: String(input?.note || '').slice(0, 500),
    approvalRequested: true,
    draftAhead,
    state: nextState,
    updatedAt: nowIso,
  };
  const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
  if (!cas.applied) {
    return { ok: false, statusCode: 409, error: 'CAS_CONFLICT_RETRY_REQUIRED' };
  }
  return {
    ok: true,
    key,
    state: nextState,
    draftAhead,
    requestedDigest,
    requester: actorId,
  };
}

export async function handleMcpRequestSealRoute(arg1: any, arg2: any) {
  const { ctx, input, user } = normalizeRouteArgs(arg1, arg2);
  const col = String(input?.collection || '').trim().toLowerCase();
  const entryId = String(input?.entryId || '').trim();
  const approverName = String(input?.approverName || '').trim();
  const approverEmail = String(input?.approverEmail || '').trim().toLowerCase();
  const art14Accepted = input?.art14AffidavitAccepted === true;
  if (!/^[a-z][a-z0-9_]*$/.test(col) || !entryId || !approverName || !approverEmail.includes('@') || !art14Accepted) {
    return { ok: false, statusCode: 422, error: 'ART14_APPROVER_FIELDS_REQUIRED' };
  }
  const callerEmail = String(user?.email || '').trim().toLowerCase();
  if (!user || !isReviewerOrStewardActor(user) || !callerEmail) {
    return { ok: false, statusCode: 403, error: 'REVIEWER_OR_STEWARD_IDENTITY_REQUIRED' };
  }
  if (!isStewardActor(user) && approverEmail !== callerEmail) {
    return { ok: false, statusCode: 403, error: 'APPROVER_IDENTITY_MISMATCH' };
  }
  const settings = await readPluginSettings(ctx);
  if (!settings.roomLicenseKey) {
    return { ok: false, statusCode: 402, error: 'ROOM_LICENSE_KEY_REQUIRED' };
  }
  const key = `${col}:${entryId}`;
  const store = getSealsStore(ctx);
  const versioned = await store.getVersioned(key);
  const record = versioned?.value;
  if (!record?.approvedDigest) {
    return { ok: false, statusCode: 409, error: 'APPROVED_DIGEST_REQUIRED_BEFORE_SEAL' };
  }
  const actorId = getActorId(user);
  const entry = ctx?.content?.get ? await ctx.content.get(col, entryId).catch(() => null) : null;
  const entryAuthorId = resolveEntryAuthorId(entry);
  const requesterId = String(record?.requester || '').trim().toLowerCase();
  if (!isStewardActor(user) && ((requesterId && requesterId === actorId) || (entryAuthorId && entryAuthorId === actorId))) {
    return { ok: false, statusCode: 403, error: 'FOUR_EYES_SEPARATE_REVIEWER_REQUIRED' };
  }
  const sealRes = await requestNotarialSealBounded({
    ctx,
    collection: col,
    entryId,
    title: String(record.title || entryId),
    record,
    roomLicenseKey: settings.roomLicenseKey,
    approverName,
    approverEmail,
  });
  if (!sealRes.ok) {
    return { ok: false, statusCode: sealRes.statusCode, error: sealRes.error };
  }
  if (sealRes.idempotent) {
    return { ok: true, key, requestId: sealRes.requestId, state: 'SEAL_REQUESTED' };
  }
  const nowIso = new Date().toISOString();
  const nextRec = {
    ...record,
    appId: sealRes.appId,
    requestId: sealRes.requestId,
    state: 'SEAL_REQUESTED',
    lastPolledAt: nowIso,
    updatedAt: nowIso,
  };
  const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
  if (!cas.applied) {
    return { ok: false, statusCode: 409, error: 'CAS_CONFLICT_RETRY_REQUIRED' };
  }
  return {
    ok: true,
    key,
    requestId: sealRes.requestId,
    state: 'SEAL_REQUESTED',
  };
}

export async function handleHealthRoute(arg1: any, arg2: any) {
  const { ctx, req, user } = normalizeRouteArgs(arg1, arg2);
  const base = {
    ok: true,
    pluginId: PLUGIN_ID,
    slug: 'acta-seals',
    version: '1.10.4',
    publisherDid: 'did:web:vantages.app',
    maxAstNodesCap: 1000,
  };
  const url = new URL(String(req?.url || 'https://vantages.app/health'));
  if (url.searchParams.get('deep') !== '1') return base;
  if (!isStewardActor(user)) {
    return {
      ...base,
      deep: {
        authorized: false,
        reason: 'Role 50 Steward session required for deep health probes.',
      },
    };
  }
  const probes: Record<string, unknown> = {};
  try {
    const store = getSealsStore(ctx);
    const hasListAll = typeof store?.listAll === 'function';
    const hasQuery = typeof store?.query === 'function';
    const listed = hasListAll ? await store.listAll(1) : hasQuery ? await store.query({ limit: 1 }) : null;
    probes.storage = {
      ok: Boolean(store && (hasListAll || hasQuery)),
      sampleCount: Array.isArray(listed) ? listed.length : Array.isArray(listed?.items) ? listed.items.length : 0,
    };
  } catch (err) {
    probes.storage = { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  try {
    const settings = await readPluginSettings(ctx);
    probes.settings = { ok: true, gateMode: settings.gateMode, reviewIntervalDays: settings.reviewIntervalDays };
  } catch (err) {
    probes.settings = { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  try {
    const cols = typeof ctx?.schema?.listCollections === 'function' ? await ctx.schema.listCollections() : [];
    probes.schema = { ok: typeof ctx?.schema?.listCollections === 'function', collectionCount: Array.isArray(cols) ? cols.length : 0 };
  } catch (err) {
    probes.schema = { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  const allOk = Object.values(probes).every((p: any) => p?.ok === true);
  return { ...base, ok: allOk, deep: { authorized: true, probes } };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export async function handlePingIntakeRoute(arg1: any, arg2: any) {
  const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
  const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : '')).toUpperCase();
  if (method !== 'POST') {
    return { ok: false, statusCode: 405, error: 'METHOD_NOT_ALLOWED', creditsDebited: 0 };
  }
  const token = extractEmskTokenFromHeaders(req, routeCtx);
  if (!/^emsk_(?:room|cha|ent)_/i.test(token)) {
    return { ok: false, statusCode: 401, error: 'PING_INTAKE_EMSK_AUTH_REQUIRED', creditsDebited: 0 };
  }
  let ver: { ok: boolean; statusCode?: number; error?: string };
  if (ctx?.clearinghouse?.verifyEmskToken) {
    ver = await ctx.clearinghouse.verifyEmskToken(token);
  } else {
    const configuredKey = (await readPluginSettings(ctx)).roomLicenseKey;
    if (!configuredKey) {
      ver = { ok: false, statusCode: 503, error: 'CLEARINGHOUSE_D1_UNAVAILABLE' };
    } else if (timingSafeStringEqual(token, configuredKey)) {
      ver = { ok: true, statusCode: 200 };
    } else {
      ver = { ok: false, statusCode: 403, error: 'INVALID_OR_REVOKED_EMSK_TOKEN' };
    }
  }
  if (!ver.ok) {
    return { ok: false, statusCode: ver.statusCode || 403, error: ver.error || 'INVALID_EMSK_TOKEN', creditsDebited: 0 };
  }
  const body =
    input && typeof input === 'object'
      ? input
      : typeof req?.json === 'function'
        ? await req.json().catch(() => ({}))
        : {};
  const eventType = String(body?.eventType || '').trim().toUpperCase();
  const collection = String(body?.collection || '').trim().toLowerCase();
  const entryId = String(body?.entryId || '').trim();
  const digest = String(body?.contentDigestSha256 || '').trim().toLowerCase();
  const allowedEvents = new Set([
    'UPSERT_GUARDED',
    'UNPUBLISHED_WITHDRAWN',
    'DELETED_TOMBSTONE',
    'VOIDED_ON_DRIFT',
    'EXPIRED_UNPUBLISHED',
  ]);
  if (!allowedEvents.has(eventType) || !collection || !entryId || !/^[a-f0-9]{16,64}$/.test(digest)) {
    return { ok: false, statusCode: 400, error: 'INVALID_GOVERNANCE_PING_PAYLOAD', creditsDebited: 0 };
  }
  const receivedAt = new Date().toISOString();
  const canonicalHash = await sha256HexWebCrypto(
    canonicalJcs({
      schema: 'acta_governance_ping_receipt.v1',
      pluginId: PLUGIN_ID,
      eventType,
      collection,
      entryId,
      contentDigestSha256: digest,
      url: body?.url || null,
      receivedAt,
    }),
  );
  const receiptId = `ping_${canonicalHash.slice(0, 16)}`;
  await getSubmissionsStore(ctx).put(`intake_${Date.now()}_${collection}_${entryId}`, {
    id: receiptId,
    collection,
    entryId,
    url: String(body?.url || `/${collection}/${entryId}`),
    eventType,
    contentDigestSha256: digest,
    status: 'ATTESTED',
    httpStatus: 200,
    receiptId,
    submittedAt: receivedAt,
  });
  return {
    ok: true,
    statusCode: 200,
    pluginId: PLUGIN_ID,
    receiptId,
    canonicalHash,
    eventType,
    creditsDebited: 0,
  };
}
