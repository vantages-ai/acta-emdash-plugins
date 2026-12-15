/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-editor-panel.ts
 * STAGE-SEN-605 (P1-S3): Saved-entry collaboration panel using EmDash native
 * `admin.editor-draft:read` and `admin.editor-draft:patch` boundaries.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import { answerStewardGroundedQuery } from './steward-ask-index.js';
import { computeSubjectHash, type StewardSettings } from './steward-crypto.js';
import {
  createAttestationEnvelope,
  listAuditEvents,
  listEnvelopes,
  listTemplates,
  readStewardByokSecret,
  readStewardSettings,
  recordAttestationOnEnvelope,
  revokeAttestationEnvelope,
  saveCustomTemplate,
} from './steward-store.js';
import {
  buildStewardAdminBlocks,
  buildStewardRole40BannerBlocks,
  buildStewardWidgetBlocks,
  type StewardAdminTab,
} from './steward-blocks.js';
import { GOVERNANCE_10_ACTION_PLAYBOOKS } from './steward-mcp-connect.js';

function isConsentCheckedHelper(raw: unknown): boolean {
  if (raw === true || raw === 'true' || raw === 'confirmed') return true;
  if (Array.isArray(raw)) return raw.includes('confirmed') || raw.includes(true);
  return false;
}

export async function handleStewardAdminRoute(params: {
  ctx: any;
  input: any;
  ui: any;
  actor: any;
  actorRole: number;
  isPlatformAdmin: boolean;
  hasActor: boolean;
  actorId: string;
  tenantId: string;
}) {
  const { ctx, input, ui, actorRole, isPlatformAdmin, hasActor, actorId, tenantId } = params;
  const nowIso = new Date().toISOString();
  const page = String(input?.page || '');
  const isWidget = page.startsWith('widget:') || ui?.surface === 'dashboard-widget' || Boolean(ctx?.widget);

  let colsCount = 0;
  try {
    const cols = await ctx?.schema?.listCollections?.();
    colsCount = Array.isArray(cols) ? cols.length : 0;
  } catch {
    colsCount = 0;
  }

  const settings = await readStewardSettings(ctx);
  const actionId = String(input?.action_id || '');
  const values = (input?.values && typeof input.values === 'object' ? input.values : {}) as Record<string, any>;

  if (isWidget) {
    const [templates, envelopes] = await Promise.all([
      listTemplates(ctx, tenantId, nowIso),
      listEnvelopes(ctx, tenantId, nowIso),
    ]);
    const activeArt4Count = envelopes.filter((e) => e.templateKind === 'art4' && e.status === 'ACTIVE').length;
    return { blocks: buildStewardWidgetBlocks({ activeArt4Count, templateCount: templates.length, colsCount }) };
  }

  const wantsPortableTab =
    actionId === 'tab_assistant' ||
    actionId === 'tab_playbooks' ||
    actionId === 'tab_connect' ||
    actionId === 'send_assistant_prompt' ||
    actionId.startsWith('run_pb_') ||
    input?.tab === 'assistant' ||
    input?.tab === 'playbooks' ||
    input?.tab === 'connect';

  if (hasActor && actorRole < 40 && !isPlatformAdmin && !wantsPortableTab) {
    const actorHash = await computeSubjectHash(actorId);
    let toast: { type: 'success' | 'error'; message: string } | undefined;
    if (actionId === 'record_attestation') {
      const envelopeId = String(values.envelope_id || '').trim();
      const existingEnvelopes = await listEnvelopes(ctx, tenantId, nowIso);
      const target = existingEnvelopes.find((e) => e.id === envelopeId && e.subjectHash === actorHash);
      if (!target) {
        toast = { type: 'error', message: 'You may only attest your own pending Art. 4 envelope.' };
      } else {
        const res = await recordAttestationOnEnvelope(
          ctx,
          tenantId,
          actorId,
          { envelopeId, consentConfirmed: isConsentCheckedHelper(values.consent_confirmed) },
          nowIso,
        );
        toast = { type: res.ok ? 'success' : 'error', message: res.message };
      }
    }
    const updatedEnvelopes = await listEnvelopes(ctx, tenantId, nowIso);
    const ownPending = updatedEnvelopes.filter((e) => e.subjectHash === actorHash && e.status === 'PENDING');
    const blocks = buildStewardRole40BannerBlocks(ownPending, settings);
    return toast ? { blocks, toast } : { blocks };
  }

  const isStewardOrEditor = hasActor && (actorRole >= 40 || isPlatformAdmin);
  let activeTab: StewardAdminTab = isStewardOrEditor ? 'envelopes' : 'assistant';
  if (actionId === 'tab_assistant' || actionId === 'send_assistant_prompt') activeTab = 'assistant';
  else if (actionId === 'tab_playbooks') activeTab = 'playbooks';
  else if (actionId.startsWith('run_pb_')) activeTab = 'assistant';
  else if (actionId === 'tab_connect') activeTab = 'connect';
  else if (isStewardOrEditor && (actionId === 'tab_templates' || actionId === 'save_template')) activeTab = 'templates';
  else if (isStewardOrEditor && actionId === 'tab_settings') activeTab = 'settings';
  else if (input?.tab === 'assistant' || input?.tab === 'playbooks' || input?.tab === 'connect') {
    activeTab = input.tab;
  } else if (isStewardOrEditor && (input?.tab === 'templates' || input?.tab === 'settings' || input?.tab === 'envelopes')) {
    activeTab = input.tab;
  }

  let toast: { type: 'success' | 'error'; message: string } | undefined;
  let lastAskResult: Awaited<ReturnType<typeof answerStewardGroundedQuery>> | null = null;
  const aiApiKey = await readStewardByokSecret(ctx);

  if (actionId === 'send_assistant_prompt' || actionId.startsWith('run_pb_')) {
    let promptText = '';
    if (actionId.startsWith('run_pb_')) {
      const pbId = actionId.slice('run_pb_'.length).trim();
      const pb = GOVERNANCE_10_ACTION_PLAYBOOKS.find((p) => p.id === pbId);
      promptText = pb ? pb.prompt : '';
    } else {
      promptText = String(values.assistant_prompt || '').trim();
    }
    if (!promptText) {
      toast = { type: 'error', message: 'Enter a governance prompt first.' };
    } else {
      lastAskResult = await answerStewardGroundedQuery(ctx, promptText, settings, aiApiKey);
      toast = { type: 'success', message: `Answered (${lastAskResult.mode}, 0 Cr platform fee).` };
    }
  }

  const isMutationAction =
    actionId === 'create_envelope' ||
    actionId === 'record_attestation' ||
    actionId.startsWith('revoke_envelope_') ||
    actionId === 'save_template';

  if (isMutationAction && (!hasActor || (actorRole < 40 && !isPlatformAdmin))) {
    toast = { type: 'error', message: 'STEWARD_ROLE_40_REQUIRED: Authenticated Role >= 40 actor required for mutations.' };
  } else if (actionId === 'create_envelope') {
    const res = await createAttestationEnvelope(
      ctx, tenantId, actorId,
      { templateId: String(values.template_id || 'tpl_art4_ai_literacy'), subjectId: String(values.subject_id || ''), note: String(values.note || '') },
      nowIso,
    );
    toast = { type: res.ok ? 'success' : 'error', message: res.message };
  } else if (actionId === 'record_attestation') {
    const res = await recordAttestationOnEnvelope(
      ctx, tenantId, actorId,
      { envelopeId: String(values.envelope_id || '').trim(), consentConfirmed: isConsentCheckedHelper(values.consent_confirmed) },
      nowIso,
    );
    toast = { type: res.ok ? 'success' : 'error', message: res.message };
  } else if (actionId.startsWith('revoke_envelope_')) {
    const envelopeId = actionId.slice('revoke_envelope_'.length).trim();
    const res = await revokeAttestationEnvelope(
      ctx, tenantId, actorId,
      { envelopeId, reason: 'Revoked by Steward in Admin UI' },
      nowIso,
    );
    toast = { type: res.ok ? 'success' : 'error', message: res.message };
  } else if (actionId === 'save_template') {
    const res = await saveCustomTemplate(
      ctx, tenantId, actorId,
      { kind: String(values.template_kind || 'art4'), title: String(values.template_title || ''), summary: String(values.template_title || ''), bodyText: String(values.template_body || '') },
      nowIso,
    );
    toast = { type: res.ok ? 'success' : 'error', message: res.message };
  }

  const [templates, envelopes, auditEvents] = await Promise.all([
    listTemplates(ctx, tenantId, nowIso),
    listEnvelopes(ctx, tenantId, nowIso),
    listAuditEvents(ctx, tenantId),
  ]);

  const blocks = buildStewardAdminBlocks({
    activeTab, templates, envelopes, auditEvents, settings, colsCount,
    hasByokKey: Boolean(aiApiKey), lastAskResult, isStewardOrEditor,
  });
  return toast ? { blocks, toast } : { blocks };
}

export async function handleStewardEditorAssistantRoute(params: {
  ctx: any;
  input: any;
  ui: any;
  user: any;
  settings: StewardSettings & { authorityMode?: string; aiProvider?: string; aiModel?: string; siteOrigin?: string };
  aiApiKey?: string | null;
}) {
  const { ctx, input, ui, user, settings, aiApiKey } = params;
  const entryRef = ui?.entry;
  if (!entryRef?.collection || !entryRef?.id) {
    return {
      blocks: [
        {
          type: 'empty',
          title: 'Save entry first',
          description: 'Acta Steward Assistant attaches to saved entries with a collection and entry ID.',
        },
      ],
    };
  }

  const rawRole = String(user?.role ?? '').trim().toLowerCase();
  const roleLevel = Number(
    user?.roleLevel ??
      (rawRole === 'admin' ? 50 : rawRole === 'editor' ? 40 : rawRole === 'author' ? 30 : rawRole === 'contributor' ? 20 : 0),
  );
  if (roleLevel < 20) {
    return {
      blocks: [
        {
          type: 'banner',
          variant: 'error',
          title: 'Permission denied',
          description: 'Role >= 20 contributor authority is required for Acta Steward Assistant.',
        },
      ],
    };
  }

  const col = String(entryRef.collection).toLowerCase();
  const entryId = String(entryRef.id);
  const actionId = String(input?.action_id || '');
  const instruction = String(input?.values?.instruction || '').replace(/[^\x20-\x7E]/g, ' ').trim().slice(0, 500);
  const authorityMode = settings.authorityMode === 'read_only' ? 'read_only' : 'propose_with_approval';

  let toast: { type: 'success' | 'error'; message: string } | undefined;
  let patch: Record<string, unknown> | undefined;
  let guidanceText = '';

  if (input?.type === 'form_submit' && actionId === 'collaborate_entry_patch') {
    if (!instruction) {
      toast = { type: 'error', message: 'Enter a compliance or copy instruction first.' };
    } else {
      const qa = await answerStewardGroundedQuery(ctx, `${col} ${entryId}: ${instruction}`, settings, aiApiKey);
      guidanceText = qa.answer;
      if (authorityMode === 'read_only') {
        toast = { type: 'error', message: 'AUTHORITY_READ_ONLY: Switch Steward authorityMode to propose_with_approval to preview draft patches.' };
      } else {
        const draftSummary = typeof input?.draft?.summary === 'string' ? input.draft.summary : '';
        const proposedSummary = `${draftSummary ? `${draftSummary.trim()} ` : ''}[Steward Note: ${instruction.slice(0, 120)}]`.trim();
        patch = {
          type: 'editor-draft-patch',
          operations: [{ op: 'set', field: 'summary', value: proposedSummary }],
        };
        toast = { type: 'success', message: 'Proposed draft patch for human review (dirty only, never auto-saved).' };
      }
    }
  }

  const blocks: any[] = [
    { type: 'header', text: 'Acta Steward Editor Assistant' },
    {
      type: 'fields',
      fields: [
        { label: 'Target Entry', value: `${col}/${entryId}` },
        { label: 'Authority Mode', value: authorityMode },
        { label: 'Caller Role', value: `Role ${roleLevel}` },
      ],
    },
    {
      type: 'form',
      block_id: 'steward_editor_assistant_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'instruction',
          label: `Ask Steward about ${col}/${entryId}`,
          placeholder: 'Add EU AI Act Art. 14 oversight disclosure or NOT_CHECKED note...',
        },
      ],
      submit: {
        action_id: 'collaborate_entry_patch',
        label: authorityMode === 'read_only' ? 'Ask Read-Only' : 'Propose Draft Patch',
      },
    },
  ];

  if (guidanceText) {
    blocks.push({ type: 'section', text: guidanceText.slice(0, 800) });
  }

  return {
    blocks,
    ...(toast ? { toast } : {}),
    ...(patch ? { patch } : {}),
  };
}
