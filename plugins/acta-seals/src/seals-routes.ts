/**
 * Modular route handlers for `acta-seals` (`SandboxedPlugin`).
 * Extracted from `src/plugin.ts` (`STAGE-SEN-584` / `WS-584-04`) to keep every
 * Ring 1 plugin source file comfortably <= 700 LOC while preserving identical
 * Role 20/40/50 RBAC, four-eyes CAS gating, and fail-closed `emsk_*` routes.
 *
 * Pure Web Standards & Web Crypto (zero `@vos/core` or `node:*` imports).
 * Pure 7-bit ASCII.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import {
  PLUGIN_ID, addDaysIso, canonicalJcs, clampX402Caps,
  computeActaContentDigestV1, extractEmskTokenFromHeaders, getActorId, getSealsStore, isClientLeadActor,
  isReviewerOrStewardActor, isStewardActor, isValidInteraction, normalizePagePath, normalizeRouteArgs,
  normalizeSubroute, parseWatchedCollections, readPluginSettings, resolveActorRoleLevel, resolveEntryAuthorId,
  resolveWatchedCollections, sha256HexWebCrypto, summarizeRecordState,
} from './seals-helpers.js';
import { buildAdminBlocks, buildEditorPanelBlocks, buildSealsNavActions } from './seals-ui-and-schemas.js';
import { handleSubmissionsAdminAction } from './seals-submissions-ui.js';
import { detectUnsavedEditorDraftDrift, executeClientAttestDigest, requestNotarialSealBounded } from './seals-editor-guard.js';
import { enrichApprovalsWithDiffSummary, resolveEditorFieldDiffBlocks } from './seals-diff.js';
import { appendRelease1BSealsUiBlocks, handleRelease1BAdminAction, handleRelease1BEditorAction } from './seals-mcp-v1101.js';
import {
  applySealsFilterAndCursor,
  buildSealsFilterBarBlocks,
  checkVerifiedPasskeyHandoffPrefill,
  extractDriftPrefill,
  parseSealsFilterCriteria,
} from './seals-filter-bar.js';
import { resolveApproverArt4Blocks } from './seals-art4-bridge.js';

export async function handleAdminRoute(arg1: any, arg2: any) {
  const { req, ctx, input, ui, user } = normalizeRouteArgs(arg1, arg2);
  if (!isValidInteraction(input)) {
    return { blocks: [], toast: { type: 'error', message: 'Invalid admin interaction payload.' } };
  }
  const isWidget = Boolean(
    ctx?.widget ||
      ui?.surface === 'dashboard-widget' ||
      normalizeSubroute(req, 'admin') === 'widget' ||
      String(input?.page || '').startsWith('widget:'),
  );
  if (!isWidget && user && !isReviewerOrStewardActor(user)) {
    return {
      blocks: [{
        type: 'banner',
        variant: 'alert',
        title: 'STEWARD_ROLE_40_REQUIRED',
        description: 'Role >= 40 Steward/Editor required for full Acta Seals governance administration. Dashboard widgets remain readable for Role >= 20.',
      }],
    };
  }

  const settings = await readPluginSettings(ctx);
  const store = getSealsStore(ctx);
  const records = await store.listAll(100);
  const nowIso = new Date().toISOString();

  if (isWidget) {
    let eslCount = 0;
    let alertsCount = 0;
    for (const r of records) {
      const eff = summarizeRecordState(r, nowIso);
      if (eff === 'SEALED_ACTIVE' || eff === 'APPROVED_GUARDED') eslCount += 1;
      if (eff === 'VOIDED_ON_DRIFT' || eff === 'REVIEW_OVERDUE' || eff === 'EXPIRED_DUE') alertsCount += 1;
    }
    return {
      blocks: [
        {
          type: 'stats',
          items: [
            { label: 'Guarded / Sealed', value: eslCount },
            { label: 'Needs Review / Drift', value: alertsCount },
          ],
        },
        {
          type: 'actions',
          elements: [{ type: 'link', label: 'Open Seals', target: { kind: 'plugin-page', path: '/seals' } }],
        },
      ],
    };
  }

  const pagePath = normalizePagePath(
    input?.page || (req ? new URL(req.url).searchParams.get('tab') || new URL(req.url).searchParams.get('page') : '/seals'),
    input?.action_id,
  );
  const subRes = await handleSubmissionsAdminAction({ ctx, input, user, pagePath, navActions: buildSealsNavActions(pagePath), nowIso });
  if (subRes) return subRes;
  const bulkRes = await handleRelease1BAdminAction({ ctx, input, user, nowIso });
  const activeRecords = bulkRes.records || records;
  const retentionRaw = typeof ctx?.settings?.get === 'function' ? await ctx.settings.get('retentionDays').catch(() => 365) : 365;
  const filterCriteria = parseSealsFilterCriteria(input, req, Number(retentionRaw || 365));
  const filteredPage = applySealsFilterAndCursor(activeRecords, filterCriteria, nowIso);
  const driftPrefill = extractDriftPrefill(req, input);
  const baseBlocks = buildAdminBlocks(pagePath, filteredPage.items, settings, nowIso);
  const availCols = Array.from(new Set([...(settings.watchedCollections || []), ...activeRecords.map((r: any) => String(r?.collection || ''))])).filter(Boolean);
  const handoffVerified = await checkVerifiedPasskeyHandoffPrefill(ctx, req, input);
  const filterBlocks = buildSealsFilterBarBlocks(filterCriteria, availCols, filteredPage, driftPrefill, req, input, handoffVerified);
  const mergedBlocks = [...baseBlocks.slice(0, 2), ...filterBlocks, ...baseBlocks.slice(2)];
  const blocks = await enrichApprovalsWithDiffSummary(ctx, pagePath, filteredPage.items, mergedBlocks);
  appendRelease1BSealsUiBlocks(blocks, { surface: pagePath === '/approvals' ? 'approvals' : 'other', isReviewerOrSteward: isReviewerOrStewardActor(user), isSteward: isStewardActor(user), pendingCount: activeRecords.filter((r: any) => r?.state === 'PENDING_APPROVAL' || r?.approvalRequested === true).length });
  return bulkRes.toast ? { blocks, toast: bulkRes.toast } : { blocks };
}

export async function handleEditorSealRoute(arg1: any, arg2: any) {
  const { ctx, input, ui, user } = normalizeRouteArgs(arg1, arg2);
  if (!isValidInteraction(input)) {
    return { blocks: [], toast: { type: 'error', message: 'Invalid editor interaction payload.' } };
  }
  const entryRef = ui?.entry;
  if (!entryRef?.collection || !entryRef?.id) {
    return {
      blocks: [{ type: 'empty', title: 'Save entry first', description: 'Acta Seals attaches to saved entries with a collection and entry ID.' }],
    };
  }
  const key = `${String(entryRef.collection).toLowerCase()}:${entryRef.id}`;
  const store = getSealsStore(ctx);
  const nowIso = new Date().toISOString();
  const actorId = getActorId(user);
  const [settings, liveEntry, versioned] = await Promise.all([
    readPluginSettings(ctx),
    ctx?.content?.get ? ctx.content.get(entryRef.collection, entryRef.id).catch(() => null) : Promise.resolve(null),
    store.getVersioned(key),
  ]);
  let draftEntry = liveEntry;
  if (liveEntry?.draftRevisionId && ctx?.content?.getRevision) {
    const rev = await ctx.content.getRevision(entryRef.collection, entryRef.id, liveEntry.draftRevisionId).catch(() => null);
    if (rev) draftEntry = rev;
  }
  const liveDigest = liveEntry ? await computeActaContentDigestV1(liveEntry) : null;
  const draftDigest = draftEntry === liveEntry ? liveDigest : draftEntry ? await computeActaContentDigestV1(draftEntry) : liveDigest;

  let record = versioned?.value || null;
  let toast: { type: 'success' | 'error'; message: string } | undefined;
  const entryAuthorId = resolveEntryAuthorId(liveEntry || draftEntry);

  if (input?.type === 'form_submit' && input.action_id === 'request_approval') {
    const callerIsReviewerOrSteward = isReviewerOrStewardActor(user);
    if (!callerIsReviewerOrSteward && entryAuthorId && entryAuthorId !== actorId) {
      toast = {
        type: 'error',
        message: 'Content ownership required: Contributors (Role < 40) can only request approval on their own entries.',
      };
    } else {
      const dueVal = String(input.values?.due || addDaysIso(nowIso, settings.reviewIntervalDays)).trim();
      const expVal = String(input.values?.expiresAt || '').trim();
      const preserveApprovedState =
        record &&
        (record.state === 'SEALED_ACTIVE' || record.state === 'APPROVED_GUARDED') &&
        Boolean(record.approvedDigest);
      const nextState = preserveApprovedState ? String(record.state) : 'PENDING_APPROVAL';
      const draftAhead = preserveApprovedState
        ? Boolean(draftDigest && draftDigest !== record.approvedDigest)
        : Boolean(record?.draftAhead);
      const preservedExpiresAt =
        preserveApprovedState && !callerIsReviewerOrSteward
          ? (record?.expiresAt ?? null)
          : expVal
            ? expVal.length === 10
              ? `${expVal}T00:00:00.000Z`
              : expVal
            : null;
      const preservedActive =
        preserveApprovedState && !callerIsReviewerOrSteward
          ? Boolean(record?.active)
          : Boolean(expVal);
      const nextRec = {
        ...(record || {}),
        collection: String(entryRef.collection).toLowerCase(),
        entryId: String(entryRef.id),
        title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
        requester: actorId,
        requestedDigest: draftDigest,
        due: dueVal.length === 10 ? `${dueVal}T00:00:00.000Z` : dueVal,
        expiresAt: preservedExpiresAt,
        active: preservedActive,
        note: String(input.values?.note || '').slice(0, 500),
        approvalRequested: true,
        draftAhead,
        state: nextState,
        updatedAt: nowIso,
      };
      const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
      if (!cas.applied) {
        toast = { type: 'error', message: 'Concurrent update detected; reload panel and retry.' };
      } else {
        record = nextRec;
        toast = { type: 'success', message: 'Approval requested for current digest.' };
      }
    }
  } else if (input?.type === 'block_action' && input.action_id === 'client_attest_digest') {
    const res = await executeClientAttestDigest({
      input, user, entryRef, key, actorId, nowIso, store, versioned, record, liveEntry, draftEntry, draftDigest, liveDigest,
    });
    record = res.record;
    toast = res.toast;
  } else if (
    (input?.type === 'block_action' && input.action_id === 'approve_digest') ||
    ((input?.type === 'form_submit' || input?.type === 'block_action') && input.action_id === 'express_approve_digest')
  ) {
    const isExpress = input.action_id === 'express_approve_digest';
    const expressRaw = input?.values?.art14_express_confirm;
    const expressConfirmed =
      expressRaw === true || ['true', 'on', 'yes', 'confirmed'].includes(String(expressRaw || '')) || (Array.isArray(expressRaw) && expressRaw.includes('confirmed'));
    const stewardOverride = isStewardActor(user);
    const unsavedDrift = await detectUnsavedEditorDraftDrift(
      input?.draft,
      draftEntry,
      computeActaContentDigestV1,
      draftDigest,
    );
    if (unsavedDrift.drifted) {
      toast = { type: 'error', message: unsavedDrift.message || 'Save entry before approving digest.' };
    } else if (isExpress && !stewardOverride) {
      toast = { type: 'error', message: 'Role 50 Steward authorization is required for Art. 14 Express Approve.' };
    } else if (isExpress && !expressConfirmed) {
      toast = { type: 'error', message: 'Confirm the Art. 14 human oversight checkbox before Express Approve.' };
    } else if (!isReviewerOrStewardActor(user)) {
      toast = { type: 'error', message: 'Editor or Steward authorization (Role >= 40) is required to approve a digest.' };
    } else {
      const hasSeparateRequester = Boolean(record?.requester && record.requester !== actorId);
      const matchesEntryAuthor = Boolean(entryAuthorId && entryAuthorId === actorId);
      if (!stewardOverride && (!hasSeparateRequester || matchesEntryAuthor)) {
        toast = { type: 'error', message: 'Four-eyes required: request approval first and have a second reviewer or Steward approve.' };
      } else {
        const targetDigest = draftDigest || record?.requestedDigest;
        const expressNote = isExpress ? String(input?.values?.express_note || record?.note || '').slice(0, 500) : record?.note;
        const nextRec = {
          ...(record || {}),
          collection: String(entryRef.collection).toLowerCase(),
          entryId: String(entryRef.id),
          title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
          approvedDigest: targetDigest,
          approvedRevisionId: liveEntry?.draftRevisionId || liveEntry?.publishedRevisionId || null,
          latestDraftDigest: targetDigest,
          draftAhead: false,
          approvalRequested: false,
          approvedBy: actorId,
          stewardOverride,
          expressApproval: Boolean(isExpress), art14Attested: Boolean(isExpress && expressConfirmed), ...(isExpress ? { note: expressNote } : {}),
          approvedAt: nowIso,
          due: record?.due || addDaysIso(nowIso, settings.reviewIntervalDays),
          reviewOverdue: false,
          state: 'APPROVED_GUARDED',
          updatedAt: nowIso,
        };
        const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
        if (!cas.applied) toast = { type: 'error', message: 'Concurrent modification prevented stale approval.' };
        else { record = nextRec; toast = { type: 'success', message: isExpress ? 'Digest Express-Approved (Role 50 Art. 14) and Hash-Locked.' : 'Digest approved and Hash-Locked.' }; }
      }
    }
  } else if (input?.type === 'block_action' && input.action_id === 'request_notarial_seal') {
    if (!isReviewerOrStewardActor(user)) {
      toast = {
        type: 'error',
        message: 'Editor or Steward authorization (Role >= 40) is required to request a Notarial Seal.',
      };
    } else if (!settings.roomLicenseKey) {
      toast = { type: 'error', message: 'Configure roomLicenseKey in settings before requesting a Notarial Seal.' };
    } else if (!record?.approvedDigest) {
      toast = { type: 'error', message: 'Approve the current digest before requesting a Notarial Seal.' };
    } else {
      const reviewerEmail = String(user?.email || (actorId.includes('@') ? actorId : `${actorId}@vantages.app`)).toLowerCase();
      const sealRes = await requestNotarialSealBounded({
        ctx,
        collection: String(entryRef.collection).toLowerCase(),
        entryId: String(entryRef.id),
        title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
        record,
        roomLicenseKey: settings.roomLicenseKey,
        approverName: String(user?.name || actorId),
        approverEmail: reviewerEmail,
      });
      if (!sealRes.ok) {
        toast = { type: 'error', message: sealRes.message };
      } else if (sealRes.idempotent) {
        toast = { type: 'success', message: `Notarial seal already requested (${sealRes.requestId}).` };
      } else {
        const nextRec = {
          ...record,
          appId: sealRes.appId,
          requestId: sealRes.requestId,
          state: 'SEAL_REQUESTED',
          lastPolledAt: nowIso,
          updatedAt: nowIso,
        };
        const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
        if (cas.applied) {
          record = nextRec;
          toast = { type: 'success', message: `Notarial seal requested (${sealRes.requestId}).` };
        } else {
          toast = { type: 'error', message: 'Concurrent update while recording seal request.' };
        }
      }
    }
  } else {
    const r1b = await handleRelease1BEditorAction({ ctx, input, user, entryRef, key, record, versioned, liveEntry, draftEntry, draftDigest, nowIso });
    if (r1b.handled) { if (r1b.record) record = r1b.record; toast = r1b.toast; }
  }

  const canReviewOrSeal = isReviewerOrStewardActor(user);
  const actorRoleLevel = resolveActorRoleLevel(user);
  const canApproveFourEyes =
    canReviewOrSeal &&
    (isStewardActor(user) ||
      Boolean(record?.requester && record.requester !== actorId && (!entryAuthorId || entryAuthorId !== actorId)));
  const blocks = buildEditorPanelBlocks({
    entryRef,
    record,
    liveEntry,
    liveDigest,
    draftDigest,
    settings,
    canApproveFourEyes,
    canReviewOrSeal,
    isSteward: isStewardActor(user),
    actorRoleLevel,
    isClientLead: isClientLeadActor(user),
    nowIso,
  });
  const art4LookupIdentity =
    record?.approvedBy && record.approvedBy !== user?.id
      ? String(record.approvedBy)
      : String(user?.email || record?.approvedBy || actorId || '');
  const [diffBlocks, art4Blocks] = await Promise.all([
    resolveEditorFieldDiffBlocks(ctx, entryRef, draftEntry, record),
    resolveApproverArt4Blocks(ctx, art4LookupIdentity),
  ]);
  if (art4Blocks.length > 0) blocks.splice(Math.min(1, blocks.length), 0, ...art4Blocks);
  if (diffBlocks.length > 0) blocks.splice(Math.max(1, blocks.length - 1), 0, ...diffBlocks);
  appendRelease1BSealsUiBlocks(blocks, { surface: 'editor', isReviewerOrSteward: canReviewOrSeal, isSteward: isStewardActor(user) });
  return toast ? { blocks, toast } : { blocks };
}

export {
  handleMcpDocketRoute,
  handleMcpSubmitApprovalRoute,
  handleMcpRequestSealRoute,
} from './seals-mcp-routes.js';

export async function handleSettingsRoute(arg1: any, arg2: any) {
  const { req, routeCtx, ctx, input, user } = normalizeRouteArgs(arg1, arg2);
  const kv =
    ctx?.storage?.seals_settings ||
    (typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection('seals_settings') : null);
  const callerIsSteward =
    isStewardActor(user) ||
    Boolean(ctx?.actor?.isSteward) ||
    Number(ctx?.actor?.roleLevel ?? 0) >= 50;
  const hasIdentityContext = Boolean(user || ctx?.actor);
  const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : 'GET')).toUpperCase();
  if (method === 'POST') {
    if (!hasIdentityContext || !callerIsSteward) {
      return { ok: false, statusCode: 403, error: 'STEWARD_ROLE_40_REQUIRED', creditsDebited: 0 };
    }
    const body =
      input && typeof input === 'object'
        ? input
        : typeof req?.json === 'function'
          ? await req.json().catch(() => ({}))
          : {};
    const prevStored = kv?.get ? await kv.get('active_config') : null;
    const caps = clampX402Caps({
      x402MaxPerTxUsd: body.x402MaxPerTxUsd ?? prevStored?.x402MaxPerTxUsd ?? 50,
      x402MaxPerHourUsd: body.x402MaxPerHourUsd ?? prevStored?.x402MaxPerHourUsd ?? 250,
    });
    const hasLicensePayload = typeof body.licenseKey === 'string';
    const rawKey = hasLicensePayload ? body.licenseKey.trim() : '';
    const keySha256 = hasLicensePayload
      ? rawKey
        ? await sha256HexWebCrypto(rawKey)
        : null
      : prevStored?.licenseKeySha256 ?? null;
    const hasLicenseKey = hasLicensePayload ? Boolean(keySha256) : Boolean(prevStored?.hasLicenseKey);
    const enterpriseCorpusEnabled = hasLicensePayload
      ? rawKey.startsWith('emsk_ent_')
      : Boolean(prevStored?.enterpriseCorpusEnabled);
    const prevPolicy = await readPluginSettings(ctx);
    const nextGateMode =
      body.gateMode !== undefined
        ? String(body.gateMode).toLowerCase() === 'observe'
          ? 'observe'
          : 'enforce'
        : prevPolicy.gateMode;
    const nextWatched =
      body.watchedCollections !== undefined
        ? (await resolveWatchedCollections(ctx, body.watchedCollections)).collections
        : prevPolicy.watchedCollections;
    const nextReviewDays =
      body.reviewIntervalDays !== undefined && Number.isFinite(Number(body.reviewIntervalDays))
        ? Math.min(3650, Math.max(1, Math.round(Number(body.reviewIntervalDays))))
        : prevPolicy.reviewIntervalDays;
    const nextAutoExpire =
      body.autoExpireToDraft !== undefined ? body.autoExpireToDraft === true : prevPolicy.autoExpireToDraft;
    if (typeof ctx?.settings?.set === 'function') {
      if (body.gateMode !== undefined) await ctx.settings.set('gateMode', nextGateMode);
      if (body.watchedCollections !== undefined) {
        const rawWatched = String(body.watchedCollections ?? '').trim();
        await ctx.settings.set('watchedCollections', rawWatched ? nextWatched.join(', ') : '');
      }
      if (body.reviewIntervalDays !== undefined) await ctx.settings.set('reviewIntervalDays', nextReviewDays);
      if (body.autoExpireToDraft !== undefined) await ctx.settings.set('autoExpireToDraft', nextAutoExpire);
    }
    const record = {
      pluginId: PLUGIN_ID,
      x402MaxPerTxUsd: caps.perTxUsd,
      x402MaxPerHourUsd: caps.perHourUsd,
      hasLicenseKey,
      licenseKeySha256: keySha256,
      enterpriseCorpusEnabled,
      gateMode: nextGateMode,
      watchedCollections: nextWatched,
      reviewIntervalDays: nextReviewDays,
      autoExpireToDraft: nextAutoExpire,
      hasRoomLicenseKey: Boolean(prevPolicy.roomLicenseKey),
      updatedAt: new Date().toISOString(),
    };
    if (kv?.put) await kv.put('active_config', record);
    else if (kv?.set) await kv.set('active_config', record);
    return { ok: true, settings: record, route: `${PLUGIN_ID}/settings` };
  }
  if (!callerIsSteward) {
    return {
      ok: true,
      pluginId: PLUGIN_ID,
      redactedForPublic: true,
      settings: {
        pluginId: PLUGIN_ID,
        x402MaxPerTxUsd: 50,
        x402MaxPerHourUsd: 250,
        hasLicenseKey: false,
        enterpriseCorpusEnabled: false,
        hasRoomLicenseKey: false,
      },
    };
  }
  const storedRaw = kv?.get ? await kv.get('active_config') : null;
  const storedClean =
    storedRaw && typeof storedRaw === 'object' ? { ...storedRaw, roomLicenseKey: undefined } : null;
  if (storedClean) delete storedClean.roomLicenseKey;
  const policy = await readPluginSettings(ctx);
  return {
    ok: true,
    pluginId: PLUGIN_ID,
    settings: {
      pluginId: PLUGIN_ID,
      x402MaxPerTxUsd: 50,
      x402MaxPerHourUsd: 250,
      hasLicenseKey: false,
      enterpriseCorpusEnabled: false,
      ...(storedClean || {}),
      gateMode: policy.gateMode,
      watchedCollections: policy.watchedCollections,
      reviewIntervalDays: policy.reviewIntervalDays,
      autoExpireToDraft: policy.autoExpireToDraft,
      hasRoomLicenseKey: Boolean(policy.roomLicenseKey),
    },
  };
}

export async function handleCounterSignRoute(arg1: any, arg2: any) {
  const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
  const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : '')).toUpperCase();
  if (method !== 'POST') {
    return { ok: false, statusCode: 405, error: 'METHOD_NOT_ALLOWED', creditsDebited: 0 };
  }
  const body =
    input && typeof input === 'object'
      ? input
      : typeof req?.json === 'function'
        ? await req.json().catch(() => ({}))
        : {};
  const token = extractEmskTokenFromHeaders(req, routeCtx);
  if (!/^emsk_/i.test(token)) {
    return { ok: false, statusCode: 401, error: 'COUNTER_SIGN_AUTH_REQUIRED', creditsDebited: 0, sigilId: body?.sigilId || null };
  }
  const ver = ctx?.clearinghouse?.verifyEmskToken
    ? await ctx.clearinghouse.verifyEmskToken(token)
    : { ok: false, statusCode: 503, error: 'CLEARINGHOUSE_D1_UNAVAILABLE' };
  if (!ver.ok) {
    return { ok: false, statusCode: ver.statusCode, error: ver.error, creditsDebited: 0, sigilId: body?.sigilId || null };
  }
  const hr = body?.humanApprovalRecord;
  if (!hr || hr.art14AffidavitAccepted !== true || typeof hr.approverEmail !== 'string' || !hr.approverEmail.includes('@')) {
    return { ok: false, statusCode: 422, error: 'HUMAN_OVERSIGHT_REQUIRED', creditsDebited: 0, sigilId: body?.sigilId || null };
  }
  const digest = await sha256HexWebCrypto(
    canonicalJcs({
      pluginId: PLUGIN_ID,
      tenantId: ver.tenantId,
      sigilId: body?.sigilId || body?.appId || null,
      deployedManifestHash: body?.deployedManifestHash || null,
      approverEmail: hr.approverEmail.trim().toLowerCase(),
    }),
  );
  return {
    ok: true,
    statusCode: 200,
    pluginId: PLUGIN_ID,
    tenantId: ver.tenantId,
    counterSealSha256: digest,
    jcsCanonicalized: true,
    creditsDebited: 0,
  };
}

export async function handleHydrateCorpusRoute(arg1: any, arg2: any) {
  const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
  const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : '')).toUpperCase();
  if (method !== 'POST') {
    return { ok: false, statusCode: 405, error: 'METHOD_NOT_ALLOWED', creditsDebited: 0 };
  }
  const token = extractEmskTokenFromHeaders(req, routeCtx);
  if (!token) {
    return { ok: false, statusCode: 401, error: 'AUTH_BEARER_EMSK_ENT_REQUIRED', creditsDebited: 0 };
  }
  if (!token.startsWith('emsk_ent_')) {
    return { ok: false, statusCode: 403, error: 'EMSK_ENT_LICENSE_REQUIRED', creditsDebited: 0 };
  }
  const ver = ctx?.clearinghouse?.verifyEmskToken
    ? await ctx.clearinghouse.verifyEmskToken(token, { requireEnterprise: true })
    : { ok: false, statusCode: 503, error: 'CLEARINGHOUSE_D1_UNAVAILABLE' };
  if (!ver.ok) {
    return { ok: false, statusCode: ver.statusCode, error: ver.error, creditsDebited: 0 };
  }
  const stats = ctx?.clearinghouse?.countPublishedListings
    ? await ctx.clearinghouse.countPublishedListings()
    : { liveCount: 0, dataSource: 'd1_unavailable' };
  return {
    ok: true,
    statusCode: 200,
    pluginId: PLUGIN_ID,
    tenantId: ver.tenantId,
    liveListingsAvailable: stats.liveCount,
    dataSource: stats.dataSource,
    creditsDebited: 0,
  };
}
