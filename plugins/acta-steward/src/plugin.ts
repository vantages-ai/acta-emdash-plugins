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
} from './steward-crypto.js';
import {
  listEnvelopes,
  listTemplates,
  lookupPublicAttestationStatus,
  readStewardByokSecret,
  readStewardSettings,
} from './steward-store.js';
import {
  answerStewardGroundedQuery,
  checkStewardAskRateLimit,
  indexEntryForStewardAsk,
  removeEntryFromStewardAsk,
} from './steward-ask-index.js';
import { GOVERNANCE_10_ACTION_PLAYBOOKS, buildTripleMcpConnectBundle } from './steward-mcp-connect.js';
import { handleStewardAdminRoute, handleStewardEditorAssistantRoute } from './steward-editor-panel.js';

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
      handler: async (arg1: any, arg2: any) => handleStewardAdminRoute(resolveActorContext(arg1, arg2)),
    },
    'editor/assistant': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, ui, actor } = resolveActorContext(arg1, arg2);
        const [settings, aiApiKey] = await Promise.all([readStewardSettings(ctx), readStewardByokSecret(ctx)]);
        return handleStewardEditorAssistantRoute({ ctx, input, ui, user: actor, settings, aiApiKey });
      },
    },
    ask: {
      public: true,
      methods: ['POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, hasActor, actorId } = resolveActorContext(arg1, arg2);
        const [settings, aiApiKey] = await Promise.all([readStewardSettings(ctx), readStewardByokSecret(ctx)]);
        if (!settings.publicAskEnabled) {
          return { ok: false, statusCode: 403, error: 'PUBLIC_ASK_DISABLED', creditsDebited: 0 };
        }
        const reqHeaders = arg1?.request?.headers || arg1?.headers;
        const cfIp =
          typeof reqHeaders?.get === 'function'
            ? reqHeaders.get('cf-connecting-ip')
            : reqHeaders?.['cf-connecting-ip'];
        const rateKey = String(arg1?.requestMeta?.ip || cfIp || (hasActor ? actorId : 'public_anon')).trim().slice(0, 128);
        const rl = await checkStewardAskRateLimit(ctx, rateKey, 20);
        if (!rl.allowed) {
          return { ok: false, statusCode: 429, error: 'ASK_RATE_LIMIT_EXCEEDED', creditsDebited: 0 };
        }
        const query = String(input?.query || input?.prompt || '').trim();
        return answerStewardGroundedQuery(ctx, query, settings, aiApiKey);
      },
    },
    'widget-config': {
      public: true,
      methods: ['GET'],
      cacheControl: 'public, max-age=60',
      handler: async (arg1: any, arg2: any) => {
        const ctx = arg2 || {};
        const settings = await readStewardSettings(ctx);
        return {
          ok: true,
          pluginId: STEWARD_PLUGIN_ID,
          enabled: settings.publicAskEnabled,
          provider: settings.aiProvider,
          askRoute: `/_emdash/api/plugins/${STEWARD_PLUGIN_ID}/ask`,
        };
      },
    },
    'mcp/ask': {
      permission: 'content:read',
      methods: ['POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input } = resolveActorContext(arg1, arg2);
        const [settings, aiApiKey] = await Promise.all([readStewardSettings(ctx), readStewardByokSecret(ctx)]);
        return answerStewardGroundedQuery(ctx, String(input?.query || ''), settings, aiApiKey);
      },
    },
    'mcp/playbooks': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async () => ({
        ok: true,
        pluginId: STEWARD_PLUGIN_ID,
        creditsDebited: 0,
        playbooks: GOVERNANCE_10_ACTION_PLAYBOOKS,
      }),
    },
    'mcp/connect-guide': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input } = resolveActorContext(arg1, arg2);
        const settings = await readStewardSettings(ctx);
        const origin = typeof input?.siteOrigin === 'string' && input.siteOrigin.trim() ? input.siteOrigin : settings.siteOrigin;
        return {
          ok: true,
          pluginId: STEWARD_PLUGIN_ID,
          creditsDebited: 0,
          ...buildTripleMcpConnectBundle(origin, STEWARD_PLUGIN_ID),
        };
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
        tabs: ['envelopes', 'assistant', 'playbooks', 'connect', 'templates', 'settings'],
        mcpTools: ['acta_steward_attestations', 'steward_ask_docs', 'steward_list_playbooks', 'steward_mcp_connect_config'],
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
      steward_ask_docs: {
        description: 'Query the indexed EmDash governance corpus with citations and an RFC 8785 retrieval digest (0 Cr).',
        route: 'mcp/ask',
        input: {
          type: 'object',
          properties: {
            query: { type: 'string', minLength: 1 },
          },
          required: ['query'],
          additionalProperties: false,
        } as any,
        destructive: false,
      },
      steward_list_playbooks: {
        description: 'List 1-click governance playbooks mapped to the 10 canonical A0..A5 Acta AI actions (0 Cr).',
        route: 'mcp/playbooks',
        input: { type: 'object', properties: {}, additionalProperties: false } as any,
        destructive: false,
      },
      steward_mcp_connect_config: {
        description: 'Generate ready-to-copy Triple-MCP Connect configs for Claude, ChatGPT, VS Code, Cursor, Goose, and Antigravity (0 Cr).',
        route: 'mcp/connect-guide',
        input: {
          type: 'object',
          properties: { siteOrigin: { type: 'string' } },
          additionalProperties: false,
        } as any,
        destructive: false,
      },
    },
  },
  hooks: {
    'content:afterSave': async (event: any, ctx: any) => {
      const entry = event?.content || event;
      const col = String(event?.collection || entry?.collection || 'posts');
      const settings = await readStewardSettings(ctx);
      await indexEntryForStewardAsk(ctx, col, entry, settings.siteOrigin);
    },
    'content:afterPublish': async (event: any, ctx: any) => {
      const entry = event?.content || event;
      const col = String(event?.collection || entry?.collection || 'posts');
      const settings = await readStewardSettings(ctx);
      await indexEntryForStewardAsk(ctx, col, { ...entry, status: 'published' }, settings.siteOrigin);
    },
    'content:afterUnpublish': async (event: any, ctx: any) => {
      const entry = event?.content || event;
      const col = String(event?.collection || entry?.collection || 'posts');
      const entryId = String(event?.id || entry?.id || '');
      if (entryId) await removeEntryFromStewardAsk(ctx, col, entryId);
    },
    'content:afterDelete': async (event: any, ctx: any) => {
      const entry = event?.content || event;
      const col = String(event?.collection || entry?.collection || 'posts');
      const entryId = String(event?.id || entry?.id || '');
      if (entryId) await removeEntryFromStewardAsk(ctx, col, entryId);
    },
  },
};

export default plugin;
