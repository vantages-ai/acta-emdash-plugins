/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/plugin.ts
 * STAGE-SEN-579 (`REC-CP-01..03`): Canonical SandboxedPlugin TypeScript SSoT for
 * `@vantages/acta-seals` (`r_wrlaqngqttpwu6wv`, v1.9.1).
 *
 * Pure Web Crypto (`crypto.subtle`), zero `node:*` imports, pure 7-bit ASCII.
 */

import type { SandboxedPlugin } from 'emdash/plugin';
import {
  ACTA_SEALS_CRON_SCHEDULE,
  ACTA_SEALS_CRON_TASK_NAME,
  clampRejectionReason,
  computeActaContentDigestV1,
  getSealsStore,
  readPluginSettings,
  summarizeRecordState,
} from './seals-helpers.js';
import {
  MCP_DOCKET_INPUT_SCHEMA,
  MCP_DOCKET_OUTPUT_SCHEMA,
  MCP_SUBMIT_APPROVAL_INPUT_SCHEMA,
  MCP_SUBMIT_APPROVAL_OUTPUT_SCHEMA,
  MCP_REQUEST_SEAL_INPUT_SCHEMA,
  MCP_REQUEST_SEAL_OUTPUT_SCHEMA,
} from './seals-ui-and-schemas.js';
import {
  safeRunBlockRoute,
  safeRunJsonRoute,
  safeRunNonBlockingHook,
  safeRunPolicyHook,
} from './safe-run.js';
import {
  handleAdminRoute,
  handleCounterSignRoute,
  handleEditorSealRoute,
  handleHydrateCorpusRoute,
  handleMcpDocketRoute,
  handleMcpRequestSealRoute,
  handleMcpSubmitApprovalRoute,
  handleSettingsRoute,
} from './seals-routes.js';
import { dispatchGovernanceSubmission } from './seals-submissions.js';
import { handleHealthRoute, handlePingIntakeRoute } from './seals-mcp-routes.js';
import {
  evaluatePrePublishChecklist,
  isAutomatedAiMcpPublish,
  readChecklistAndMcpSettings,
} from './seals-checklist.js';
import {
  MCP_CHANGES_INPUT_SCHEMA,
  MCP_CHANGES_OUTPUT_SCHEMA,
  MCP_QUEUE_INPUT_SCHEMA,
  MCP_QUEUE_OUTPUT_SCHEMA,
  MCP_SEND_BACK_INPUT_SCHEMA,
  MCP_SEND_BACK_OUTPUT_SCHEMA,
  handleMcpChangesRoute,
  handleMcpQueueRoute,
  handleMcpSendBackRoute,
} from './seals-mcp-v1101.js';

export { computeActaContentDigestV1 };

async function scheduleActaSealsHourlySweep(ctx: any): Promise<void> {
  if (typeof ctx?.cron?.schedule === 'function') {
    await ctx.cron.schedule(ACTA_SEALS_CRON_TASK_NAME, {
      schedule: ACTA_SEALS_CRON_SCHEDULE,
      data: { mode: 'freshness_expiry_and_seal_poll' },
    });
  }
}

const plugin: SandboxedPlugin = {
  hooks: {
    'plugin:install': async (_event: unknown, ctx: any) => {
      await scheduleActaSealsHourlySweep(ctx);
      ctx?.log?.info?.('Acta Seals v1.10.4 installed');
    },
    'plugin:activate': async (_event: unknown, ctx: any) => {
      await scheduleActaSealsHourlySweep(ctx);
      ctx?.log?.info?.('Acta Seals v1.10.4 activated');
    },
    'plugin:deactivate': async (_event: unknown, ctx: any) => {
      if (typeof ctx?.cron?.cancel === 'function') {
        await ctx.cron.cancel(ACTA_SEALS_CRON_TASK_NAME);
      }
      ctx?.log?.info?.('Acta Seals v1.10.4 deactivated');
    },
    'content:afterSave': async (event: any, ctx: any) =>
      safeRunNonBlockingHook(
        'ACTA_SEALS_AFTER_SAVE',
        async () => {
          const settings = await readPluginSettings(ctx);
          const targetContent = event?.content && typeof event.content === 'object' ? event.content : event;
          const col = String(event?.collection || targetContent?.collection || 'posts').toLowerCase();
          if (!settings.watchedCollections.includes(col)) return;
          const entryId = String(targetContent?.id || event?.id || '').trim();
          if (!entryId) return;
          const key = `${col}:${entryId}`;
          const store = getSealsStore(ctx);
          const existingVer = await store.getVersioned(key);
          const existing = existingVer?.value || (await store.get(key));
          if (!existing || !existing.approvedDigest) return;
          const newDigest = await computeActaContentDigestV1(targetContent);
          let nextRecord: Record<string, unknown> | null = null;
          if (newDigest !== existing.approvedDigest) {
            nextRecord = {
              ...existing,
              draftAhead: true,
              latestDraftDigest: newDigest,
              updatedAt: new Date().toISOString(),
            };
          } else if (existing.draftAhead) {
            nextRecord = {
              ...existing,
              draftAhead: false,
              latestDraftDigest: newDigest,
              updatedAt: new Date().toISOString(),
            };
          }
          if (!nextRecord) return;
          if (existingVer?.revision != null) {
            await store.compareAndSet(key, existingVer.revision, nextRecord);
          } else {
            await store.put(key, nextRecord);
          }
        },
        ctx,
      ),
    'content:beforePublish': async (event: any, ctx: any) =>
      safeRunPolicyHook(
        'ACTA_SEALS_BEFORE_PUBLISH',
        async () => {
          const settings = await readPluginSettings(ctx);
          const checklistCfg = await readChecklistAndMcpSettings(ctx);
          const targetContent = event?.content && typeof event.content === 'object' ? event.content : event;
          const col = String(event?.collection || targetContent?.collection || 'posts').toLowerCase();
          const isTenantClaimCol = col === 'sigil_claims' || col === 'ec_sigil_claims';
          if (
            !settings.watchedCollections.includes(col) &&
            !(settings.clientAttestationMode === 'enforce_for_tenant_claims' && isTenantClaimCol)
          ) {
            return undefined;
          }
          const entryId = String(targetContent?.id || event?.id || '').trim();
          if (!entryId) return undefined;
          const key = `${col}:${entryId}`;
          const store = getSealsStore(ctx);
          const record = await store.get(key);
          const nowIso = new Date().toISOString();
          const candidateDigest = await computeActaContentDigestV1(targetContent);

          const chk = evaluatePrePublishChecklist(targetContent, {
            checklistMode: checklistCfg.checklistMode,
            collection: col,
          });
          if (chk.warnings.length > 0 && checklistCfg.checklistMode === 'observe') {
            ctx?.log?.warn?.('Acta Checklist observe-mode warning', { key, warnings: chk.warnings });
          }

          let reason = '';
          if (record?.expiresAt && record.expiresAt <= nowIso) {
            reason = 'Acta Gate: entry has reached its expiry date and cannot be published.';
          } else if (String(record?.state || '').toUpperCase() === 'VOIDED_ON_DRIFT') {
            reason = 'Acta Gate: seal voided on drift; human re-approval of current digest required.';
          } else if (checklistCfg.holdAiMcpPublishes && isAutomatedAiMcpPublish(event)) {
            reason = 'Acta Gate: automated AI/MCP publishes are held for Role >= 40 human approval.';
          } else if (!chk.ok) {
            reason = chk.blockingReasons[0] || 'Acta Gate: pre-publish checklist failed.';
          } else if (!record?.approvedDigest) {
            reason = 'Acta Gate: no human-approved content digest found for this entry.';
          } else if (record.approvedDigest !== candidateDigest) {
            reason = 'Acta Gate: content changed since approval (digest mismatch); re-approve before publishing.';
          } else if (
            event?.origin?.source === 'mcp' &&
            record.approvedBy &&
            event.actor?.id &&
            String(record.approvedBy).toLowerCase() === String(event.actor.id).toLowerCase()
          ) {
            reason = 'Acta Gate: MCP publish requires four-eyes approval from a separate human reviewer.';
          } else if (
            !record.stewardOverride &&
            record.requester &&
            record.approvedBy &&
            String(record.requester).toLowerCase() === String(record.approvedBy).toLowerCase()
          ) {
            reason = 'Acta Gate: approval requires a separate reviewer from the requester.';
          } else if (
            settings.clientAttestationMode === 'enforce_for_tenant_claims' &&
            !(record.stewardOverride && record.expressApproval === true && record.art14Attested === true) &&
            Boolean(
              targetContent?.tenantId ||
                targetContent?.tenant_id ||
                targetContent?.room_id ||
                col === 'sigil_claims' ||
                col === 'ec_sigil_claims'
            ) &&
            record.clientAttestedDigest !== candidateDigest
          ) {
            reason = 'Acta Gate: Role 30 Client Attestation of current digest is required for tenant Room claims.';
          }

          if (reason) {
            const boundedReason = clampRejectionReason(reason);
            if (settings.gateMode === 'enforce') {
              return { cancel: true, reason: boundedReason };
            }
            ctx?.log?.warn?.('Acta Gate observe-mode warning', { key, reason: boundedReason });
          }
          return undefined;
        },
        ctx,
      ),
    'content:beforeSchedule': async (event: any, ctx: any) =>
      safeRunPolicyHook(
        'ACTA_SEALS_BEFORE_SCHEDULE',
        async () => (plugin.hooks as any)['content:beforePublish'](event, ctx),
        ctx,
      ),
    'content:afterPublish': async (event: any, ctx: any) =>
      safeRunNonBlockingHook(
        'ACTA_SEALS_AFTER_PUBLISH',
        async () => {
          const targetContent = event?.content && typeof event.content === 'object' ? event.content : event;
          const col = String(event?.collection || targetContent?.collection || 'posts').toLowerCase();
          const entryId = String(targetContent?.id || event?.id || '').trim();
          if (!entryId) return;
          const sealRecord = await getSealsStore(ctx).get(`${col}:${entryId}`);
          await dispatchGovernanceSubmission(ctx, {
            eventType: 'UPSERT_GUARDED',
            collection: col,
            entryId,
            entry: targetContent,
            sealRecord,
          });
        },
        ctx,
      ),
    'content:afterUnpublish': async (event: any, ctx: any) =>
      safeRunNonBlockingHook(
        'ACTA_SEALS_AFTER_UNPUBLISH',
        async () => {
          const targetContent = event?.content && typeof event.content === 'object' ? event.content : event;
          const col = String(event?.collection || targetContent?.collection || 'posts').toLowerCase();
          const entryId = String(targetContent?.id || event?.id || '').trim();
          if (!entryId) return;
          const sealRecord = await getSealsStore(ctx).get(`${col}:${entryId}`);
          await dispatchGovernanceSubmission(ctx, {
            eventType: 'UNPUBLISHED_WITHDRAWN',
            collection: col,
            entryId,
            entry: targetContent,
            sealRecord,
          });
        },
        ctx,
      ),
    'content:afterDelete': async (event: any, ctx: any) =>
      safeRunNonBlockingHook(
        'ACTA_SEALS_AFTER_DELETE',
        async () => {
          const col = String(event?.collection || 'posts').toLowerCase();
          const entryId = String(event?.id || event?.content?.id || '').trim();
          if (!entryId) return;
          await dispatchGovernanceSubmission(ctx, {
            eventType: 'DELETED_TOMBSTONE',
            collection: col,
            entryId,
            entry: event?.content || { id: entryId },
          });
        },
        ctx,
      ),
    cron: async (_event: unknown, ctx: any) =>
      safeRunNonBlockingHook(
        'ACTA_SEALS_CRON',
        async () => {
          const settings = await readPluginSettings(ctx);
          const store = getSealsStore(ctx);
          const rows = await store.listAll(200);
          const nowIso = new Date().toISOString();

          for (const rec of rows) {
            if (!rec || !rec.collection || !rec.entryId) continue;
            const key = `${rec.collection}:${rec.entryId}`;
            const updated = { ...rec };
            let dirty = false;

            if (rec.active && rec.expiresAt && rec.expiresAt <= nowIso) {
              if (settings.autoExpireToDraft && ctx?.content?.getVersioned && ctx?.content?.unpublish) {
                try {
                  const versioned = await ctx.content.getVersioned(rec.collection, rec.entryId);
                  if (versioned?._rev) {
                    await ctx.content.unpublish(rec.collection, rec.entryId, { _rev: versioned._rev });
                    updated.state = 'EXPIRED_UNPUBLISHED';
                  } else {
                    updated.state = 'EXPIRED_DUE';
                  }
                } catch {
                  updated.state = 'EXPIRED_DUE';
                }
              } else {
                updated.state = 'EXPIRED_DUE';
              }
              updated.active = false;
              dirty = true;
            }

            if (updated.due && updated.due <= nowIso && !['VOIDED_ON_DRIFT', 'EXPIRED_UNPUBLISHED', 'EXPIRED_DUE'].includes(updated.state)) {
              updated.reviewOverdue = true;
              if (updated.state === 'APPROVED_GUARDED') {
                updated.state = 'REVIEW_OVERDUE';
              }
              dirty = true;
            }

            if (updated.approvedDigest && ctx?.content?.get && updated.state !== 'VOIDED_ON_DRIFT') {
              try {
                const live = await ctx.content.get(rec.collection, rec.entryId);
                if (live && live.status === 'published') {
                  const liveDigest = await computeActaContentDigestV1(live);
                  if (liveDigest !== updated.approvedDigest) {
                    updated.state = 'VOIDED_ON_DRIFT';
                    dirty = true;
                  }
                }
              } catch {
                // Non-blocking lookup failure in cron
              }
            }

            if (settings.roomLicenseKey && (updated.state === 'SEAL_REQUESTED' || updated.state === 'IN_REVIEW') && updated.requestId) {
              const lastPolledMs = Date.parse(String(updated.lastPolledAt || '')) || 0;
              if (!lastPolledMs || Date.parse(nowIso) - lastPolledMs >= 3_600_000) {
                const httpFetch = ctx?.http?.fetch;
                if (typeof httpFetch === 'function') {
                  try {
                    const statusRes = await httpFetch(
                      `https://vantages.app/api/seal/status?requestId=${encodeURIComponent(String(updated.requestId))}`,
                      { method: 'GET', headers: { Authorization: `Bearer ${settings.roomLicenseKey}` } },
                    );
                    if (statusRes?.ok) {
                      const statusJson = await statusRes.json().catch(() => null);
                      const remoteState = String(statusJson?.status || '').toUpperCase();
                      updated.lastPolledAt = nowIso;
                      if (remoteState === 'SEALED_ACTIVE') {
                        updated.state = 'SEALED_ACTIVE';
                        updated.sealId = statusJson.sealId || updated.sealId || null;
                        updated.badgeUrl = statusJson.badgeUrl || null;
                      } else if (remoteState === 'IN_REVIEW') {
                        updated.state = 'IN_REVIEW';
                      } else if (remoteState === 'REJECTED' || remoteState === 'VOIDED_ON_DRIFT') {
                        updated.state = remoteState;
                      }
                      dirty = true;
                    }
                  } catch {
                    // Retry on next hourly cron window
                  }
                }
              }
            }

            if (dirty) {
              const latestVer = await store.getVersioned(key);
              if (latestVer?.revision != null && latestVer.value) {
                const digestStillMatches = latestVer.value.approvedDigest === rec.approvedDigest;
                const merged = {
                  ...latestVer.value,
                  state: digestStillMatches ? updated.state : latestVer.value.state,
                  active: updated.active,
                  reviewOverdue: updated.reviewOverdue,
                  sealId: updated.sealId || latestVer.value.sealId,
                  badgeUrl: updated.badgeUrl || latestVer.value.badgeUrl,
                  lastPolledAt: updated.lastPolledAt || latestVer.value.lastPolledAt,
                  updatedAt: nowIso,
                };
                await store.compareAndSet(key, latestVer.revision, merged);
              } else {
                updated.updatedAt = nowIso;
                await store.put(key, updated);
              }
              if (updated.state === 'VOIDED_ON_DRIFT' || updated.state === 'EXPIRED_UNPUBLISHED') {
                await dispatchGovernanceSubmission(ctx, {
                  eventType: updated.state === 'VOIDED_ON_DRIFT' ? 'VOIDED_ON_DRIFT' : 'EXPIRED_UNPUBLISHED',
                  collection: rec.collection,
                  entryId: rec.entryId,
                  entry: { id: rec.entryId, title: rec.title, vos_notary_status: updated.state },
                  sealRecord: updated,
                  digest: updated.approvedDigest || null,
                });
              }
            }
          }
        },
        ctx,
      ),
  },
  routes: {
    admin: {
      permission: 'content:read_drafts',
      methods: ['GET', 'POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunBlockRoute('ACTA_SEALS_ADMIN_ROUTE', () => handleAdminRoute(arg1, arg2), arg2),
    },
    'editor/seal': {
      permission: 'content:edit_own',
      methods: ['POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunBlockRoute('ACTA_SEALS_EDITOR_PANEL', () => handleEditorSealRoute(arg1, arg2), arg2),
    },
    'mcp/docket': {
      permission: 'content:read',
      methods: ['POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_DOCKET', () => handleMcpDocketRoute(arg1, arg2), arg2),
    },
    'mcp/submit-approval': {
      permission: 'content:edit_own_drafts',
      methods: ['POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_SUBMIT', () => handleMcpSubmitApprovalRoute(arg1, arg2), arg2),
    },
    'mcp/request-seal': {
      permission: 'content:edit_any',
      methods: ['POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_SEAL', () => handleMcpRequestSealRoute(arg1, arg2), arg2),
    },
    'mcp/changes': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_CHANGES', () => handleMcpChangesRoute(arg1, arg2), arg2),
    },
    'mcp/send-back': {
      permission: 'content:edit_any',
      methods: ['POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_SEND_BACK', () => handleMcpSendBackRoute(arg1, arg2), arg2),
    },
    'mcp/queue': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_MCP_QUEUE', () => handleMcpQueueRoute(arg1, arg2), arg2),
    },
    settings: {
      permission: 'content:edit_any',
      methods: ['GET', 'POST'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_SETTINGS_ROUTE', () => handleSettingsRoute(arg1, arg2), arg2),
    },
    health: {
      public: true,
      methods: ['GET'],
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_HEALTH_ROUTE', () => handleHealthRoute(arg1, arg2), arg2),
    },
    'counter-sign': {
      public: true,
      methods: ['POST'],
      request: { body: 'json', headers: ['x-vos-room-key'] } as any,
      handler: handleCounterSignRoute,
    },
    'hydrate-corpus': {
      public: true,
      methods: ['POST'],
      request: { body: 'text', headers: ['x-vos-room-key'] } as any,
      handler: handleHydrateCorpusRoute,
    },
    'ping-intake': {
      public: true,
      methods: ['POST'],
      request: { body: 'json', headers: ['x-vos-room-key', 'x-vos-domain-key'] } as any,
      handler: (arg1: any, arg2: any) =>
        safeRunJsonRoute('ACTA_SEALS_PING_INTAKE', () => handlePingIntakeRoute(arg1, arg2), arg2),
    },
  },
  mcp: {
    tools: {
      acta_seals_docket_overview: {
        description: 'Inspect pending editorial approvals, review freshness schedule, expiring content, and Hash-Locked seal posture.',
        route: 'mcp/docket',
        input: MCP_DOCKET_INPUT_SCHEMA as any,
        output: MCP_DOCKET_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_submit_for_editorial_approval: {
        description: 'Record a contributor editorial approval handover and RFC 8785 digest request without bypassing Role 50 gates.',
        route: 'mcp/submit-approval',
        input: MCP_SUBMIT_APPROVAL_INPUT_SCHEMA as any,
        output: MCP_SUBMIT_APPROVAL_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_request_notarial_seal: {
        description: 'Submit a four-eyes Chamber 00 / Own Chamber notarial seal request after explicit human steward confirmation.',
        route: 'mcp/request-seal',
        input: MCP_REQUEST_SEAL_INPUT_SCHEMA as any,
        output: MCP_REQUEST_SEAL_OUTPUT_SCHEMA as any,
        destructive: true,
      },
      acta_seals_field_changes: {
        description: 'Compute field-level diff between the approved revision and the current draft of a governed entry.',
        route: 'mcp/changes',
        input: MCP_CHANGES_INPUT_SCHEMA as any,
        output: MCP_CHANGES_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_seals_send_back: {
        description: 'Send a submitted entry back to draft revisions (CHANGES_REQUESTED) with a mandatory editorial reason.',
        route: 'mcp/send-back',
        input: MCP_SEND_BACK_INPUT_SCHEMA as any,
        output: MCP_SEND_BACK_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_seals_approval_queue: {
        description: 'List pending approval, changes-requested, and draft-ahead entries awaiting human review.',
        route: 'mcp/queue',
        input: MCP_QUEUE_INPUT_SCHEMA as any,
        output: MCP_QUEUE_OUTPUT_SCHEMA as any,
        destructive: false,
      },
    },
  },
};

export default plugin;
