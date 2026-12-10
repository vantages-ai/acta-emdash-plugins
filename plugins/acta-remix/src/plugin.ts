/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-remix/src/plugin.ts
 * STAGE-SEN-599: Canonical SandboxedPlugin TypeScript SSoT for
 * `@vantages/acta-remix` (`r_7l2mfthp4fus7pnx`, v1.9.0).
 * Versioned RFC 8785 hash-locked remix_templates, strict DRAFT_UNSEALED clamp,
 * Block Kit Templates|Drafts|Dockets UI, MCP tool acta_remix_templates (0 Cr).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import type { SandboxedPlugin } from 'emdash/plugin';
import {
  REMIX_PLUGIN_ID,
  REMIX_STAGES,
  REMIX_VERSION,
} from './remix-crypto.js';
import {
  createIdempotentRemixDraft,
  createVersionedRemixTemplate,
  getLatestRemixTemplate,
  listRemixDrafts,
  listRemixTemplates,
  resolveRemixActorId,
  resolveRemixTenantId,
} from './remix-store.js';
import { buildRemixAdminBlocks, type RemixAdminTab } from './remix-blocks.js';

const MAX_ROWS = 12;

function normalizeRouteArgs(arg1: any, arg2: any) {
  if (arg2 && (arg1?.input !== undefined || arg1?.ui !== undefined || arg1?.user !== undefined || arg1?.request)) {
    return {
      req: arg1.request || null,
      routeCtx: arg1,
      ctx: arg2,
      input: arg1.input && typeof arg1.input === 'object' ? arg1.input : null,
      ui: arg1.ui || null,
    };
  }
  return {
    req: arg1 || null,
    routeCtx: null,
    ctx: arg2 || {},
    input: arg1?.input && typeof arg1.input === 'object' ? arg1.input : arg2?.input || null,
    ui: arg1?.ui || null,
  };
}

function readHeaderValue(hdrs: any, name: string): string {
  if (!hdrs) return '';
  const target = name.toLowerCase();
  if (typeof hdrs.get === 'function') {
    return String(hdrs.get(name) ?? hdrs.get(target) ?? '').trim();
  }
  if (typeof hdrs === 'object') {
    for (const [k, v] of Object.entries(hdrs)) {
      if (k.toLowerCase() === target && typeof v === 'string') return v.trim();
    }
  }
  return '';
}

async function readJsonBody(req: any, input: Record<string, unknown> | null): Promise<Record<string, unknown>> {
  if (input && typeof input === 'object') return input;
  if (req && typeof req.json === 'function') {
    const parsed = await req.json().catch(() => ({}));
    return parsed && typeof parsed === 'object' ? parsed : {};
  }
  return {};
}

function readActionId(ui: any, input?: any): string {
  return String(
    ui?.actionId || ui?.action_id || ui?.triggerId || input?.action_id || input?.actionId || '',
  ).trim();
}

function resolveRemixActorRole(routeCtx?: any, ctx?: any): number {
  const actor = routeCtx?.user || ctx?.user || ctx?.actor || null;
  if (!actor) return 0;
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
  return Number(actor?.roleLevel ?? roleFromNum ?? roleFromName ?? 0);
}

function readFormValues(ui: any, input?: any): Record<string, unknown> {
  const vals =
    (ui?.values && typeof ui.values === 'object' ? ui.values : null) ||
    (input?.values && typeof input.values === 'object' ? input.values : null) ||
    (ui?.state && typeof ui.state === 'object' ? ui.state : null) ||
    {};
  return vals && typeof vals === 'object' ? vals : {};
}

const plugin: SandboxedPlugin = {
  mcp: {
    tools: {
      acta_remix_templates: {
        description:
          'List, inspect, or create versioned RFC 8785 hash-locked draft remix_templates (strictly clamped to DRAFT_UNSEALED for Role 20 contributors, 0 Cr debited).',
        route: 'mcp_templates',
        destructive: false,
        input: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'get', 'create_draft_template'] },
            templateKey: { type: 'string' },
            stage: { type: 'string', enum: [...REMIX_STAGES] },
            title: { type: 'string' },
            bodyTemplate: { type: 'string' },
            expectedParentHash: { type: 'string' },
            limit: { type: 'number' },
          },
        },
        output: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            creditsDebited: { type: 'number' },
            template: { type: 'object' },
            templates: { type: 'array' },
          },
        },
      },
    },
  },
  routes: {
    admin: {
      permission: 'content:read_drafts',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        try {
          const { routeCtx, ctx, input, ui } = normalizeRouteArgs(arg1, arg2);
          const tenantId = resolveRemixTenantId(ctx, routeCtx);
          const actorId = resolveRemixActorId(routeCtx, ctx);
          const actionId = readActionId(ui, input);
          const formVals = readFormValues(ui, input);

          let activeTab: RemixAdminTab = 'templates';
          let conflictBanner: string | undefined;
          let toast: { type: 'success' | 'error'; message: string } | undefined;

          if (actionId === 'tab_drafts') activeTab = 'drafts';
          else if (actionId === 'tab_dockets') activeTab = 'dockets';
          else if (actionId === 'tab_templates') activeTab = 'templates';

          if (actionId === 'save_template_version' || ui?.blockId === 'remix_create_template_form') {
            activeTab = 'templates';
            if (resolveRemixActorRole(routeCtx, ctx) < 20) {
              conflictBanner = 'FORBIDDEN_ROLE_20_REQUIRED: Contributor Role >= 20 required to create draft templates.';
              toast = { type: 'error', message: 'FORBIDDEN_ROLE_20_REQUIRED' };
            } else {
              const res = await createVersionedRemixTemplate(
                ctx,
                tenantId,
                {
                  templateKey: formVals.template_key,
                  stage: formVals.stage,
                  title: formVals.title,
                  bodyTemplate: formVals.body_template,
                  expectedParentHash: formVals.expected_parent_hash ? String(formVals.expected_parent_hash) : undefined,
                },
                actorId,
              );
              if (!res.ok) {
                conflictBanner = `${res.error || 'CREATE_FAILED'}${res.expectedHash ? ` (expected parent hash: ${res.expectedHash})` : ''}`;
                toast = { type: 'error', message: res.error || 'Template creation failed' };
              } else if (res.template) {
                toast = {
                  type: 'success',
                  message: `Saved ${res.template.templateKey} v${res.template.version} (${res.template.vos_notary_status}).`,
                };
              }
            }
          } else if (actionId === 'create_remix_draft' || ui?.blockId === 'remix_create_draft_form') {
            activeTab = 'drafts';
            if (resolveRemixActorRole(routeCtx, ctx) < 20) {
              conflictBanner = 'FORBIDDEN_ROLE_20_REQUIRED: Contributor Role >= 20 required to create drafts.';
              toast = { type: 'error', message: 'FORBIDDEN_ROLE_20_REQUIRED' };
            } else {
              const draftRes = await createIdempotentRemixDraft({
                ctx,
                tenantId,
                title: String(formVals.draft_title || 'Untitled Evidence Draft'),
                templateKey: formVals.template_key ? String(formVals.template_key) : undefined,
                idempotencyKey: formVals.idempotency_key ? String(formVals.idempotency_key) : undefined,
              });
              toast = {
                type: 'success',
                message: `Created ${draftRes.record.draftId} (${draftRes.record.vos_notary_status}).`,
              };
            }
          }

          let dockets: Array<{ title: string; tier: string; state: string }> = [];
          try {
            const res = await ctx.content.list('sigils', { limit: 100 });
            let items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
            if (items.length === 0) {
              const fallbackRes = await ctx.content.list('listings', { limit: 100 });
              items = Array.isArray(fallbackRes?.items)
                ? fallbackRes.items
                : Array.isArray(fallbackRes)
                  ? fallbackRes
                  : [];
            }
            dockets = items.slice(0, MAX_ROWS).map((item: any) => {
              const d = item?.data || item || {};
              return {
                title: String(d.title || item?.slug || 'governed-system'),
                tier: String(d.agent_readiness_level || d.risk_tier || 'T2_GOVERNED'),
                state: String(d.vos_notary_status || item?.status || 'DRAFT_UNSEALED'),
              };
            });
          } catch {
            dockets = [];
          }

          const templates = await listRemixTemplates(ctx, tenantId, { limit: 50 });
          const drafts = await listRemixDrafts(ctx, tenantId, 20);
          const blocks = buildRemixAdminBlocks({
            activeTab,
            templates,
            drafts,
            dockets,
            conflictBanner,
          });
          return toast ? { blocks, toast } : { blocks };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err || 'unknown_error');
          arg2?.log?.error?.(`[acta-remix] ACTA_REMIX_ADMIN_ROUTE: ${msg}`);
          return {
            blocks: [
              {
                type: 'banner',
                variant: 'alert',
                title: 'ACTA_INTERNAL_ERROR',
                description: 'Internal error ACTA_REMIX_ADMIN_ROUTE. Retry or contact your Steward.',
              },
            ],
            toast: { type: 'error', message: 'Internal error ACTA_REMIX_ADMIN_ROUTE' },
          };
        }
      },
    },
    health: {
      public: true,
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: REMIX_PLUGIN_ID,
        slug: 'acta-remix',
        version: REMIX_VERSION,
        publisherDid: 'did:web:vantages.app',
        draftClampStatus: 'DRAFT_UNSEALED',
        hashLockMode: 'RFC8785_IMMUTABLE_VERSIONED',
      }),
    },
    board: {
      permission: 'content:read',
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: REMIX_PLUGIN_ID,
        docketStages: [...REMIX_STAGES],
      }),
    },
    draft: {
      permission: 'content:edit_own_drafts',
      methods: ['POST'],
      request: { body: 'json', headers: ['idempotency-key'] } as any,
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : '')).toUpperCase();
        if (method !== 'POST') {
          return { ok: false, statusCode: 405, error: 'METHOD_NOT_ALLOWED', creditsDebited: 0 };
        }
        const body = await readJsonBody(req, input);
        const tenantId = resolveRemixTenantId(ctx, routeCtx);
        const rawIdemKey = String(
          body.idempotencyKey ||
            readHeaderValue(req?.headers, 'idempotency-key') ||
            readHeaderValue(routeCtx?.headers, 'idempotency-key') ||
            readHeaderValue(routeCtx?.request?.headers, 'idempotency-key') ||
            readHeaderValue(arg1?.headers, 'idempotency-key') ||
            '',
        ).trim();
        const res = await createIdempotentRemixDraft({
          ctx,
          tenantId,
          title: String(body.title || 'Untitled Evidence Draft'),
          templateKey: body.templateKey ? String(body.templateKey) : undefined,
          idempotencyKey: rawIdemKey || undefined,
        });
        return {
          ok: true,
          ...res.record,
          ...(res.deduplicated ? { deduplicated: true } : {}),
          persisted: res.persisted,
          creditsDebited: 0,
        };
      },
    },
    templates: {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : 'GET')).toUpperCase();
        const tenantId = resolveRemixTenantId(ctx, routeCtx);
        if (method === 'GET') {
          const templates = await listRemixTemplates(ctx, tenantId, { limit: 50 });
          return { ok: true, pluginId: REMIX_PLUGIN_ID, tenantId, templates, creditsDebited: 0 };
        }
        if (method !== 'POST') {
          return { ok: false, statusCode: 405, error: 'METHOD_NOT_ALLOWED', creditsDebited: 0 };
        }
        if (!routeCtx?.user && !ctx?.user) {
          return { ok: false, statusCode: 401, error: 'UNAUTHORIZED_ACTOR', creditsDebited: 0 };
        }
        if (resolveRemixActorRole(routeCtx, ctx) < 20) {
          return { ok: false, statusCode: 403, error: 'FORBIDDEN_ROLE_20_REQUIRED', creditsDebited: 0 };
        }
        const body = await readJsonBody(req, input);
        const actorId = resolveRemixActorId(routeCtx, ctx);
        const created = await createVersionedRemixTemplate(ctx, tenantId, body, actorId);
        return { pluginId: REMIX_PLUGIN_ID, ...created };
      },
    },
    mcp_templates: {
      permission: 'content:edit_own_drafts',
      methods: ['POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        if (!routeCtx?.user && !ctx?.user) {
          return { ok: false, statusCode: 401, error: 'UNAUTHORIZED_ACTOR', creditsDebited: 0 };
        }
        const body = await readJsonBody(req, input);
        const tenantId = resolveRemixTenantId(ctx, routeCtx);
        const action = String(body.action || 'list').trim().toLowerCase();

        if (action === 'get') {
          const key = String(body.templateKey || '').trim();
          const template = await getLatestRemixTemplate(ctx, tenantId, key);
          if (!template) {
            return { ok: false, statusCode: 404, error: 'TEMPLATE_NOT_FOUND', creditsDebited: 0 };
          }
          return { ok: true, pluginId: REMIX_PLUGIN_ID, template, creditsDebited: 0 };
        }

        if (action === 'create_draft_template') {
          if (resolveRemixActorRole(routeCtx, ctx) < 20) {
            return { ok: false, statusCode: 403, error: 'FORBIDDEN_ROLE_20_REQUIRED', creditsDebited: 0 };
          }
          const actorId = resolveRemixActorId(routeCtx, ctx);
          const created = await createVersionedRemixTemplate(ctx, tenantId, body, actorId);
          return { pluginId: REMIX_PLUGIN_ID, ...created };
        }

        const templates = await listRemixTemplates(ctx, tenantId, {
          templateKey: body.templateKey ? String(body.templateKey) : undefined,
          stage: body.stage ? String(body.stage) : undefined,
          limit: Number(body.limit || 50),
        });
        return { ok: true, pluginId: REMIX_PLUGIN_ID, tenantId, templates, creditsDebited: 0 };
      },
    },
  },
};

export default plugin;
