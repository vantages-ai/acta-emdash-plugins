/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-calculators/src/plugin.ts
 * STAGE-SEN-599: Canonical SandboxedPlugin TypeScript SSoT for
 * `@vantages/acta-calculators` (`r_ent2fncidz5hik4m`, v1.9.0).
 * Deterministic RFC 8785 calculator_quotes, Block Kit Simulator|Quotes|Presets UI,
 * MCP tool acta_calculators_simulate, strictly 0 Cr zero-debit.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import type { SandboxedPlugin } from 'emdash/plugin';
import {
  CALC_PLUGIN_ID,
  CALC_VERSION,
  PARITY_EUR_TO_CREDITS,
  computeCalculatorQuote,
} from './calculators-crypto.js';
import {
  getCalculatorQuoteById,
  listCalculatorQuotes,
  resolveCalcTenantId,
  saveCalculatorQuote,
} from './calculators-store.js';
import { buildCalculatorsAdminBlocks, type CalcAdminTab } from './calculators-blocks.js';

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

function readFormValues(ui: any, input?: any): Record<string, unknown> {
  const vals =
    (ui?.values && typeof ui.values === 'object' ? ui.values : null) ||
    (input?.values && typeof input.values === 'object' ? input.values : null) ||
    (ui?.state && typeof ui.state === 'object' ? ui.state : null) ||
    {};
  return vals && typeof vals === 'object' ? vals : {};
}

function resolveCalcActorRole(routeCtx?: any, ctx?: any): number {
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

const plugin: SandboxedPlugin = {
  mcp: {
    tools: {
      acta_calculators_simulate: {
        description:
          'Simulate a deterministic EU AI Act 4-tier risk classification, Art. 99 penalty ceiling, and EUR-to-Acta Credits quote (1 EUR = 10 Cr) with RFC 8785 digest (0 Cr debited).',
        route: 'mcp_simulate',
        destructive: false,
        input: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['simulate', 'list', 'get'] },
            quoteId: { type: 'string' },
            systemName: { type: 'string' },
            riskProfile: { type: 'string' },
            prohibited: { type: 'boolean' },
            annexIII: { type: 'boolean' },
            limitedRisk: { type: 'boolean' },
            globalTurnoverEur: { type: 'number' },
            eurAmount: { type: 'number' },
            persist: { type: 'boolean' },
            limit: { type: 'number' },
          },
        },
        output: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            quoteOnly: { type: 'boolean' },
            creditsDebited: { type: 'number' },
            quote: { type: 'object' },
            quotes: { type: 'array' },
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
          const tenantId = resolveCalcTenantId(ctx, routeCtx);
          const actionId = readActionId(ui, input);
          const formVals = readFormValues(ui, input);

          let activeTab: CalcAdminTab = 'simulator';
          let latestQuote: any = null;
          let toast: { type: 'success' | 'error'; message: string } | undefined;

          if (actionId === 'tab_quotes') activeTab = 'quotes';
          else if (actionId === 'tab_presets') activeTab = 'presets';
          else if (actionId === 'tab_simulator') activeTab = 'simulator';

          if (actionId === 'simulate_quote' || ui?.blockId === 'calc_simulate_quote_form') {
            activeTab = 'simulator';
            if (resolveCalcActorRole(routeCtx, ctx) < 20) {
              toast = { type: 'error', message: 'FORBIDDEN_ROLE_20_REQUIRED' };
            } else {
              const quote = await computeCalculatorQuote(
                {
                  systemName: formVals.system_name || 'governed-ai-system',
                  riskProfile: formVals.risk_profile || 'T1_MANDATORY',
                  globalTurnoverEur: formVals.global_turnover_eur,
                  eurAmount: formVals.eur_amount,
                },
                tenantId,
              );
              const saved = await saveCalculatorQuote(ctx, quote);
              latestQuote = saved.record;
              toast = {
                type: 'success',
                message: `Simulated ${quote.quoteId} (${quote.actaCredits} Cr, 0 Cr debited).`,
              };
            }
          }

          let corpusCount = 0;
          try {
            const res = await ctx.content.list('listings', { limit: 100 });
            const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
            corpusCount = items.length;
          } catch {
            corpusCount = 0;
          }

          const quotes = await listCalculatorQuotes(ctx, tenantId, 20);
          const blocks = buildCalculatorsAdminBlocks({
            activeTab,
            quotes,
            latestQuote: latestQuote || quotes[0] || null,
            corpusCount,
          });
          return toast ? { blocks, toast } : { blocks };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err || 'unknown_error');
          arg2?.log?.error?.(`[acta-calculators] ACTA_CALC_ADMIN_ROUTE: ${msg}`);
          return {
            blocks: [
              {
                type: 'banner',
                variant: 'error',
                title: 'ACTA_CALC_ADMIN_ERROR',
                description: 'Internal error in Acta Calculators admin route. Retry or inspect plugin logs.',
              },
            ],
            toast: { type: 'error', message: 'Internal error in Acta Calculators' },
          };
        }
      },
    },
    health: {
      public: true,
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: CALC_PLUGIN_ID,
        slug: 'acta-calculators',
        version: CALC_VERSION,
        publisherDid: 'did:web:vantages.app',
        parityEurToCredits: PARITY_EUR_TO_CREDITS,
        zeroDebitGuarantee: true,
        rfc8785QuotesEnabled: true,
      }),
    },
    evaluate: {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        const body = await readJsonBody(req, input);
        const tenantId = resolveCalcTenantId(ctx, routeCtx);
        const quote = await computeCalculatorQuote(body, tenantId, req);
        return {
          ok: true,
          quoteOnly: true,
          pluginId: CALC_PLUGIN_ID,
          riskTier: quote.riskTier,
          penaltyBasis: quote.penaltyBasis,
          penaltyCeilingEur: quote.penaltyCeilingEur,
          rfc8785Sha256: quote.rfc8785Sha256,
          creditsDebited: 0,
        };
      },
    },
    quote: {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : 'GET')).toUpperCase();
        const body = await readJsonBody(req, input);
        const tenantId = resolveCalcTenantId(ctx, routeCtx);
        const quote = await computeCalculatorQuote(body, tenantId, req);
        let persisted = false;
        if (method === 'POST' && body.persist !== false) {
          if (resolveCalcActorRole(routeCtx, ctx) < 20) {
            return { ok: false, statusCode: 403, error: 'FORBIDDEN_ROLE_20_REQUIRED_TO_PERSIST', quoteOnly: true, creditsDebited: 0 };
          }
          const saved = await saveCalculatorQuote(ctx, quote);
          persisted = saved.persisted;
        }
        return {
          ok: true,
          quoteOnly: true,
          pluginId: CALC_PLUGIN_ID,
          quoteId: quote.quoteId,
          riskTier: quote.riskTier,
          penaltyBasis: quote.penaltyBasis,
          penaltyCeilingEur: quote.penaltyCeilingEur,
          eurAmount: quote.eurAmount,
          actaCredits: quote.actaCredits,
          parityEurToCredits: PARITY_EUR_TO_CREDITS,
          rfc8785Sha256: quote.rfc8785Sha256,
          persisted,
          creditsDebited: 0,
        };
      },
    },
    quotes: {
      permission: 'content:read',
      methods: ['GET'],
      handler: async (arg1: any, arg2: any) => {
        const { routeCtx, ctx } = normalizeRouteArgs(arg1, arg2);
        const tenantId = resolveCalcTenantId(ctx, routeCtx);
        const quotes = await listCalculatorQuotes(ctx, tenantId, 20);
        return {
          ok: true,
          quoteOnly: true,
          pluginId: CALC_PLUGIN_ID,
          tenantId,
          quotes,
          creditsDebited: 0,
        };
      },
    },
    mcp_simulate: {
      permission: 'content:read',
      methods: ['POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input } = normalizeRouteArgs(arg1, arg2);
        if (!routeCtx?.user && !ctx?.user) {
          return { ok: false, statusCode: 401, error: 'UNAUTHORIZED_ACTOR', creditsDebited: 0 };
        }
        const body = await readJsonBody(req, input);
        const tenantId = resolveCalcTenantId(ctx, routeCtx);
        const action = String(body.action || 'simulate').trim().toLowerCase();

        if (action === 'list') {
          const limit = Number(body.limit || 20);
          const quotes = await listCalculatorQuotes(ctx, tenantId, Number.isFinite(limit) ? limit : 20);
          return {
            ok: true,
            quoteOnly: true,
            pluginId: CALC_PLUGIN_ID,
            tenantId,
            quotes,
            creditsDebited: 0,
          };
        }

        if (action === 'get') {
          const quoteId = String(body.quoteId || '').trim();
          if (!quoteId) {
            return { ok: false, statusCode: 400, error: 'QUOTE_ID_REQUIRED', creditsDebited: 0 };
          }
          const quote = await getCalculatorQuoteById(ctx, tenantId, quoteId);
          if (!quote) {
            return { ok: false, statusCode: 404, error: 'QUOTE_NOT_FOUND', creditsDebited: 0 };
          }
          return {
            ok: true,
            quoteOnly: true,
            pluginId: CALC_PLUGIN_ID,
            quote,
            creditsDebited: 0,
          };
        }

        if (body.persist !== false && resolveCalcActorRole(routeCtx, ctx) < 20) {
          return { ok: false, statusCode: 403, error: 'FORBIDDEN_ROLE_20_REQUIRED_TO_PERSIST', quoteOnly: true, creditsDebited: 0 };
        }
        let outQuote = await computeCalculatorQuote(body, tenantId, req);
        let persisted = false;
        if (body.persist !== false) {
          const saved = await saveCalculatorQuote(ctx, outQuote);
          persisted = saved.persisted;
          outQuote = saved.record;
        }
        return {
          ok: true,
          quoteOnly: true,
          pluginId: CALC_PLUGIN_ID,
          persisted,
          quote: outQuote,
          creditsDebited: 0,
        };
      },
    },
  },
};

export default plugin;
