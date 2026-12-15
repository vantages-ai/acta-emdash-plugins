/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-editor-guard.ts
 * STAGE-SEN-593 (`WS-593-2` / `EMD-IMP-02`):
 * Editor Seal Panel resilience helpers for `@vantages/acta-seals` v1.9.1:
 *  - Detects unsaved draft drift (e.g., after a `409 ENTRY_LOCKED` save failure)
 *  - Bounds `ctx.http.fetch` seal requests with AbortController timeout + idempotency key
 *
 * Pure Web Crypto (`crypto.subtle`), zero `node:*` imports, pure 7-bit ASCII.
 */

import {
  computeActaContentDigestV1,
  isClientLeadActor,
  resolveActorRoleLevel,
  sha256HexWebCrypto,
} from './seals-helpers.js';

export const SEAL_UPSTREAM_TIMEOUT_MS = 8000;

export interface UnsavedDraftDriftResult {
  readonly drifted: boolean;
  readonly draftDigest?: string;
  readonly persistedDigest?: string;
  readonly message?: string;
}

export async function detectUnsavedEditorDraftDrift(
  inputDraft: unknown,
  persistedEntry: unknown,
  computeDigestFn: (entryOrData: unknown) => Promise<string>,
  persistedDigestPrecomputed?: string | null,
): Promise<UnsavedDraftDriftResult> {
  if (!inputDraft || typeof inputDraft !== 'object' || Array.isArray(inputDraft)) {
    return { drifted: false };
  }
  const rawDraft = inputDraft as Record<string, unknown>;
  const draftFields =
    rawDraft.data && typeof rawDraft.data === 'object' && !Array.isArray(rawDraft.data)
      ? (rawDraft.data as Record<string, unknown>)
      : rawDraft;
  const draftKeys = Object.keys(draftFields);
  if (draftKeys.length === 0) {
    return { drifted: false };
  }
  if (!persistedEntry || typeof persistedEntry !== 'object') {
    return { drifted: false };
  }
  const rawPersisted = persistedEntry as Record<string, unknown>;
  const persistedFields =
    rawPersisted.data && typeof rawPersisted.data === 'object' && !Array.isArray(rawPersisted.data)
      ? (rawPersisted.data as Record<string, unknown>)
      : rawPersisted;
  const persistedSubset: Record<string, unknown> = {};
  for (const k of draftKeys) {
    if (persistedFields[k] !== undefined) persistedSubset[k] = persistedFields[k];
  }
  const useSubset = Object.keys(persistedSubset).length > 0 && !persistedDigestPrecomputed
    ? persistedSubset
    : Object.keys(persistedSubset).length > 0 && Object.keys(persistedSubset).length < Object.keys(persistedFields).length
      ? persistedSubset
      : null;

  const [draftDigest, persistedDigest] = await Promise.all([
    computeDigestFn(draftFields),
    useSubset
      ? computeDigestFn(useSubset)
      : persistedDigestPrecomputed
        ? Promise.resolve(persistedDigestPrecomputed)
        : computeDigestFn(persistedEntry),
  ]);

  if (draftDigest !== persistedDigest) {
    return {
      drifted: true,
      draftDigest,
      persistedDigest,
      message:
        'Unsaved editor changes differ from persisted entry (save first or resolve active ENTRY_LOCKED lock before approving).',
    };
  }
  return { drifted: false, draftDigest, persistedDigest };
}

export interface BoundedSealRequestParams {
  readonly ctx: any;
  readonly collection: string;
  readonly entryId: string;
  readonly title: string;
  readonly record: Record<string, any>;
  readonly roomLicenseKey: string;
  readonly approverName: string;
  readonly approverEmail: string;
  readonly timeoutMs?: number;
}

export type BoundedSealRequestOutcome =
  | {
      readonly ok: true;
      readonly idempotent: boolean;
      readonly appId: string;
      readonly requestId: string;
    }
  | {
      readonly ok: false;
      readonly statusCode: number;
      readonly error: string;
      readonly message: string;
    };

export async function requestNotarialSealBounded(
  params: BoundedSealRequestParams,
): Promise<BoundedSealRequestOutcome> {
  const {
    ctx,
    collection,
    entryId,
    title,
    record,
    roomLicenseKey,
    approverName,
    approverEmail,
    timeoutMs = SEAL_UPSTREAM_TIMEOUT_MS,
  } = params;

  const col = String(collection || '').trim().toLowerCase();
  const appSlug = `${col}-${entryId}`.replace(/[^a-z0-9-]+/g, '-').slice(0, 64);

  if (record?.state === 'SEAL_REQUESTED' && typeof record?.requestId === 'string' && record.requestId) {
    return {
      ok: true,
      idempotent: true,
      appId: String(record.appId || appSlug),
      requestId: record.requestId,
    };
  }

  if (typeof ctx?.http?.fetch !== 'function') {
    return {
      ok: false,
      statusCode: 503,
      error: 'HTTP_TRANSPORT_UNAVAILABLE',
      message: 'HTTP transport unavailable for Notarial Seal request.',
    };
  }

  const approvedDigest = String(record?.approvedDigest || '');
  const idempotencyKey = await sha256HexWebCrypto(`${col}:${entryId}:${approvedDigest}`);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const hasTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0;

  try {
    const fetchPromise = ctx.http.fetch('https://vantages.app/api/seal/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${roomLicenseKey}`,
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        appId: appSlug,
        collection: col,
        entryId,
        title: String(title || entryId),
        deployedManifestHash: approvedDigest,
        reviewerMode: roomLicenseKey.startsWith('emsk_cha_') ? 'OWN_CHAMBER' : 'CHAMBER_00',
        approver: { name: approverName, email: approverEmail, art14AffidavitAccepted: true },
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    void fetchPromise.catch(() => undefined);

    const timeoutPromise = hasTimeout
      ? new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            controller?.abort();
            const abortErr = new Error('Notarial seal request timed out');
            abortErr.name = 'AbortError';
            reject(abortErr);
          }, timeoutMs);
        })
      : null;

    const res = timeoutPromise ? await Promise.race([fetchPromise, timeoutPromise]) : await fetchPromise;

    const body = await res.json().catch(() => null);
    if (!res?.ok || !body?.requestId) {
      return {
        ok: false,
        statusCode: res?.status || 502,
        error: String(body?.error || 'SEAL_REQUEST_REJECTED'),
        message: String(body?.message || body?.error || 'Seal request rejected.'),
      };
    }

    return {
      ok: true,
      idempotent: false,
      appId: String(body.appId || appSlug),
      requestId: String(body.requestId),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      statusCode: isAbort ? 504 : 502,
      error: isAbort ? 'SEAL_UPSTREAM_TIMEOUT' : 'SEAL_UPSTREAM_NETWORK_ERROR',
      message: isAbort
        ? 'Notarial seal request timed out; verify entry is saved and retry.'
        : 'Network error while requesting Notarial Seal.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function executeClientAttestDigest(params: {
  input: any;
  user: any;
  entryRef: { collection: string; id: string };
  key: string;
  actorId: string;
  nowIso: string;
  store: any;
  versioned: any;
  record: any;
  liveEntry: any;
  draftEntry: any;
  draftDigest: string | null;
  liveDigest: string | null;
}): Promise<{ record: any; toast: { type: 'success' | 'error'; message: string } }> {
  const {
    input,
    user,
    entryRef,
    key,
    actorId,
    nowIso,
    store,
    versioned,
    record,
    liveEntry,
    draftEntry,
    draftDigest,
    liveDigest,
  } = params;
  const actorRoleLevel = resolveActorRoleLevel(user);
  const unsavedDrift = await detectUnsavedEditorDraftDrift(
    input?.draft,
    draftEntry,
    computeActaContentDigestV1,
    draftDigest,
  );
  if (!isClientLeadActor(user) && actorRoleLevel < 30) {
    return {
      record,
      toast: { type: 'error', message: 'Client Ops Lead authorization (Role 30) is required for Client Attestation.' },
    };
  }
  if (actorRoleLevel >= 40) {
    return {
      record,
      toast: {
        type: 'error',
        message: 'Client Attestation is strictly for external Role 30 Client Ops Lead (Editors use Approve Current Digest).',
      },
    };
  }
  if (unsavedDrift.drifted) {
    return {
      record,
      toast: { type: 'error', message: unsavedDrift.message || 'Save entry before submitting Client Attestation.' },
    };
  }
  const targetDigest = draftDigest || record?.requestedDigest || liveDigest;
  const preserveApproved =
    Boolean(record?.approvedDigest && targetDigest && record.approvedDigest === targetDigest) &&
    (record?.state === 'SEALED_ACTIVE' || record?.state === 'APPROVED_GUARDED');
  const nextRec = {
    ...(record || {}),
    collection: String(entryRef.collection).toLowerCase(),
    entryId: String(entryRef.id),
    title: String(liveEntry?.title || draftEntry?.title || entryRef.id),
    requester: record?.requester || actorId,
    requestedDigest: record?.requestedDigest || targetDigest,
    clientAttestedBy: actorId,
    clientAttestedAt: nowIso,
    clientAttestedDigest: targetDigest,
    approvalRequested: true,
    state: preserveApproved ? String(record.state) : 'CLIENT_ATTESTED',
    updatedAt: nowIso,
  };
  const cas = await store.compareAndSet(key, versioned?.revision ?? null, nextRec);
  if (!cas.applied) {
    return { record, toast: { type: 'error', message: 'Concurrent modification prevented Client Attestation.' } };
  }
  return { record: nextRec, toast: { type: 'success', message: 'Client Attestation recorded (CLIENT_ATTESTED, Role 30).' } };
}
