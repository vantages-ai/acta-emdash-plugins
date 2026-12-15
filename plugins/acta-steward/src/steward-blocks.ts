/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-blocks.ts
 * STAGE-SEN-598: Block Kit UI builders for `@vantages/acta-steward` v1.9.0
 * (Envelopes | Templates | Settings tabs + dashboard widget + Role < 40 guard).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import {
  CONTRIBUTOR_MODULES,
  STEWARD_PLUGIN_ID,
  STEWARD_VERSION,
  type StewardSettings,
  type StewardTemplateRecord,
} from './steward-crypto.js';
import type { StewardAuditEvent, StewardEnvelopeRecord } from './steward-store.js';
import type { StewardAskResult } from './steward-ask-index.js';
import { GOVERNANCE_10_ACTION_PLAYBOOKS, buildTripleMcpConnectBundle } from './steward-mcp-connect.js';

export type StewardAdminTab = 'envelopes' | 'assistant' | 'playbooks' | 'connect' | 'templates' | 'settings';

const MAX_ROWS = 12;

export function buildStewardWidgetBlocks(params: {
  activeArt4Count: number;
  templateCount: number;
  colsCount: number;
}): any[] {
  return [
    {
      type: 'stats',
      items: [
        { label: 'Active Art. 4 Attestations', value: params.activeArt4Count },
        { label: 'Attestation Templates', value: params.templateCount },
        { label: 'Collections Visible', value: params.colsCount },
      ],
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'link',
          label: 'Open /courses Academy',
          target: { kind: 'external', url: 'https://vantages.app/courses' },
          appearance: 'primary',
        },
      ],
    },
  ];
}

export function buildStewardRole40BannerBlocks(ownPendingEnvelopes: StewardEnvelopeRecord[], settings: StewardSettings): any[] {
  const blocks: any[] = [
    {
      type: 'banner',
      variant: 'alert',
      title: 'STEWARD_ROLE_40_REQUIRED',
      description:
        'Role >= 40 Steward/Editor required for full Acta Steward administration. Dashboard widgets, Art. 4 /courses, and self-attestation of your own pending envelopes remain accessible for Role >= 20.',
    },
  ];
  if (ownPendingEnvelopes.length > 0) {
    const first = ownPendingEnvelopes[0];
    blocks.push({
      type: 'form',
      block_id: 'steward_self_attest_form',
      fields: [
        {
          type: 'select',
          action_id: 'envelope_id',
          label: 'Pending Attestation Envelope',
          initial_value: first.id,
          options: ownPendingEnvelopes.slice(0, MAX_ROWS).map((e) => ({
            label: `${e.templateTitle} (${e.id})`,
            value: e.id,
          })),
        },
        {
          type: 'checkbox',
          action_id: 'consent_confirmed',
          label: `Consent v${settings.consentVersion}`,
          options: [{ label: settings.consentWording.slice(0, 140), value: 'confirmed' }],
        },
      ],
      submit: { action_id: 'record_attestation', label: 'Record Attestation' },
    });
  }
  blocks.push({
    type: 'actions',
    elements: [
      {
        type: 'link',
        label: 'Open /courses Academy',
        target: { kind: 'external', url: 'https://vantages.app/courses' },
        appearance: 'primary',
      },
    ],
  });
  return blocks;
}

function buildTabNavBlock(activeTab: StewardAdminTab, isStewardOrEditor = true): any {
  return {
    type: 'actions',
    elements: [
      {
        type: 'button',
        action_id: 'tab_assistant',
        label: 'Acta Assistant',
        appearance: activeTab === 'assistant' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_playbooks',
        label: 'Playbooks (A0..A5)',
        appearance: activeTab === 'playbooks' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_connect',
        label: 'Triple-MCP Connect',
        appearance: activeTab === 'connect' ? 'primary' : 'secondary',
      },
      ...(isStewardOrEditor
        ? [
            {
              type: 'button',
              action_id: 'tab_envelopes',
              label: 'Envelopes',
              appearance: activeTab === 'envelopes' ? 'primary' : 'secondary',
            },
            {
              type: 'button',
              action_id: 'tab_templates',
              label: 'Templates',
              appearance: activeTab === 'templates' ? 'primary' : 'secondary',
            },
            {
              type: 'button',
              action_id: 'tab_settings',
              label: 'Settings',
              appearance: activeTab === 'settings' ? 'primary' : 'secondary',
            },
          ]
        : []),
      {
        type: 'link',
        label: 'Open /courses Academy',
        target: { kind: 'external', url: 'https://vantages.app/courses' },
        appearance: 'secondary',
      },
    ],
  };
}

export function buildStewardAdminBlocks(params: {
  activeTab: StewardAdminTab;
  templates: StewardTemplateRecord[];
  envelopes: StewardEnvelopeRecord[];
  auditEvents: StewardAuditEvent[];
  settings: StewardSettings;
  colsCount: number;
  hasByokKey?: boolean;
  lastAskResult?: StewardAskResult | null;
  isStewardOrEditor?: boolean;
}): any[] {
  const {
    activeTab,
    templates,
    envelopes,
    auditEvents,
    settings,
    colsCount,
    hasByokKey = false,
    lastAskResult = null,
    isStewardOrEditor = true,
  } = params;
  const activeCount = envelopes.filter((e) => e.status === 'ACTIVE').length;
  const pendingCount = envelopes.filter((e) => e.status === 'PENDING').length;
  const expiredCount = envelopes.filter((e) => e.status === 'EXPIRED').length;

  const blocks: any[] = [
    { type: 'header', text: 'Acta Steward: Art. 4, Assistant BYOK & Triple-MCP Connect' },
    {
      type: 'context',
      text: `@vantages/acta-steward (${STEWARD_PLUGIN_ID} v${STEWARD_VERSION}) | ${colsCount} collections | Provider: ${settings.aiProvider} (${hasByokKey ? 'BYOK configured' : '0-cost deterministic index'})`,
    },
    buildTabNavBlock(activeTab, isStewardOrEditor),
  ];

  if (activeTab === 'assistant') {
    blocks.push({
      type: 'stats',
      items: [
        { label: 'Provider Mode', value: settings.aiProvider },
        { label: 'BYOK Key', value: hasByokKey ? 'Configured (Encrypted)' : 'Not Required (0 Cr Index)' },
        { label: 'Public POST /ask', value: settings.publicAskEnabled ? 'Enabled' : 'Disabled' },
      ],
    });
    blocks.push({
      type: 'form',
      block_id: 'steward_assistant_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'assistant_prompt',
          label: 'Ask Acta Assistant (cited across published CMS entries)',
          placeholder: 'Explain EU AI Act Art. 4 literacy duties or check sigil approval steps...',
        },
      ],
      submit: { action_id: 'send_assistant_prompt', label: 'Ask Steward Assistant' },
    });
    if (lastAskResult) {
      blocks.push({
        type: 'section',
        text: `**${lastAskResult.mode}** (digest \`${lastAskResult.rfc8785RetrievalDigest.slice(0, 12)}\`)\n\n${lastAskResult.answer.slice(0, 700)}`,
      });
    }
    return blocks;
  }

  if (activeTab === 'playbooks') {
    for (const pb of GOVERNANCE_10_ACTION_PLAYBOOKS) {
      blocks.push({
        type: 'section',
        text: `**[${pb.profile}] ${pb.title}** (_Actions: ${pb.actions}_)\n${pb.prompt}`,
      });
      blocks.push({
        type: 'actions',
        elements: [
          {
            type: 'button',
            action_id: `run_pb_${pb.id}`,
            label: 'Run Playbook',
            appearance: 'primary',
          },
        ],
      });
    }
    return blocks;
  }

  if (activeTab === 'connect') {
    const bundle = buildTripleMcpConnectBundle(settings.siteOrigin, STEWARD_PLUGIN_ID);
    blocks.push({
      type: 'fields',
      fields: [
        { label: 'Site MCP (Read/Draft Role 20)', value: bundle.siteMcpUrl },
        { label: 'Governed Acta MCP', value: bundle.governedApiMcpUrl },
        { label: 'Claude Desktop / App', value: bundle.claudeHint },
        { label: 'VS Code / ChatGPT', value: `${bundle.vsCodeHint} | OAuth: ${bundle.oauthDiscoveryUrl}` },
      ],
    });
    blocks.push({ type: 'code', language: 'jsonc', code: bundle.cursorJson });
    blocks.push({ type: 'code', language: 'ts', code: bundle.widgetSnippet });
    return blocks;
  }

  if (activeTab === 'envelopes') {
    blocks.push({
      type: 'stats',
      items: [
        { label: 'Active Attestations', value: activeCount },
        { label: 'Pending Envelopes', value: pendingCount },
        { label: 'Expired', value: expiredCount },
        { label: 'Audit Events', value: auditEvents.length },
      ],
    });
    blocks.push({
      type: 'form',
      block_id: 'steward_create_envelope_form',
      fields: [
        {
          type: 'select',
          action_id: 'template_id',
          label: 'Attestation Template',
          initial_value: templates[0]?.id || 'tpl_art4_ai_literacy',
          options: templates.slice(0, MAX_ROWS).map((t) => ({
            label: `[${t.kind.toUpperCase()}] ${t.title}`,
            value: t.id,
          })),
        },
        {
          type: 'text_input',
          action_id: 'subject_id',
          label: 'Subject User ID or Email',
          placeholder: 'reviewer@example.org',
        },
        {
          type: 'text_input',
          action_id: 'note',
          label: 'Governance Scope Note (optional)',
          placeholder: 'Q4 Art. 4 AI literacy renewal',
        },
      ],
      submit: { action_id: 'create_envelope', label: 'Create Attestation Envelope' },
    });

    const pendingOnly = envelopes.filter((e) => e.status === 'PENDING');
    if (pendingOnly.length > 0) {
      blocks.push({
        type: 'form',
        block_id: 'steward_attest_envelope_form',
        fields: [
          {
            type: 'select',
            action_id: 'envelope_id',
            label: 'Pending Envelope to Attest',
            initial_value: pendingOnly[0].id,
            options: pendingOnly.slice(0, MAX_ROWS).map((e) => ({
              label: `${e.id} | ${e.templateKind.toUpperCase()} | ${e.status}`,
              value: e.id,
            })),
          },
          {
            type: 'checkbox',
            action_id: 'consent_confirmed',
            label: `Consent v${settings.consentVersion}`,
            options: [{ label: settings.consentWording.slice(0, 140), value: 'confirmed' }],
          },
        ],
        submit: { action_id: 'record_attestation', label: 'Record Attestation' },
      });
    }

    blocks.push({
      type: 'table',
      page_action_id: 'acta_steward_envelopes_page',
      columns: [
        { key: 'id', label: 'Envelope' },
        { key: 'kind', label: 'Type' },
        { key: 'subjectHash', label: 'Subject Hash' },
        { key: 'status', label: 'Status', format: 'badge' },
        { key: 'digest', label: 'RFC 8785 Digest' },
        { key: 'expiresAt', label: 'Expires' },
      ],
      rows: envelopes.slice(0, MAX_ROWS).map((e) => ({
        id: e.id,
        kind: e.templateKind.toUpperCase(),
        subjectHash: e.subjectHash.slice(0, 12),
        status: e.status,
        digest: (e.finalRfc8785Sha256 || e.documentSha256).slice(0, 12),
        expiresAt: e.expiresAt ? e.expiresAt.slice(0, 10) : 'PENDING',
      })),
    });

    const revokable = envelopes.find((e) => e.status === 'ACTIVE' || e.status === 'PENDING');
    if (revokable) {
      blocks.push({
        type: 'actions',
        elements: [
          {
            type: 'button',
            action_id: `revoke_envelope_${revokable.id}`,
            label: `Revoke Latest (${revokable.id.slice(0, 14)})`,
            appearance: 'danger',
          },
        ],
      });
    }
    return blocks;
  }

  if (activeTab === 'templates') {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_steward_templates_page',
      columns: [
        { key: 'id', label: 'Template ID' },
        { key: 'kind', label: 'Article / Scope' },
        { key: 'title', label: 'Title' },
        { key: 'role', label: 'Required Role' },
        { key: 'boundary', label: 'Boundary', format: 'badge' },
        { key: 'digest', label: 'Document SHA-256' },
      ],
      rows: templates.slice(0, MAX_ROWS).map((t) => ({
        id: t.id,
        kind: t.kind.toUpperCase(),
        title: t.title,
        role: t.requiredRoleLabel,
        boundary: t.boundaryTag,
        digest: t.documentSha256.slice(0, 12),
      })),
    });
    blocks.push({
      type: 'form',
      block_id: 'steward_create_template_form',
      fields: [
        {
          type: 'select',
          action_id: 'template_kind',
          label: 'Governance Scope',
          initial_value: 'art4',
          options: [
            { label: 'EU AI Act Art. 4 (AI Literacy)', value: 'art4' },
            { label: 'EU AI Act Art. 14 (Human Oversight)', value: 'art14' },
            { label: 'Role 20 Contributor Boundary', value: 'role20' },
          ],
        },
        {
          type: 'text_input',
          action_id: 'template_title',
          label: 'Template Title',
          placeholder: 'Sector Art. 4 AI Literacy Attestation',
        },
        {
          type: 'text_input',
          action_id: 'template_body',
          label: 'Attestation Statement (non-eIDAS governance record)',
          placeholder: 'I confirm completion of internal AI literacy review...',
        },
      ],
      submit: { action_id: 'save_template', label: 'Save Custom Template' },
    });
    return blocks;
  }

  // Settings tab
  blocks.push({
    type: 'stats',
    items: [
      { label: 'Consent Version', value: settings.consentVersion },
      { label: 'Validity (days)', value: settings.expiryDays },
      { label: 'Retention (years)', value: settings.retentionSignedRecordsYears },
      { label: 'Public Status Route', value: 'attestation-status' },
    ],
  });
  blocks.push({
    type: 'banner',
    variant: 'default',
    title: 'Active Attestation Consent Wording (F9 Non-eIDAS Governance Record)',
    description: settings.consentWording,
  });
  blocks.push({
    type: 'table',
    page_action_id: 'acta_steward_modules_page',
    columns: [
      { key: 'module', label: 'Governance Module' },
      { key: 'role', label: 'Required Role' },
      { key: 'status', label: 'Boundary', format: 'badge' },
    ],
    rows: CONTRIBUTOR_MODULES.slice(0, MAX_ROWS),
  });
  if (auditEvents.length > 0) {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_steward_audit_page',
      columns: [
        { key: 'eventType', label: 'Event', format: 'badge' },
        { key: 'envelopeId', label: 'Envelope / Template' },
        { key: 'actorId', label: 'Actor' },
        { key: 'digest', label: 'Digest' },
        { key: 'createdAt', label: 'Timestamp' },
      ],
      rows: auditEvents.slice(0, MAX_ROWS).map((ev) => ({
        eventType: ev.eventType,
        envelopeId: ev.envelopeId,
        actorId: ev.actorId,
        digest: ev.digestSha256 ? ev.digestSha256.slice(0, 12) : 'NONE',
        createdAt: ev.createdAt.slice(0, 19),
      })),
    });
  }
  return blocks;
}
