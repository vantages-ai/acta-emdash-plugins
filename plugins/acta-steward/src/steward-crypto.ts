/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-crypto.ts
 * STAGE-SEN-598: Pure Web Crypto RFC 8785 JCS + SHA-256 helpers and canonical
 * Art. 4 / Art. 14 / Role 20 attestation templates for `@vantages/acta-steward`.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

export type StewardTemplateKind = 'art4' | 'art14' | 'role20';

export interface StewardTemplateRecord {
  id: string;
  tenantId: string;
  kind: StewardTemplateKind;
  title: string;
  version: string;
  requiredRoleLabel: string;
  boundaryTag: string;
  summary: string;
  bodyText: string;
  active: boolean;
  builtIn: boolean;
  documentSha256: string;
  updatedAt: string;
}

export interface StewardSettings {
  consentVersion: string;
  consentWording: string;
  expiryDays: number;
  retentionSignedRecordsYears: number;
}

export const STEWARD_PLUGIN_ID = 'r_ieznhgeueemaotfd';
export const STEWARD_VERSION = '1.9.0';
export const STEWARD_RECORD_TYPE = 'GOVERNANCE_ATTESTATION_RECORD_NON_EIDAS';

export const DEFAULT_STEWARD_SETTINGS: StewardSettings = {
  consentVersion: '2026.1',
  consentWording:
    'I confirm that I have reviewed this governance attestation record under EU AI Act Art. 4 and Art. 14 oversight rules. This is an internal governance attestation record, not an eIDAS electronic signature.',
  expiryDays: 365,
  retentionSignedRecordsYears: 5,
};

export const CONTRIBUTOR_MODULES = [
  { module: 'Art. 4 AI Literacy Attestation', role: 'Role >= 20', status: 'REQUIRED_FOR_ART14' },
  { module: 'Contributor Draft Clamp', role: 'Role = 20', status: 'DRAFT_UNSEALED' },
  { module: 'Steward Counter-Seal & Publish', role: 'Role >= 40', status: 'HUMAN_ONLY' },
];

export const BUILT_IN_TEMPLATE_SEEDS: Array<{
  id: string;
  kind: StewardTemplateKind;
  title: string;
  version: string;
  requiredRoleLabel: string;
  boundaryTag: string;
  summary: string;
  bodyText: string;
}> = [
  {
    id: 'tpl_art4_ai_literacy',
    kind: 'art4',
    title: 'EU AI Act Art. 4 AI Literacy Attestation',
    version: '1.0.0',
    requiredRoleLabel: 'Role >= 20',
    boundaryTag: 'REQUIRED_FOR_ART14',
    summary: 'Confirms operator AI literacy baseline prior to participating in Art. 14 oversight or publishing workflows.',
    bodyText:
      'Attestation record confirming completion of EU AI Act Article 4 AI literacy guidance, scope boundaries, and escalation duties. Internal governance attestation record only; not an eIDAS electronic signature.',
  },
  {
    id: 'tpl_art14_human_oversight',
    kind: 'art14',
    title: 'EU AI Act Art. 14 Human Oversight Mandate',
    version: '1.0.0',
    requiredRoleLabel: 'Role >= 40',
    boundaryTag: 'HUMAN_ONLY',
    summary: 'Confirms human reviewer responsibility for four-eyes approval, drift review, and stop-authority on AI outputs.',
    bodyText:
      'Attestation record confirming human oversight accountability under EU AI Act Article 14, including authority to halt publication and review drift alerts. Internal governance attestation record only; not an eIDAS electronic signature.',
  },
  {
    id: 'tpl_role20_contributor_boundary',
    kind: 'role20',
    title: 'Role 20 Contributor Draft-Only Boundary',
    version: '1.0.0',
    requiredRoleLabel: 'Role = 20',
    boundaryTag: 'DRAFT_UNSEALED',
    summary: 'Confirms that contributor and agent accounts operate strictly in draft-only mode without publish or plugin-manage authority.',
    bodyText:
      'Attestation record acknowledging Role 20 draft-only operational boundaries (DRAFT_UNSEALED) and mandatory human Steward review before publication. Internal governance attestation record only; not an eIDAS electronic signature.',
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

export async function computeSubjectHash(subjectId: string): Promise<string> {
  return sha256Hex(String(subjectId || '').trim().toLowerCase());
}

export async function computeTemplateDocumentSha256(tpl: {
  id: string;
  kind: string;
  version: string;
  title: string;
  bodyText: string;
}): Promise<string> {
  return sha256Hex(
    canonicalJcs({
      id: tpl.id,
      kind: tpl.kind,
      version: tpl.version,
      title: tpl.title,
      bodyText: tpl.bodyText,
      recordType: STEWARD_RECORD_TYPE,
    }),
  );
}

export async function computeFinalAttestationSha256(payload: {
  envelopeId: string;
  templateId: string;
  templateKind: StewardTemplateKind;
  documentSha256: string;
  subjectHash: string;
  attestedBy: string;
  attestedAt: string;
  expiresAt: string;
  consentVersion: string;
  consentWordingSha256: string;
}): Promise<string> {
  return sha256Hex(
    canonicalJcs({
      ...payload,
      recordType: STEWARD_RECORD_TYPE,
    }),
  );
}

export function addDaysIso(iso: string, days: number): string {
  const baseMs = Date.parse(iso);
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(safeMs + Math.max(1, Math.floor(days)) * 86_400_000).toISOString();
}

export function isHexSha256(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}
