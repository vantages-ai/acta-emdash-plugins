/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-ui-and-schemas.ts
 * STAGE-SEN-596A (`GAP-596-05`): Extracted Block Kit UI builders & MCP JSON schemas
 * for `@vantages/acta-seals` so every Ring 1 module stays <= 550 LOC.
 * Pure Web Standards, zero `node:*` or `@vos/core` imports, pure 7-bit ASCII.
 */

import {
  MAX_ROWS,
  addDaysIso,
  summarizeRecordState,
} from './seals-helpers.js';

export function buildSealsNavActions(pagePath: string) {
  return {
    type: 'actions',
    elements: [
      { type: 'button', action_id: 'tab_overview', label: 'Overview', style: pagePath === '/seals' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_approvals', label: 'Approvals & Handover', style: pagePath === '/approvals' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_reviews', label: 'Review Freshness', style: pagePath === '/reviews' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_expiries', label: 'Content Expiry & Drift', style: pagePath === '/expiries' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_snapshots', label: 'Corpus Snapshots', style: pagePath === '/snapshots' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_submissions', label: 'Submissions', style: pagePath === '/submissions' ? 'primary' : undefined },
      { type: 'button', action_id: 'tab_push_settings', label: 'Push Settings', style: pagePath === '/push-settings' ? 'primary' : undefined },
    ],
  };
}

export function buildAdminBlocks(pagePath: string, records: any[], settings: any, nowIso: string) {
  let approvedGuarded = 0;
  let sealedActive = 0;
  let draftAhead = 0;
  let driftOrOverdue = 0;
  let pendingApprovals = 0;

  const sorted = [...records].sort((a, b) => String(b?.updatedAt || '').localeCompare(String(a?.updatedAt || '')));
  for (const r of sorted) {
    const eff = summarizeRecordState(r, nowIso);
    if (eff === 'SEALED_ACTIVE') sealedActive += 1;
    if (eff === 'APPROVED_GUARDED' || eff === 'SEALED_ACTIVE') approvedGuarded += 1;
    if (r?.draftAhead === true || eff === 'DRAFT_AHEAD') draftAhead += 1;
    if (eff === 'PENDING_APPROVAL' || r?.approvalRequested === true) pendingApprovals += 1;
    if (eff === 'VOIDED_ON_DRIFT' || eff === 'REVIEW_OVERDUE' || eff === 'EXPIRED_DUE') driftOrOverdue += 1;
  }

  const navActions = buildSealsNavActions(pagePath);

  let headerText = 'Acta Seals Overview';
  let filtered = sorted;
  if (pagePath === '/approvals') {
    headerText = 'Approvals & Handover Queue';
    filtered = sorted.filter((r) => ['PENDING_APPROVAL', 'SEAL_REQUESTED'].includes(summarizeRecordState(r, nowIso)) || r?.draftAhead === true || r?.approvalRequested === true);
  } else if (pagePath === '/reviews') {
    headerText = 'Review Freshness Schedule';
    filtered = [...sorted].filter((r) => Boolean(r?.due)).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  } else if (pagePath === '/expiries') {
    headerText = 'Content Expiry & Drift Log';
    filtered = sorted.filter((r) => Boolean(r?.expiresAt) || ['VOIDED_ON_DRIFT', 'EXPIRED_DUE', 'EXPIRED_UNPUBLISHED'].includes(summarizeRecordState(r, nowIso)));
  } else if (pagePath === '/snapshots') {
    headerText = 'Corpus Snapshot & Drift Diff';
    filtered = sorted;
  }

  const watchedLabel =
    settings.watchedSource === 'schema:read'
      ? `Auto (${settings.watchedCollections.length} via schema:read)`
      : settings.watchedCollections.join(', ');
  const blocks: any[] = [
    { type: 'header', text: headerText },
    {
      type: 'context',
      text: `Mode: ${settings.gateMode.toUpperCase()} | Watched: ${watchedLabel} | Interval: ${settings.reviewIntervalDays}d | Tier: ${settings.roomLicenseKey ? 'Licensed Clearinghouse' : 'Starter (Local Zero-Egress)'}`,
    },
    navActions,
    {
      type: 'stats',
      items: [
        { label: 'Approved & Guarded', value: approvedGuarded },
        { label: 'Reviewed Seals (ESL)', value: sealedActive },
        { label: 'Draft Ahead', value: draftAhead },
        { label: 'Drift / Overdue', value: driftOrOverdue },
      ],
    },
  ];

  const rows = filtered.slice(0, MAX_ROWS).map((r) => {
    const eff = summarizeRecordState(r, nowIso);
    const snapDigest = String(r?.approvedDigest || 'UNSEALED').slice(0, 12);
    const stateLabel = pagePath === '/snapshots'
      ? `${eff} | ${snapDigest}${r?.draftAhead ? ' -> DRIFT' : ''}`
      : r?.draftAhead ? `${eff} + DRAFT_AHEAD` : eff;
    return {
      entry: String(r?.title || r?.entryId || 'entry'),
      collection: String(r?.collection || 'posts'),
      state: stateLabel,
      due: String(r?.expiresAt || r?.due || '-').slice(0, 10),
      inspect: r?.entryId
        ? { type: 'link', label: 'Open', target: { kind: 'content', collection: String(r.collection || 'posts'), id: String(r.entryId) } }
        : { type: 'link', label: 'Settings', target: { kind: 'plugin-settings' } },
    };
  });

  if (rows.length === 0) {
    blocks.push({
      type: 'empty',
      title: `No records in ${headerText}`,
      description: `Open any saved content entry to request human approval or inspect digest lock state. (${pendingApprovals} pending).`,
      size: 'base',
    });
  } else {
    blocks.push({
      type: 'table',
      page_action_id: `acta_seals_${pagePath.slice(1)}`,
      columns: [
        { key: 'entry', label: 'Entry' },
        { key: 'collection', label: 'Collection' },
        { key: 'state', label: 'Status', format: 'badge' },
        { key: 'due', label: 'Review / Expiry' },
        { key: 'inspect', label: '', format: 'element' },
      ],
      rows,
    });
  }

  blocks.push({
    type: 'accordion',
    label: 'How Hash-Locked Publishing & Reviewed Seals Work',
    default_open: false,
    blocks: [
      {
        type: 'context',
        text: 'Approved entries lock the exact RFC 8785 SHA-256 content digest across API, MCP, Visual Editor, and Scheduler publishes. Draft edits mark DRAFT_AHEAD privately without voiding live entries. Technical evidence only; humans remain accountable.',
      },
    ],
  });

  blocks.push({
    type: 'actions',
    elements: [
      { type: 'link', label: 'Configure Acta Gate', target: { kind: 'plugin-settings' }, appearance: 'primary' },
      { type: 'link', label: 'Verify on vantages.app', target: { kind: 'external', url: 'https://vantages.app/governance' }, appearance: 'inline' },
    ],
  });

  return blocks;
}

export function buildEditorPanelBlocks(params: {
  entryRef: { collection: string; id: string };
  record: any;
  liveEntry: any;
  liveDigest: string | null;
  draftDigest: string | null;
  settings: any;
  canApproveFourEyes: boolean;
  canReviewOrSeal?: boolean;
  isSteward?: boolean;
  actorRoleLevel?: number;
  isClientLead?: boolean;
  nowIso: string;
}) {
  const {
    entryRef,
    record,
    liveEntry,
    liveDigest,
    draftDigest,
    settings,
    canApproveFourEyes,
    canReviewOrSeal = true,
    isSteward = false,
    actorRoleLevel = isSteward ? 50 : canReviewOrSeal ? 40 : 20,
    isClientLead = actorRoleLevel === 30,
    nowIso,
  } = params;
  const keyLabel = `${entryRef.collection}:${entryRef.id}`;
  const effState = summarizeRecordState(record, nowIso);
  const digestMatch = Boolean(record?.approvedDigest && draftDigest && record.approvedDigest === draftDigest);

  const clientAttestLabel = record?.clientAttestedBy
    ? `Attested by ${String(record.clientAttestedBy)} (${record.clientAttestedDigest === draftDigest ? 'exact match' : 'stale draft'})`
    : settings.clientAttestationMode === 'enforce_for_tenant_claims'
      ? 'Required on tenant claims (pending Role 30)'
      : 'None recorded (advisory)';

  const blocks: any[] = [
    { type: 'header', text: 'Acta Seals & Approval' },
    {
      type: 'fields',
      fields: [
        { label: 'Entry', value: `${String(liveEntry?.title || keyLabel)} (${entryRef.collection})` },
        { label: 'Status', value: record?.draftAhead ? `${effState} (DRAFT_AHEAD)` : effState },
        { label: 'Approved Digest Match', value: digestMatch ? 'Yes (exact match)' : 'No (review required before publish)' },
        { label: 'Reviewer', value: String(record?.approvedBy || record?.requester || 'None recorded') },
        ...(record?.clientAttestedBy || settings.clientAttestationMode !== 'off'
          ? [{ label: 'Client Attestation (Role 30)', value: clientAttestLabel }]
          : []),
      ],
    },
  ];

  if (!record?.approvedDigest && settings.gateMode === 'enforce') {
    blocks.push({
      type: 'banner',
      variant: 'alert',
      title: 'Enforce mode active',
      description: 'Publishing is blocked across API, MCP, and editor until this exact content digest is approved.',
    });
  }

  if (!isSteward) {
    blocks.push({
      type: 'form',
      block_id: 'acta_seal_review_form',
      fields: [
        { type: 'date_input', action_id: 'due', label: 'Next Review Date', initial_value: String(record?.due || addDaysIso(nowIso, settings.reviewIntervalDays)).slice(0, 10) },
        { type: 'date_input', action_id: 'expiresAt', label: 'Optional Expiry Date', initial_value: String(record?.expiresAt || '').slice(0, 10) },
        { type: 'text_input', action_id: 'note', label: 'Approval / Handover Note', initial_value: String(record?.note || '') },
      ],
      submit: { action_id: 'request_approval', label: 'Request Approval' },
    });
  }

  if (isClientLead) {
    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'button',
          action_id: 'client_attest_digest',
          label: 'Client Attest Current Digest (Role 30)',
          style: 'primary',
        },
      ],
    });
  }

  const requestSealElement = settings.roomLicenseKey
    ? record?.approvedDigest && record?.state !== 'SEALED_ACTIVE'
      ? { type: 'button', action_id: 'request_notarial_seal', label: record?.state === 'SEAL_REQUESTED' ? 'Notarial Seal Requested' : 'Request Notarial Seal' }
      : { type: 'link', label: record?.sealId ? `Sealed: ${record.sealId}` : 'Approve digest before seal request', target: { kind: 'plugin-page', path: '/seals' }, appearance: 'inline' }
    : { type: 'link', label: 'Configure Room License for Notarial Seal', target: { kind: 'plugin-settings' }, appearance: 'inline' };

  if (isSteward) {
    if (digestMatch) {
      blocks.push({
        type: 'context',
        text: 'Role 50 Art. 14 oversight complete: current digest is approved and hash-locked.',
      });
      blocks.push({
        type: 'actions',
        elements: [requestSealElement],
      });
    } else {
      blocks.push({
        type: 'form',
        block_id: 'acta_seal_express_approve_form',
        fields: [
          {
            type: 'checkbox',
            action_id: 'art14_express_confirm',
            label: 'EU AI Act Art. 14 Confirmation',
            options: [
              {
                value: 'confirmed',
                label: 'I confirm Art. 14 human oversight review for this exact content digest (Role 50 Steward Express Approve).',
              },
            ],
          },
          {
            type: 'text_input',
            action_id: 'express_note',
            label: 'Art. 14 Express Audit Note (optional)',
            initial_value: String(record?.note || ''),
          },
        ],
        submit: { action_id: 'express_approve_digest', label: 'Express Approve (Role 50 Art. 14)' },
      });
      blocks.push({
        type: 'actions',
        elements: [requestSealElement],
      });
    }
  } else if (canReviewOrSeal) {
    if (!canApproveFourEyes) {
      blocks.push({
        type: 'context',
        text: 'Four-Eyes active (Role 40): another contributor or Client Ops Lead must request approval before you can approve this digest.',
      });
    } else {
      blocks.push({
        type: 'actions',
        elements: [
          {
            type: 'button',
            action_id: 'approve_digest',
            label: 'Approve Current Digest',
            style: 'primary',
          },
          requestSealElement,
        ],
      });
    }
  }

  blocks.push({
    type: 'accordion',
    label: 'Cryptographic Digest Details (RFC 8785 / SHA-256)',
    default_open: false,
    blocks: [
      {
        type: 'context',
        text: `Draft: ${draftDigest || 'n/a'} | Live: ${liveDigest || 'n/a'} | Approved: ${record?.approvedDigest || 'none'}`,
      },
    ],
  });

  return blocks;
}

export const MCP_DOCKET_INPUT_SCHEMA = { type: 'object', additionalProperties: false, properties: { collection: { type: 'string', description: 'Optional collection slug filter (posts, pages, docs, atlas, listings, sigils).' }, state: { type: 'string', description: 'Optional seal/review state filter (PENDING_APPROVAL, APPROVED_GUARDED, SEALED_ACTIVE, VOIDED_ON_DRIFT, REVIEW_OVERDUE, EXPIRED_DUE).' }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 } } } as const;
export const MCP_SUBMIT_APPROVAL_INPUT_SCHEMA = { type: 'object', additionalProperties: false, required: ['collection', 'entryId'], properties: { collection: { type: 'string', minLength: 1 }, entryId: { type: 'string', minLength: 1 }, due: { type: 'string', description: 'Optional ISO-8601 or YYYY-MM-DD review date.' }, expiresAt: { type: 'string', description: 'Optional ISO-8601 or YYYY-MM-DD expiry date.' }, note: { type: 'string', maxLength: 500 } } } as const;
export const MCP_REQUEST_SEAL_INPUT_SCHEMA = { type: 'object', additionalProperties: false, required: ['collection', 'entryId', 'approverName', 'approverEmail', 'art14AffidavitAccepted'], properties: { collection: { type: 'string', minLength: 1 }, entryId: { type: 'string', minLength: 1 }, approverName: { type: 'string', minLength: 1 }, approverEmail: { type: 'string', minLength: 3 }, art14AffidavitAccepted: { type: 'boolean' } } } as const;
export const MCP_DOCKET_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    pluginId: { type: 'string' },
    gateMode: { type: 'string' },
    watchedCollections: { type: 'array', items: { type: 'string' } },
    counts: {
      type: 'object',
      properties: {
        total: { type: 'integer' },
        pendingApproval: { type: 'integer' },
        approvedGuarded: { type: 'integer' },
        sealedActive: { type: 'integer' },
        voidedOrOverdue: { type: 'integer' },
      },
    },
    items: { type: 'array' },
  },
} as const;
export const MCP_SUBMIT_APPROVAL_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    key: { type: 'string' },
    state: { type: 'string' },
    draftAhead: { type: 'boolean' },
    requestedDigest: { type: 'string' },
    requester: { type: 'string' },
  },
} as const;
export const MCP_REQUEST_SEAL_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    key: { type: 'string' },
    requestId: { type: 'string' },
    state: { type: 'string' },
  },
} as const;
