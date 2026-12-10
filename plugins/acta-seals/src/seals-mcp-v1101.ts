/**
 * Release 1B Actions (`send_back`, `ask_approval`, `bulk_approve_pending`) &
 * 3 New MCP Tools (`acta_seals_field_changes`, `acta_seals_send_back`, `acta_seals_approval_queue`)
 * for `@vantages/acta-seals` v1.10.1.
 * Keeps `seals-routes.ts` & `seals-helpers.ts` well under 700 LOC.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 280 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import {
  PLUGIN_ID,
  addDaysIso,
  computeActaContentDigestV1,
  getActorId,
  getSealsStore,
  isReviewerOrStewardActor,
  isStewardActor,
  normalizeRouteArgs,
  readPluginSettings,
  resolveEntryAuthorId,
  summarizeRecordState,
} from './seals-helpers.js';
import { computeFieldLevelDiff } from './seals-diff.js';

export const MCP_CHANGES_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['collection', 'entryId'],
  properties: {
    collection: { type: 'string', minLength: 1 },
    entryId: { type: 'string', minLength: 1 },
  },
} as const;

export const MCP_CHANGES_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    collection: { type: 'string' },
    entryId: { type: 'string' },
    status: { type: 'string' },
    rows: { type: 'array' },
  },
} as const;

export const MCP_SEND_BACK_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['collection', 'entryId', 'reason'],
  properties: {
    collection: { type: 'string', minLength: 1 },
    entryId: { type: 'string', minLength: 1 },
    reason: { type: 'string', minLength: 3, maxLength: 500 },
  },
} as const;

export const MCP_SEND_BACK_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    key: { type: 'string' },
    state: { type: 'string' },
    sentBackBy: { type: 'string' },
  },
} as const;

export const MCP_QUEUE_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    collection: { type: 'string' },
    limit: { type: 'integer', minimum: 1, maximum: 50, default: 25 },
  },
} as const;

export const MCP_QUEUE_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    count: { type: 'integer' },
    items: { type: 'array' },
  },
} as const;

export async function handleMcpChangesRoute(arg1: any, arg2: any) {
  const { ctx, input } = normalizeRouteArgs(arg1, arg2);
  const col = String(input?.collection || '').trim().toLowerCase();
  const entryId = String(input?.entryId || '').trim();
  if (!col || !entryId) return { ok: false, statusCode: 400, error: 'COLLECTION_AND_ENTRY_ID_REQUIRED' };
  const store = getSealsStore(ctx);
  const rec = await store.get(`${col}:${entryId}`);
  const liveEntry = ctx?.content?.get ? await ctx.content.get(col, entryId).catch(() => null) : null;
  let currentEntry = liveEntry;
  if (liveEntry?.draftRevisionId && ctx?.content?.getRevision) {
    const draftRev = await ctx.content.getRevision(col, entryId, liveEntry.draftRevisionId).catch(() => null);
    if (draftRev) currentEntry = draftRev;
  }
  const approvedRev =
    rec?.approvedRevisionId && ctx?.content?.getRevision
      ? await ctx.content.getRevision(col, entryId, rec.approvedRevisionId).catch(() => null)
      : null;
  const diff = computeFieldLevelDiff(approvedRev, currentEntry, {
    approvedRevisionId: rec?.approvedRevisionId || null,
  });
  return { ok: true, collection: col, entryId, status: diff.status, rows: diff.rows };
}

export async function handleMcpSendBackRoute(arg1: any, arg2: any) {
  const { ctx, input, user } = normalizeRouteArgs(arg1, arg2);
  if (!isReviewerOrStewardActor(user)) {
    return { ok: false, statusCode: 403, error: 'REVIEWER_ROLE_40_REQUIRED' };
  }
  const col = String(input?.collection || '').trim().toLowerCase();
  const entryId = String(input?.entryId || '').trim();
  const reason = String(input?.reason || '').trim().slice(0, 500);
  if (!col || !entryId || reason.length < 3) {
    return { ok: false, statusCode: 400, error: 'COLLECTION_ENTRY_AND_REASON_REQUIRED' };
  }
  const key = `${col}:${entryId}`;
  const store = getSealsStore(ctx);
  const versioned = await store.getVersioned(key);
  const existing = versioned?.value || { collection: col, entryId };
  const nowIso = new Date().toISOString();
  const actorId = getActorId(user);
  const nextRec = {
    ...existing,
    collection: col,
    entryId,
    state: 'CHANGES_REQUESTED',
    approvalRequested: false,
    sendBackReason: reason,
    sentBackBy: actorId,
    sentBackAt: nowIso,
    updatedAt: nowIso,
  };
  const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
  if (!cas.applied) return { ok: false, statusCode: 409, error: 'CONCURRENT_UPDATE_DETECTED' };
  return { ok: true, key, state: 'CHANGES_REQUESTED', sentBackBy: actorId };
}

export async function handleMcpQueueRoute(arg1: any, arg2: any) {
  const { ctx, input } = normalizeRouteArgs(arg1, arg2);
  const filterCol = typeof input?.collection === 'string' ? input.collection.trim().toLowerCase() : '';
  const limit = Math.min(50, Math.max(1, Number(input?.limit ?? 25) || 25));
  const store = getSealsStore(ctx);
  const all = await store.listAll(200);
  const nowIso = new Date().toISOString();
  const items = all
    .filter((r: any) => {
      if (filterCol && String(r?.collection || '').toLowerCase() !== filterCol) return false;
      const eff = summarizeRecordState(r, nowIso);
      return eff === 'PENDING_APPROVAL' || eff === 'CHANGES_REQUESTED' || Boolean(r?.draftAhead);
    })
    .slice(0, limit)
    .map((r: any) => ({
      collection: r?.collection || 'posts',
      entryId: r?.entryId || null,
      title: r?.title || r?.entryId || null,
      state: summarizeRecordState(r, nowIso),
      draftAhead: Boolean(r?.draftAhead),
      due: r?.due || null,
      sendBackReason: r?.sendBackReason || null,
    }));
  return { ok: true, count: items.length, items };
}

export async function handleRelease1BAdminAction(params: {
  ctx: any;
  input: any;
  user: any;
  nowIso: string;
}): Promise<{ handled: boolean; toast?: { type: 'success' | 'error'; message: string }; records?: any[] }> {
  const { ctx, input, user, nowIso } = params;
  if (input?.action_id !== 'bulk_approve_pending') return { handled: false };
  if (!isStewardActor(user)) {
    return { handled: true, toast: { type: 'error', message: 'Role 50 Steward required for bulk_approve_pending.' } };
  }
  const store = getSealsStore(ctx);
  const settings = await readPluginSettings(ctx);
  const records = await store.listAll(100);
  const actorId = getActorId(user);
  let approvedCount = 0;

  for (const r of records) {
    if (approvedCount >= 10) break;
    if (String(r?.state || '') !== 'PENDING_APPROVAL' && r?.approvalRequested !== true) continue;
    const col = String(r?.collection || 'posts').toLowerCase();
    const entryId = String(r?.entryId || '');
    if (!entryId) continue;
    const key = `${col}:${entryId}`;
    const versioned = await store.getVersioned(key);
    const liveEntry = ctx?.content?.get ? await ctx.content.get(col, entryId).catch(() => null) : null;
    let draftEntry = liveEntry;
    if (liveEntry?.draftRevisionId && ctx?.content?.getRevision) {
      const rev = await ctx.content.getRevision(col, entryId, liveEntry.draftRevisionId).catch(() => null);
      if (rev) draftEntry = rev;
    }
    const digest = draftEntry ? await computeActaContentDigestV1(draftEntry) : r?.requestedDigest;
    if (!digest) continue;
    const nextRec = {
      ...(versioned?.value || r),
      approvedDigest: digest,
      approvedRevisionId: liveEntry?.draftRevisionId || liveEntry?.publishedRevisionId || null,
      latestDraftDigest: digest,
      draftAhead: false,
      approvalRequested: false,
      approvedBy: actorId,
      stewardOverride: true,
      approvedAt: nowIso,
      due: r?.due || addDaysIso(nowIso, settings.reviewIntervalDays),
      state: 'APPROVED_GUARDED',
      updatedAt: nowIso,
    };
    const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
    if (cas.applied) approvedCount += 1;
  }

  return {
    handled: true,
    toast: { type: 'success', message: `Bulk-approved ${approvedCount} pending record(s) under Role 50 Steward oversight.` },
    records: await store.listAll(100),
  };
}

export async function handleRelease1BEditorAction(params: {
  ctx: any;
  input: any;
  user: any;
  entryRef: { collection: string; id: string };
  key: string;
  record: any;
  versioned: any;
  liveEntry: any;
  draftEntry: any;
  draftDigest: string | null;
  nowIso: string;
}): Promise<{ handled: boolean; record?: any; toast?: { type: 'success' | 'error'; message: string } }> {
  const { ctx, input, user, entryRef, key, record, versioned, liveEntry, draftEntry, draftDigest, nowIso } = params;
  const actionId = String(input?.action_id || '');
  if (actionId !== 'send_back' && actionId !== 'ask_approval') return { handled: false };

  const store = getSealsStore(ctx);
  const actorId = getActorId(user);
  if (actionId === 'send_back') {
    if (!isReviewerOrStewardActor(user)) {
      return { handled: true, toast: { type: 'error', message: 'Reviewer or Steward Role >= 40 required for send_back.' } };
    }
    const reason = String(input?.values?.send_back_reason || input?.values?.express_note || 'Changes requested in editorial review.').trim().slice(0, 500);
    const nextRec = {
      ...(record || {}),
      collection: String(entryRef.collection).toLowerCase(),
      entryId: String(entryRef.id),
      title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
      state: 'CHANGES_REQUESTED',
      approvalRequested: false,
      sendBackReason: reason,
      sentBackBy: actorId,
      sentBackAt: nowIso,
      updatedAt: nowIso,
    };
    const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
    return cas.applied
      ? { handled: true, record: nextRec, toast: { type: 'success', message: 'Entry sent back for editorial changes.' } }
      : { handled: true, toast: { type: 'error', message: 'Concurrent update prevented send_back.' } };
  }

  const entryAuthorId = resolveEntryAuthorId(liveEntry || draftEntry);
  if (!isReviewerOrStewardActor(user) && entryAuthorId && entryAuthorId !== actorId) {
    return {
      handled: true,
      toast: {
        type: 'error',
        message: 'Content ownership required: Contributors (Role < 40) can only ask approval on their own entries.',
      },
    };
  }
  const preserveApprovedState =
    record &&
    (record.state === 'SEALED_ACTIVE' || record.state === 'APPROVED_GUARDED') &&
    Boolean(record.approvedDigest);
  const nextState = preserveApprovedState ? String(record.state) : 'PENDING_APPROVAL';
  const draftAhead = preserveApprovedState
    ? Boolean(draftDigest && draftDigest !== record.approvedDigest)
    : Boolean(record?.draftAhead);
  const nextRec = {
    ...(record || {}),
    collection: String(entryRef.collection).toLowerCase(),
    entryId: String(entryRef.id),
    title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
    requester: actorId,
    requestedDigest: draftDigest || record?.requestedDigest || null,
    approvalRequested: true,
    draftAhead,
    state: nextState,
    updatedAt: nowIso,
  };
  const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
  return cas.applied
    ? { handled: true, record: nextRec, toast: { type: 'success', message: `Approval asked for ${PLUGIN_ID} docket.` } }
    : { handled: true, toast: { type: 'error', message: 'Concurrent update prevented ask_approval.' } };
}

export function appendRelease1BSealsUiBlocks(
  blocks: any[],
  opts: { surface: 'editor' | 'approvals' | 'other'; isReviewerOrSteward: boolean; isSteward: boolean; pendingCount?: number },
): void {
  if (!Array.isArray(blocks)) return;
  if (opts.surface === 'editor' && opts.isReviewerOrSteward) {
    blocks.splice(Math.max(1, blocks.length - 1), 0, {
      type: 'actions',
      elements: [{ type: 'button', action_id: 'send_back', label: 'Send Back (Changes Requested)' }],
    });
  } else if (opts.surface === 'approvals' && opts.isSteward && (opts.pendingCount ?? 0) > 0) {
    blocks.splice(Math.max(1, blocks.length - 1), 0, {
      type: 'actions',
      elements: [{ type: 'button', action_id: 'bulk_approve_pending', label: 'Bulk Approve Pending (Role 50)' }],
    });
  }
}
