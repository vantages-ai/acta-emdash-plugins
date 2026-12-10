/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/plugin.ts
 * STAGE-SEN-598: Canonical SandboxedPlugin TypeScript SSoT for
 * `@vantages/acta-steward` (`r_ieznhgeueemaotfd`, v1.9.0).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports, canonical https://vantages.app/courses link.
 */

import type { SandboxedPlugin } from 'emdash/plugin';
import {
  CONTRIBUTOR_MODULES,
  STEWARD_PLUGIN_ID,
  STEWARD_RECORD_TYPE,
  STEWARD_VERSION,
  computeSubjectHash,
} from './steward-crypto.js';
import {
  createAttestationEnvelope,
  listAuditEvents,
  listEnvelopes,
  listTemplates,
  lookupPublicAttestationStatus,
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

function resolveActorContext(arg1: any, arg2: any) {
  const ctx = arg2 || {};
  const input = (arg1?.input && typeof arg1.input === 'object' ? arg1.input : ctx?.input) || {};
  const ui = (arg1?.ui && typeof arg1.ui === 'object' ? arg1.ui : ctx?.ui) || {};
  const actor = arg1?.user || ctx?.user || ctx?.actor || null;
  const rawRole = String(actor?.role ?? '').trim().toLowerCase();
  const roleFromName =
    rawRole === 'admin'
      ? 50
      : rawRole === 'editor'
        ? 40
        : rawRole === 'author'
          ? 30
          : rawRole === 'contributor'
            ? 20
            : rawRole === 'subscriber'
              ? 10
              : null;
  const roleFromNum =
    typeof actor?.role === 'number' ? actor.role : /^\d+$/.test(rawRole) ? Number(rawRole) : null;
  const actorRole = Number(actor?.roleLevel ?? roleFromNum ?? roleFromName ?? 0);
  const isPlatformAdmin = Boolean(actor?.isPlatformAdmin) || rawRole === 'admin' || actorRole >= 50;
  const hasActor = Boolean(
    actor && (actor.id || actor.email || actor.role !== undefined || actor.roleLevel !== undefined),
  );
  const actorId = String(actor?.email || actor?.id || 'steward@vantages.app').trim().toLowerCase();
  const tenantId = String(actor?.tenantId || ctx?.tenantId || 'default').trim() || 'default';
  return { ctx, input, ui, actor, actorRole, isPlatformAdmin, hasActor, actorId, tenantId };
}

function isConsentChecked(raw: unknown): boolean {
  if (raw === true || raw === 'true' || raw === 'confirmed') return true;
  if (Array.isArray(raw)) return raw.includes('confirmed') || raw.includes(true);
  return false;
}

const plugin: SandboxedPlugin = {
  routes: {
    admin: {
      permission: 'content:read_drafts',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, ui, actorRole, isPlatformAdmin, hasActor, actorId, tenantId } =
          resolveActorContext(arg1, arg2);
        const nowIso = new Date().toISOString();
        const page = String(input?.page || '');
        const isWidget =
          page.startsWith('widget:') || ui?.surface === 'dashboard-widget' || Boolean(ctx?.widget);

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
          const activeArt4Count = envelopes.filter(
            (e) => e.templateKind === 'art4' && e.status === 'ACTIVE',
          ).length;
          return {
            blocks: buildStewardWidgetBlocks({
              activeArt4Count,
              templateCount: templates.length,
              colsCount,
            }),
          };
        }

        // Role < 40 guard: allow self-attestation on own pending envelope, block full admin
        if (hasActor && actorRole < 40 && !isPlatformAdmin) {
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
                { envelopeId, consentConfirmed: isConsentChecked(values.consent_confirmed) },
                nowIso,
              );
              toast = { type: res.ok ? 'success' : 'error', message: res.message };
            }
          }
          const updatedEnvelopes = await listEnvelopes(ctx, tenantId, nowIso);
          const ownPending = updatedEnvelopes.filter(
            (e) => e.subjectHash === actorHash && e.status === 'PENDING',
          );
          const blocks = buildStewardRole40BannerBlocks(ownPending, settings);
          return toast ? { blocks, toast } : { blocks };
        }

        let activeTab: StewardAdminTab = 'envelopes';
        if (actionId === 'tab_templates' || actionId === 'save_template') activeTab = 'templates';
        else if (actionId === 'tab_settings') activeTab = 'settings';
        else if (input?.tab === 'templates' || input?.tab === 'settings') activeTab = input.tab;

        let toast: { type: 'success' | 'error'; message: string } | undefined;
        const isMutationAction =
          actionId === 'create_envelope' ||
          actionId === 'record_attestation' ||
          actionId.startsWith('revoke_envelope_') ||
          actionId === 'save_template';

        if (isMutationAction && (!hasActor || (actorRole < 40 && !isPlatformAdmin))) {
          toast = { type: 'error', message: 'STEWARD_ROLE_40_REQUIRED: Authenticated Role >= 40 actor required for mutations.' };
        } else if (actionId === 'create_envelope') {
          const res = await createAttestationEnvelope(
            ctx,
            tenantId,
            actorId,
            {
              templateId: String(values.template_id || 'tpl_art4_ai_literacy'),
              subjectId: String(values.subject_id || ''),
              note: String(values.note || ''),
            },
            nowIso,
          );
          toast = { type: res.ok ? 'success' : 'error', message: res.message };
        } else if (actionId === 'record_attestation') {
          const res = await recordAttestationOnEnvelope(
            ctx,
            tenantId,
            actorId,
            {
              envelopeId: String(values.envelope_id || '').trim(),
              consentConfirmed: isConsentChecked(values.consent_confirmed),
            },
            nowIso,
          );
          toast = { type: res.ok ? 'success' : 'error', message: res.message };
        } else if (actionId.startsWith('revoke_envelope_')) {
          const envelopeId = actionId.slice('revoke_envelope_'.length).trim();
          const res = await revokeAttestationEnvelope(
            ctx,
            tenantId,
            actorId,
            { envelopeId, reason: 'Revoked by Steward in Admin UI' },
            nowIso,
          );
          toast = { type: res.ok ? 'success' : 'error', message: res.message };
        } else if (actionId === 'save_template') {
          const res = await saveCustomTemplate(
            ctx,
            tenantId,
            actorId,
            {
              kind: String(values.template_kind || 'art4'),
              title: String(values.template_title || ''),
              summary: String(values.template_title || ''),
              bodyText: String(values.template_body || ''),
            },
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
          activeTab,
          templates,
          envelopes,
          auditEvents,
          settings,
          colsCount,
        });
        return toast ? { blocks, toast } : { blocks };
      },
    },
    health: {
      public: true,
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: STEWARD_PLUGIN_ID,
        slug: 'acta-steward',
        version: STEWARD_VERSION,
        publisherDid: 'did:web:vantages.app',
        docsMcpEndpoint: 'https://docs.emdashcms.com/mcp',
        tabs: ['envelopes', 'templates', 'settings'],
        mcpTools: ['acta_steward_attestations'],
        publicAttestationStatusRoute: 'attestation-status',
        recordType: STEWARD_RECORD_TYPE,
      }),
    },
    'attestation-status': {
      public: true,
      methods: ['GET'],
      handler: async (arg1: any, arg2: any) => {
        const ctx = arg2 || {};
        const req = arg1?.request || arg1;
        let subject = typeof arg1?.input?.subject === 'string' ? arg1.input.subject : '';
        let tenant = typeof arg1?.input?.tenant === 'string' ? arg1.input.tenant : '';
        if ((!subject || !tenant) && req?.url) {
          try {
            const sp = new URL(String(req.url)).searchParams;
            if (!subject) subject = sp.get('subject') || '';
            if (!tenant) tenant = sp.get('tenant') || '';
          } catch {
            // ignore malformed URL
          }
        }
        const nowIso = new Date().toISOString();
        const result = await lookupPublicAttestationStatus(ctx, subject, nowIso, tenant || 'default');
        if (!result) {
          return {
            ok: false,
            statusCode: 400,
            error: 'INVALID_SUBJECT_SHA256',
            active: false,
            status: 'NOT_CHECKED',
            expiresAt: null,
          };
        }
        return result;
      },
    },
    'mcp/attestations': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, tenantId } = resolveActorContext(arg1, arg2);
        const nowIso = new Date().toISOString();
        const kindFilter = String(input?.kind || '').trim().toLowerCase();
        const statusFilter = String(input?.status || '').trim().toUpperCase();
        const [templates, envelopes, settings] = await Promise.all([
          listTemplates(ctx, tenantId, nowIso),
          listEnvelopes(ctx, tenantId, nowIso),
          readStewardSettings(ctx),
        ]);
        const filtered = envelopes.filter((e) => {
          if (kindFilter && e.templateKind !== kindFilter) return false;
          if (statusFilter && e.status !== statusFilter) return false;
          return true;
        });
        return {
          ok: true,
          pluginId: STEWARD_PLUGIN_ID,
          version: STEWARD_VERSION,
          recordType: STEWARD_RECORD_TYPE,
          creditsDebited: 0,
          consentVersion: settings.consentVersion,
          counts: {
            total: filtered.length,
            active: filtered.filter((e) => e.status === 'ACTIVE').length,
            pending: filtered.filter((e) => e.status === 'PENDING').length,
            expired: filtered.filter((e) => e.status === 'EXPIRED').length,
            revoked: filtered.filter((e) => e.status === 'REVOKED').length,
          },
          templates: templates.map((t) => ({
            id: t.id,
            kind: t.kind,
            title: t.title,
            version: t.version,
            documentSha256: t.documentSha256,
          })),
          envelopes: filtered.slice(0, 50).map((e) => ({
            id: e.id,
            templateId: e.templateId,
            templateKind: e.templateKind,
            subjectHash: e.subjectHash,
            status: e.status,
            documentSha256: e.documentSha256,
            finalRfc8785Sha256: e.finalRfc8785Sha256,
            attestedAt: e.attestedAt,
            expiresAt: e.expiresAt,
          })),
        };
      },
    },
    guide: {
      permission: 'content:read',
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: STEWARD_PLUGIN_ID,
        version: STEWARD_VERSION,
        contributorRoleClamp: 20,
        art14MinRole: 40,
        modules: CONTRIBUTOR_MODULES,
      }),
    },
    'search-docs': {
      permission: 'content:read',
      methods: ['GET'],
      handler: async (arg1: any) => {
        const req = arg1?.request || arg1;
        const url = new URL(req?.url || 'https://vantages.app/search-docs');
        const inputQuery = typeof arg1?.input?.query === 'string' ? arg1.input.query.trim() : '';
        const query = inputQuery || url.searchParams.get('query') || 'SandboxedPlugin';
        return {
          ok: true,
          pluginId: STEWARD_PLUGIN_ID,
          query,
          plane: 'emdash-docs',
          endpoint: 'https://search.aiacts.app/mcp?profile=emdash-docs',
          creditsDebited: 0,
        };
      },
    },
  },
  mcp: {
    tools: {
      acta_steward_attestations: {
        description: 'Query EU AI Act Art. 4, Art. 14, and Role 20 governance attestation records and templates for the current tenant (read-only, 0 Cr).',
        route: 'mcp/attestations',
        input: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['art4', 'art14', 'role20'] },
            status: { type: 'string', enum: ['PENDING', 'ACTIVE', 'EXPIRED', 'REVOKED'] },
          },
          additionalProperties: false,
        } as any,
        output: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            pluginId: { type: 'string' },
            version: { type: 'string' },
            creditsDebited: { type: 'number' },
          },
          additionalProperties: true,
        } as any,
        destructive: false,
      },
    },
  },
};

export default plugin;
