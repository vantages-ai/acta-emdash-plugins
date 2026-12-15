/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-mcp-connect.ts
 * STAGE-SEN-605 (P1-S3): 10-Action (A0..A5) Governance Playbooks and
 * Triple-MCP Connect config snippets for Claude, ChatGPT, VS Code, Cursor, Goose, and Antigravity.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

export interface GovernancePlaybook {
  id: string;
  actions: string;
  profile: string;
  title: string;
  prompt: string;
}

export const GOVERNANCE_10_ACTION_PLAYBOOKS: ReadonlyArray<GovernancePlaybook> = [
  {
    id: 'pb_ask_learn_art4',
    actions: 'Ask, Learn (Art. 4)',
    profile: 'A0',
    title: 'EU AI Act Art. 4 AI Literacy & Scope Check',
    prompt: 'Summarize EU AI Act Art. 4 literacy obligations for our team and check pending Steward attestations.',
  },
  {
    id: 'pb_check_verify_ops',
    actions: 'Check, Verify, Ops',
    profile: 'A1, A4',
    title: 'Live Sigil Drift & Firewall Interlock Audit',
    prompt: 'Inspect active published entries for missing RFC 8785 digests, VOIDED_ON_DRIFT flags, and overdue reviews.',
  },
  {
    id: 'pb_dash_quotes',
    actions: 'Dash',
    profile: 'A1',
    title: 'Risk Classification & Executive KPI Summary',
    prompt: 'Generate a concise governance readiness digest across Enforced Seals Live (ESL) and pending Art. 14 approvals.',
  },
  {
    id: 'pb_create_dev_draft',
    actions: 'Create, Dev',
    profile: 'A2, A3',
    title: 'Draft Governance Evidence Disclosure',
    prompt: 'Draft a plain-English Art. 14 human oversight summary and explicit NOT_CHECKED boundary disclosure.',
  },
  {
    id: 'pb_audit_admin_seal',
    actions: 'Audit, Admin',
    profile: 'A5',
    title: 'Four-Eyes & Role 30 Client Attestation Triage',
    prompt: 'List entries awaiting Role 30 Client Attestation or Role >= 40 human digest approval before publishing.',
  },
];

export function normalizeSafeSiteOrigin(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (/^https:\/\/[a-z0-9.-]+$/i.test(trimmed)) {
    return trimmed.replace(/\/+$/, '');
  }
  return 'https://vantages.app';
}

export function buildTripleMcpConnectBundle(siteOriginRaw?: string | null, pluginId = 'r_ieznhgeueemaotfd') {
  const origin = normalizeSafeSiteOrigin(siteOriginRaw);
  const siteMcpUrl = `${origin}/_emdash/mcp`;
  const governedApiMcpUrl = `${origin}/_emdash/api/mcp`;
  const cursorJson = JSON.stringify(
    {
      mcpServers: {
        'vantages-emdash-site': { url: siteMcpUrl },
        'vantages-acta-api': { url: governedApiMcpUrl },
      },
    },
    null,
    2,
  );
  const widgetSnippet = [
    `<script is:inline>`,
    `  fetch('/_emdash/api/plugins/${pluginId}/widget-config').then(function(r){return r.ok?r.json():null;});`,
    `</script>`,
  ].join('\n');

  return {
    origin,
    siteMcpUrl,
    governedApiMcpUrl,
    oauthDiscoveryUrl: `${origin}/.well-known/oauth-protected-resource`,
    claudeHint: `Add Remote MCP connector in Claude Desktop / Claude App: ${governedApiMcpUrl}`,
    chatGptHint: `Connect ChatGPT Apps / Business MCP using ${governedApiMcpUrl} (passkey seal handoff opens ${origin}/_emdash/admin)`,
    vsCodeHint: `Configure VS Code / GitHub Copilot MCP server URL: ${governedApiMcpUrl}`,
    cursorJson,
    widgetSnippet,
  };
}
