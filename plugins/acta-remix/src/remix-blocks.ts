/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-remix/src/remix-blocks.ts
 * STAGE-SEN-599: Block Kit UI builders for `@vantages/acta-remix` v1.9.0
 * (Templates | Drafts | Dockets tabs + hash-locked versioned remix_templates UI).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import {
  REMIX_PLUGIN_ID,
  REMIX_STAGES,
  REMIX_VERSION,
  type RemixDraftRecord,
  type RemixTemplateRecord,
} from './remix-crypto.js';

export type RemixAdminTab = 'templates' | 'drafts' | 'dockets';

const MAX_ROWS = 12;

function buildTabNavBlock(activeTab: RemixAdminTab): any {
  return {
    type: 'actions',
    elements: [
      {
        type: 'button',
        action_id: 'tab_templates',
        label: 'Templates',
        appearance: activeTab === 'templates' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_drafts',
        label: 'Drafts',
        appearance: activeTab === 'drafts' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_dockets',
        label: 'Dockets',
        appearance: activeTab === 'dockets' ? 'primary' : 'secondary',
      },
    ],
  };
}

export function buildRemixAdminBlocks(params: {
  activeTab: RemixAdminTab;
  templates: RemixTemplateRecord[];
  drafts: RemixDraftRecord[];
  dockets: Array<{ title: string; tier: string; state: string }>;
  conflictBanner?: string;
}): any[] {
  const { activeTab, templates, drafts, dockets, conflictBanner } = params;
  const blocks: any[] = [
    { type: 'header', text: 'Acta Remix Studio (E1..E6 Draft Clamp & Hash-Lock)' },
    {
      type: 'context',
      text: `@vantages/acta-remix (${REMIX_PLUGIN_ID} v${REMIX_VERSION}) | Role 20 contributors are clamped to DRAFT_UNSEALED candidates only; Role >= 40 Steward approves Art. 14.`,
    },
    buildTabNavBlock(activeTab),
  ];

  if (conflictBanner) {
    blocks.push({
      type: 'banner',
      variant: 'alert',
      title: 'HASH_LOCK_CONFLICT',
      description: conflictBanner,
    });
  }

  if (activeTab === 'templates') {
    blocks.push({
      type: 'stats',
      items: [
        { label: 'Versioned Templates', value: templates.length },
        { label: 'Unsealed Drafts', value: drafts.length },
        { label: 'Clamp Status', value: 'DRAFT_UNSEALED' },
      ],
    });
    if (templates.length > 0) {
      blocks.push({
        type: 'table',
        page_action_id: 'acta_remix_templates_table',
        columns: [
          { key: 'templateKey', label: 'Template Key' },
          { key: 'version', label: 'Version' },
          { key: 'stage', label: 'Stage' },
          { key: 'notaryState', label: 'Notary State', format: 'badge' },
          { key: 'hashLock', label: 'Hash-Lock Prefix' },
        ],
        rows: templates.slice(0, MAX_ROWS).map((t) => ({
          templateKey: t.templateKey,
          version: `v${t.version}${t.builtIn ? ' (seed)' : ''}`,
          stage: t.stage,
          notaryState: t.vos_notary_status,
          hashLock: t.hashLockSha256.slice(0, 16),
        })),
      });
    }
    blocks.push({
      type: 'form',
      block_id: 'remix_create_template_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'template_key',
          label: 'Template Key (a-z, 0-9, -, _)',
          placeholder: 'e3_high_risk_dossier',
        },
        {
          type: 'select',
          action_id: 'stage',
          label: 'Evidence Stage (E1..E6)',
          initial_value: 'E3_GAP_ANALYSIS',
          options: REMIX_STAGES.map((s) => ({ label: s, value: s })),
        },
        {
          type: 'text_input',
          action_id: 'title',
          label: 'Template Title',
          placeholder: 'Annex III High-Risk Evidence Template',
        },
        {
          type: 'text_input',
          action_id: 'body_template',
          label: 'Markdown Template Body',
          multiline: true,
          placeholder: '## Scope & Art. 9 Controls\n- Risk mitigation summary...',
        },
        {
          type: 'text_input',
          action_id: 'expected_parent_hash',
          label: 'Expected Parent Hash-Lock (optional optimistic lock)',
          placeholder: 'leave blank for first version or enter prior sha256',
        },
      ],
      submit: { action_id: 'save_template_version', label: 'Create Versioned Draft Template' },
    });
    return blocks;
  }

  if (activeTab === 'drafts') {
    blocks.push({
      type: 'form',
      block_id: 'remix_create_draft_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'draft_title',
          label: 'Draft Candidate Title',
          placeholder: 'Q4 Compliance Evidence Draft',
        },
        {
          type: 'text_input',
          action_id: 'template_key',
          label: 'Bind Template Key (optional)',
          placeholder: 'e1_intake_gbom',
        },
        {
          type: 'text_input',
          action_id: 'idempotency_key',
          label: 'Idempotency Key (8-64 chars, optional)',
          placeholder: 'draft_idem_2026_001',
        },
      ],
      submit: { action_id: 'create_remix_draft', label: 'Create DRAFT_UNSEALED Candidate' },
    });
    if (drafts.length > 0) {
      blocks.push({
        type: 'table',
        page_action_id: 'acta_remix_drafts_table',
        columns: [
          { key: 'draftId', label: 'Draft ID' },
          { key: 'title', label: 'Title' },
          { key: 'templateKey', label: 'Template' },
          { key: 'state', label: 'Notary State', format: 'badge' },
        ],
        rows: drafts.slice(0, MAX_ROWS).map((d) => ({
          draftId: d.draftId,
          title: d.title,
          templateKey: d.templateKey || '-',
          state: d.vos_notary_status,
        })),
      });
    } else {
      blocks.push({
        type: 'section',
        text: 'No contributor drafts persisted yet for this tenant.',
      });
    }
    return blocks;
  }

  blocks.push(
    dockets.length > 0
      ? {
          type: 'table',
          page_action_id: 'acta_remix_page',
          columns: [
            { key: 'title', label: 'Governed System' },
            { key: 'tier', label: 'Risk Tier' },
            { key: 'state', label: 'Notary State', format: 'badge' },
          ],
          rows: dockets.slice(0, MAX_ROWS),
        }
      : { type: 'section', text: 'No governed system modules available in current sandbox scope.' },
  );
  return blocks;
}
