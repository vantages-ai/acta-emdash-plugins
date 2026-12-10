/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-remix/src/remix-crypto.ts
 * STAGE-SEN-599: Pure Web Crypto RFC 8785 JCS + hash-lock helpers and seeded
 * E1..E3 templates for `@vantages/acta-remix` (`r_7l2mfthp4fus7pnx`, v1.9.0).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

export const REMIX_PLUGIN_ID = 'r_7l2mfthp4fus7pnx';
export const REMIX_VERSION = '1.9.0';

export const REMIX_STAGES = [
  'E1_INTAKE',
  'E2_GBOM',
  'E3_GAP_ANALYSIS',
  'E4_ART14_OVERSIGHT',
  'E5_PQC_SEALING',
  'E6_ENFORCEMENT',
] as const;

export type RemixStage = (typeof REMIX_STAGES)[number];

export interface RemixTemplateRecord {
  id: string;
  tenantId: string;
  templateKey: string;
  version: number;
  stage: RemixStage;
  title: string;
  bodyTemplate: string;
  parentHashLockSha256: string;
  hashLockSha256: string;
  status: 'draft';
  vos_notary_status: 'DRAFT_UNSEALED';
  builtIn: boolean;
  createdBy: string;
  createdAt: string;
}

export interface RemixDraftRecord {
  draftId: string;
  tenantId: string;
  pluginId: string;
  templateKey?: string;
  templateHashLockSha256?: string;
  status: 'draft';
  vos_notary_status: 'DRAFT_UNSEALED';
  title: string;
  createdAt: string;
}

export const BUILT_IN_REMIX_TEMPLATES: Array<{
  templateKey: string;
  stage: RemixStage;
  title: string;
  bodyTemplate: string;
}> = [
  {
    templateKey: 'e1_intake_gbom',
    stage: 'E1_INTAKE',
    title: 'E1 System Intake & EU AI Act Scope Profile',
    bodyTemplate:
      '## E1 System Intake\n- Intended purpose and Annex III trigger check\n- Role (Provider / Deployer) classification\n- Draft state clamped to DRAFT_UNSEALED until Steward Role >= 40 review.',
  },
  {
    templateKey: 'e2_gbom_dependencies',
    stage: 'E2_GBOM',
    title: 'E2 Governance Bill of Materials (GBOM) Manifest',
    bodyTemplate:
      '## E2 GBOM Dependencies\n- Base models, weights checksum, and inference endpoint\n- MCP tool scopes and allowedHosts declaration\n- Zero PII boundary attestation.',
  },
  {
    templateKey: 'e3_gap_analysis_dossier',
    stage: 'E3_GAP_ANALYSIS',
    title: 'E3 Statutory Gap & Negative-Fact Disclosure Template',
    bodyTemplate:
      '## E3 Statutory Gaps & NOT_CHECKED Disclosures\n- EU AI Act Art. 9, 10, 13, 14, 15 control mapping\n- Explicit NOT_CHECKED gap list prior to Art. 14 signoff.',
  },
];

export function canonicalJcs(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? JSON.stringify(value) : 'null';
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJcs(item)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJcs(obj[k])).join(',') + '}';
  }
  return 'null';
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function clampDraftUnsealedStatus(): {
  status: 'draft';
  vos_notary_status: 'DRAFT_UNSEALED';
} {
  return {
    status: 'draft',
    vos_notary_status: 'DRAFT_UNSEALED',
  };
}

export async function computeTemplateHashLock(input: {
  tenantId: string;
  templateKey: string;
  version: number;
  stage: RemixStage;
  title: string;
  bodyTemplate: string;
  parentHashLockSha256: string;
}): Promise<string> {
  return sha256Hex(
    canonicalJcs({
      pluginId: REMIX_PLUGIN_ID,
      pluginVersion: REMIX_VERSION,
      tenantId: input.tenantId,
      templateKey: input.templateKey,
      version: input.version,
      stage: input.stage,
      title: input.title,
      bodyTemplate: input.bodyTemplate,
      parentHashLockSha256: input.parentHashLockSha256,
    }),
  );
}
