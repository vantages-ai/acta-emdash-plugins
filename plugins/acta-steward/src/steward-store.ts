/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-store.ts
 * STAGE-SEN-598: Storage, settings, envelope lifecycle, audit log, and zero-PII
 * public attestation status lookup for `@vantages/acta-steward` v1.9.0.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import {
  BUILT_IN_TEMPLATE_SEEDS,
  DEFAULT_STEWARD_SETTINGS,
  STEWARD_RECORD_TYPE,
  addDaysIso,
  computeFinalAttestationSha256,
  computeSubjectHash,
  computeTemplateDocumentSha256,
  isHexSha256,
  sha256Hex,
  type StewardSettings,
  type StewardTemplateKind,
  type StewardTemplateRecord,
} from './steward-crypto.js';

export type EnvelopeStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export interface StewardEnvelopeRecord {
  id: string;
  tenantId: string;
  templateId: string;
  templateKind: StewardTemplateKind;
  templateTitle: string;
  subjectId: string;
  subjectHash: string;
  status: EnvelopeStatus;
  documentSha256: string;
  finalRfc8785Sha256: string | null;
  consentVersion: string;
  consentWordingSha256: string;
  createdBy: string;
  createdAt: string;
  attestedBy: string | null;
  attestedAt: string | null;
  expiresAt: string | null;
  revokedBy: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  note: string;
  recordType: string;
}

export interface StewardAuditEvent {
  id: string;
  tenantId: string;
  envelopeId: string;
  eventType: 'ENVELOPE_CREATED' | 'ATTESTATION_RECORDED' | 'ATTESTATION_REVOKED' | 'TEMPLATE_SAVED';
  actorId: string;
  detail: string;
  digestSha256: string | null;
  createdAt: string;
}

export interface PublicAttestationStatusResult {
  ok: true;
  subjectHash: string;
  active: boolean;
  status: 'ACTIVE' | 'EXPIRED' | 'NOT_CHECKED';
  expiresAt: string | null;
  templateKind: StewardTemplateKind | null;
  recordType: 'ATTESTATION_RECORD';
}

function getCollection(ctx: any, name: string): any {
  return ctx?.storage?.[name] || (typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection(name) : null);
}

async function putRecord(col: any, id: string, value: any): Promise<boolean> {
  if (!col) return false;
  if (typeof col.put === 'function') {
    await col.put(id, value);
    return true;
  }
  if (typeof col.set === 'function') {
    await col.set(id, value);
    return true;
  }
  return false;
}

function unwrapItem(x: any): any {
  if (!x || typeof x !== 'object') return null;
  if ('data' in x && x.data !== undefined) return x.data;
  if ('value' in x && x.value !== undefined) return x.value;
  return x;
}

async function queryAllValues(col: any, where?: Record<string, unknown>): Promise<any[]> {
  if (!col) return [];
  try {
    if (typeof col.query === 'function') {
      const out: any[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 5; page += 1) {
        const res = await col.query({
          ...(where ? { where } : {}),
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
        for (const item of items) {
          const val = unwrapItem(item);
          if (val) out.push(val);
        }
        const nextCursor = typeof res?.cursor === 'string' && res.cursor ? res.cursor : undefined;
        if (!nextCursor || items.length < 100) break;
        cursor = nextCursor;
      }
      return out;
    }
    if (typeof col.listAll === 'function') {
      const res = await col.listAll();
      const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      return items.map(unwrapItem).filter(Boolean);
    }
    if (typeof col.list === 'function') {
      const res = await col.list({ limit: 200 });
      const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      return items.map(unwrapItem).filter(Boolean);
    }
  } catch {
    return [];
  }
  return [];
}

function clampNum(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export async function readStewardSettings(ctx: any): Promise<StewardSettings> {
  let raw: Record<string, unknown> = {};
  try {
    if (typeof ctx?.settings?.getAll === 'function') {
      raw = (await ctx.settings.getAll()) || {};
    } else if (typeof ctx?.settings?.get === 'function') {
      const [cv, cw, ed, ry] = await Promise.all([
        ctx.settings.get('consentVersion'),
        ctx.settings.get('consentWording'),
        ctx.settings.get('expiryDays'),
        ctx.settings.get('retentionSignedRecordsYears'),
      ]);
      raw = { consentVersion: cv, consentWording: cw, expiryDays: ed, retentionSignedRecordsYears: ry };
    }
  } catch {
    raw = {};
  }
  const consentVersion =
    typeof raw.consentVersion === 'string' && raw.consentVersion.trim()
      ? raw.consentVersion.trim().slice(0, 40)
      : DEFAULT_STEWARD_SETTINGS.consentVersion;
  const consentWording =
    typeof raw.consentWording === 'string' && raw.consentWording.trim()
      ? raw.consentWording.trim().slice(0, 600)
      : DEFAULT_STEWARD_SETTINGS.consentWording;
  return {
    consentVersion,
    consentWording,
    expiryDays: clampNum(raw.expiryDays, DEFAULT_STEWARD_SETTINGS.expiryDays, 30, 1825),
    retentionSignedRecordsYears: clampNum(
      raw.retentionSignedRecordsYears,
      DEFAULT_STEWARD_SETTINGS.retentionSignedRecordsYears,
      1,
      15,
    ),
  };
}

export function resolveEffectiveStatus(rec: StewardEnvelopeRecord, nowIso: string): EnvelopeStatus {
  if (rec.status === 'REVOKED' || rec.status === 'PENDING') return rec.status;
  if (rec.status === 'ACTIVE' && rec.expiresAt && rec.expiresAt <= nowIso) return 'EXPIRED';
  return rec.status;
}

export async function recordAuditEvent(
  ctx: any,
  tenantId: string,
  event: Omit<StewardAuditEvent, 'id' | 'tenantId' | 'createdAt'>,
  nowIso: string,
): Promise<void> {
  const col = getCollection(ctx, 'steward_audit_events');
  if (!col) return;
  const id = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const rec: StewardAuditEvent = {
    id,
    tenantId,
    envelopeId: event.envelopeId,
    eventType: event.eventType,
    actorId: event.actorId,
    detail: event.detail.slice(0, 240),
    digestSha256: event.digestSha256,
    createdAt: nowIso,
  };
  await putRecord(col, id, rec);
}

export async function listTemplates(ctx: any, tenantId: string, nowIso: string): Promise<StewardTemplateRecord[]> {
  const builtIns: StewardTemplateRecord[] = await Promise.all(
    BUILT_IN_TEMPLATE_SEEDS.map(async (seed) => ({
      ...seed,
      tenantId,
      active: true,
      builtIn: true,
      documentSha256: await computeTemplateDocumentSha256(seed),
      updatedAt: nowIso,
    })),
  );
  const col = getCollection(ctx, 'steward_templates');
  const stored = (await queryAllValues(col, { tenantId })).filter(
    (item: any) => item && item.tenantId === tenantId && typeof item.id === 'string',
  );
  const byId = new Map<string, StewardTemplateRecord>();
  for (const b of builtIns) byId.set(b.id, b);
  for (const s of stored) byId.set(s.id, s as StewardTemplateRecord);
  return Array.from(byId.values());
}

export async function saveCustomTemplate(
  ctx: any,
  tenantId: string,
  actorId: string,
  input: { kind: string; title: string; summary: string; bodyText: string },
  nowIso: string,
): Promise<{ ok: boolean; template?: StewardTemplateRecord; message: string }> {
  const col = getCollection(ctx, 'steward_templates');
  if (!col || (typeof col.put !== 'function' && typeof col.set !== 'function')) {
    return { ok: false, message: 'Template storage unavailable.' };
  }
  const kind: StewardTemplateKind =
    input.kind === 'art14' ? 'art14' : input.kind === 'role20' ? 'role20' : 'art4';
  const title = String(input.title || '').trim().slice(0, 120);
  const summary = String(input.summary || '').trim().slice(0, 240);
  const bodyText = String(input.bodyText || '').trim().slice(0, 1200);
  if (!title || !bodyText) {
    return { ok: false, message: 'Template title and attestation text are required.' };
  }
  const id = `tpl_custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const documentSha256 = await computeTemplateDocumentSha256({
    id,
    kind,
    version: '1.0.0',
    title,
    bodyText,
  });
  const template: StewardTemplateRecord = {
    id,
    tenantId,
    kind,
    title,
    version: '1.0.0',
    requiredRoleLabel: kind === 'art14' ? 'Role >= 40' : kind === 'role20' ? 'Role = 20' : 'Role >= 20',
    boundaryTag: kind === 'art14' ? 'HUMAN_ONLY' : kind === 'role20' ? 'DRAFT_UNSEALED' : 'REQUIRED_FOR_ART14',
    summary: summary || title,
    bodyText,
    active: true,
    builtIn: false,
    documentSha256,
    updatedAt: nowIso,
  };
  await putRecord(col, id, template);
  await recordAuditEvent(
    ctx,
    tenantId,
    {
      envelopeId: id,
      eventType: 'TEMPLATE_SAVED',
      actorId,
      detail: `Saved custom ${kind} template: ${title}`,
      digestSha256: documentSha256,
    },
    nowIso,
  );
  return { ok: true, template, message: `Saved template ${title}.` };
}

export async function listEnvelopes(
  ctx: any,
  tenantId: string,
  nowIso: string,
): Promise<StewardEnvelopeRecord[]> {
  const col = getCollection(ctx, 'steward_envelopes');
  const all = (await queryAllValues(col, { tenantId })).filter(
    (item: any) => item && item.tenantId === tenantId && typeof item.id === 'string',
  );
  return all
    .map((item: StewardEnvelopeRecord) => ({
      ...item,
      status: resolveEffectiveStatus(item, nowIso),
    }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function listAuditEvents(ctx: any, tenantId: string): Promise<StewardAuditEvent[]> {
  const col = getCollection(ctx, 'steward_audit_events');
  const all = (await queryAllValues(col, { tenantId })).filter(
    (item: any) => item && item.tenantId === tenantId && typeof item.id === 'string',
  );
  return all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function createAttestationEnvelope(
  ctx: any,
  tenantId: string,
  actorId: string,
  input: { templateId: string; subjectId: string; note?: string },
  nowIso: string,
): Promise<{ ok: boolean; envelope?: StewardEnvelopeRecord; message: string }> {
  const col = getCollection(ctx, 'steward_envelopes');
  if (!col || (typeof col.put !== 'function' && typeof col.set !== 'function')) {
    return { ok: false, message: 'Envelope storage unavailable.' };
  }
  const subjectId = String(input.subjectId || '').trim().toLowerCase().slice(0, 120);
  if (!subjectId) return { ok: false, message: 'Subject user ID or email is required.' };
  const templates = await listTemplates(ctx, tenantId, nowIso);
  const tpl = templates.find((t) => t.id === input.templateId) || templates[0];
  if (!tpl) return { ok: false, message: 'Selected attestation template not found.' };
  const settings = await readStewardSettings(ctx);
  const subjectHash = await computeSubjectHash(subjectId);
  const consentWordingSha256 = await sha256Hex(settings.consentWording);
  const id = `env_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const envelope: StewardEnvelopeRecord = {
    id,
    tenantId,
    templateId: tpl.id,
    templateKind: tpl.kind,
    templateTitle: tpl.title,
    subjectId,
    subjectHash,
    status: 'PENDING',
    documentSha256: tpl.documentSha256,
    finalRfc8785Sha256: null,
    consentVersion: settings.consentVersion,
    consentWordingSha256,
    createdBy: actorId,
    createdAt: nowIso,
    attestedBy: null,
    attestedAt: null,
    expiresAt: null,
    revokedBy: null,
    revokedAt: null,
    revokeReason: null,
    note: String(input.note || '').trim().slice(0, 240),
    recordType: STEWARD_RECORD_TYPE,
  };
  await putRecord(col, id, envelope);
  await recordAuditEvent(
    ctx,
    tenantId,
    {
      envelopeId: id,
      eventType: 'ENVELOPE_CREATED',
      actorId,
      detail: `Created ${tpl.kind} envelope for subject ${subjectHash.slice(0, 12)}`,
      digestSha256: tpl.documentSha256,
    },
    nowIso,
  );
  return { ok: true, envelope, message: `Attestation envelope ${id} created (PENDING).` };
}

export async function recordAttestationOnEnvelope(
  ctx: any,
  tenantId: string,
  actorId: string,
  input: { envelopeId: string; consentConfirmed: boolean },
  nowIso: string,
): Promise<{ ok: boolean; envelope?: StewardEnvelopeRecord; message: string }> {
  if (!input.consentConfirmed) {
    return { ok: false, message: 'Explicit consent confirmation is required before recording attestation.' };
  }
  const col = getCollection(ctx, 'steward_envelopes');
  if (!col || typeof col.get !== 'function' || (typeof col.put !== 'function' && typeof col.set !== 'function')) {
    return { ok: false, message: 'Envelope storage unavailable.' };
  }
  const existing = (await col.get(input.envelopeId)) as StewardEnvelopeRecord | null;
  if (!existing || existing.tenantId !== tenantId) {
    return { ok: false, message: 'Attestation envelope not found for this tenant.' };
  }
  if (existing.status !== 'PENDING') {
    return {
      ok: false,
      message: 'Only PENDING envelopes can be attested; create a new envelope for renewal.',
    };
  }
  const settings = await readStewardSettings(ctx);
  const expiresAt = addDaysIso(nowIso, settings.expiryDays);
  const consentWordingSha256 = await sha256Hex(settings.consentWording);
  const finalRfc8785Sha256 = await computeFinalAttestationSha256({
    envelopeId: existing.id,
    templateId: existing.templateId,
    templateKind: existing.templateKind,
    documentSha256: existing.documentSha256,
    subjectHash: existing.subjectHash,
    attestedBy: actorId,
    attestedAt: nowIso,
    expiresAt,
    consentVersion: settings.consentVersion,
    consentWordingSha256,
  });
  const updated: StewardEnvelopeRecord = {
    ...existing,
    status: 'ACTIVE',
    consentVersion: settings.consentVersion,
    consentWordingSha256,
    attestedBy: actorId,
    attestedAt: nowIso,
    expiresAt,
    finalRfc8785Sha256,
    recordType: STEWARD_RECORD_TYPE,
  };
  await putRecord(col, existing.id, updated);
  await recordAuditEvent(
    ctx,
    tenantId,
    {
      envelopeId: existing.id,
      eventType: 'ATTESTATION_RECORDED',
      actorId,
      detail: `Recorded ${existing.templateKind} attestation (valid until ${expiresAt.slice(0, 10)})`,
      digestSha256: finalRfc8785Sha256,
    },
    nowIso,
  );
  return { ok: true, envelope: updated, message: `Attestation recorded (${finalRfc8785Sha256.slice(0, 12)}).` };
}

export async function revokeAttestationEnvelope(
  ctx: any,
  tenantId: string,
  actorId: string,
  input: { envelopeId: string; reason?: string },
  nowIso: string,
): Promise<{ ok: boolean; envelope?: StewardEnvelopeRecord; message: string }> {
  const col = getCollection(ctx, 'steward_envelopes');
  if (!col || typeof col.get !== 'function' || (typeof col.put !== 'function' && typeof col.set !== 'function')) {
    return { ok: false, message: 'Envelope storage unavailable.' };
  }
  const existing = (await col.get(input.envelopeId)) as StewardEnvelopeRecord | null;
  if (!existing || existing.tenantId !== tenantId) {
    return { ok: false, message: 'Attestation envelope not found for this tenant.' };
  }
  const reason = String(input.reason || 'Revoked by Steward').trim().slice(0, 200);
  const updated: StewardEnvelopeRecord = {
    ...existing,
    status: 'REVOKED',
    revokedBy: actorId,
    revokedAt: nowIso,
    revokeReason: reason,
  };
  await putRecord(col, existing.id, updated);
  await recordAuditEvent(
    ctx,
    tenantId,
    {
      envelopeId: existing.id,
      eventType: 'ATTESTATION_REVOKED',
      actorId,
      detail: `Revoked envelope: ${reason}`,
      digestSha256: existing.finalRfc8785Sha256 || existing.documentSha256,
    },
    nowIso,
  );
  return { ok: true, envelope: updated, message: `Envelope ${existing.id} revoked.` };
}

export async function lookupPublicAttestationStatus(
  ctx: any,
  rawSubject: string,
  nowIso: string,
  rawTenantId?: string,
): Promise<PublicAttestationStatusResult | null> {
  const subjectHash = String(rawSubject || '').trim().toLowerCase();
  if (!isHexSha256(subjectHash)) return null;
  const targetTenant = String(rawTenantId || 'default').trim().slice(0, 80) || 'default';
  const col = getCollection(ctx, 'steward_envelopes');
  const all = await queryAllValues(col, { subjectHash });
  const matching = all
    .filter(
      (item: any) =>
        item &&
        item.subjectHash === subjectHash &&
        (item.tenantId || 'default') === targetTenant &&
        item.templateKind === 'art4' &&
        (item.status === 'ACTIVE' ||
          item.status === 'EXPIRED' ||
          (item.status === 'REVOKED' && Boolean(item.attestedAt))),
    )
    .sort((a: any, b: any) =>
      String(b.revokedAt || b.attestedAt || b.createdAt || '').localeCompare(
        String(a.revokedAt || a.attestedAt || a.createdAt || ''),
      ),
    );
  const latest = matching[0] as StewardEnvelopeRecord | undefined;
  if (!latest || latest.status === 'REVOKED') {
    return {
      ok: true,
      subjectHash,
      active: false,
      status: 'NOT_CHECKED',
      expiresAt: null,
      templateKind: null,
      recordType: 'ATTESTATION_RECORD',
    };
  }
  const eff = resolveEffectiveStatus(latest, nowIso);
  return {
    ok: true,
    subjectHash,
    active: eff === 'ACTIVE',
    status: eff === 'ACTIVE' ? 'ACTIVE' : 'EXPIRED',
    expiresAt: latest.expiresAt || null,
    templateKind: latest.templateKind,
    recordType: 'ATTESTATION_RECORD',
  };
}
