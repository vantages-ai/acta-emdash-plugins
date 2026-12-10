/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-radar/src/plugin.ts
 * STAGE-SEN-594a (v1.9.0): 5-Tab AI Governance Radar + Sandbox Quick 1-Page Investigate
 * (`@vantages/acta-radar`, `r_sp75zncsdaea6rh5`).
 * Tabs: Overview & Readiness | Investigate | Compliance Evidence (10 GOV-*) |
 *       Governance Inventory | Redirect Guard.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 500 LOC.
 */

import type { SandboxedPlugin } from 'emdash/plugin';
import {
  GOV_COMPLIANCE_RULES,
  RADAR_MAX_ROWS,
  buildComplianceTabBlocks,
  buildInventoryTabBlocks,
  buildRedirectsTabBlocks,
  discoverCollectionsDynamic,
  sampleEntriesAcrossCollections,
} from './radar-helpers.js';
import { runSandboxQuickScan } from './radar-engine.js';
import { buildInvestigateTabBlocks } from './radar-investigate-ui.js';
import {
  canActorViewScan,
  purgeExpiredScans,
  resolveActorTenantId,
} from './scan-retention.js';
import { verifyDomainOwnership } from './scan-ownership.js';
import { manageWatchlist, runCloudflareUrlScannerV2, startOrAdvanceVerifiedCrawl } from './radar-crawl-and-engine2.js';
import {
  DRIFT_SENTINEL_CRON_NAME,
  DRIFT_SENTINEL_SCHEDULE,
  MCP_RADAR_PROBLEMS_INPUT_SCHEMA,
  MCP_RADAR_PROBLEMS_OUTPUT_SCHEMA,
  handleHealthTabFlow,
  handleMcpProblemsRoute,
  runDriftSentinelSweep,
} from './radar-health-and-drift.js';
import {
  MCP_RADAR_SCAN_INPUT_SCHEMA,
  MCP_RADAR_SCAN_OUTPUT_SCHEMA,
  MCP_RADAR_REPORTS_INPUT_SCHEMA,
  MCP_RADAR_REPORTS_OUTPUT_SCHEMA,
  safeStr,
  normalizeRouteArgs,
  listStorageItems,
  resolveRadarTab,
  resolveInvestigateFilter,
  buildReportRow,
  buildWidgetPayload,
} from './radar-plugin-helpers.js';

const plugin: SandboxedPlugin = {
  hooks: {
    'plugin:activate': async (_event: any, ctx: any) => {
      if (ctx?.cron && typeof ctx.cron.schedule === 'function') {
        await ctx.cron.schedule('purge-scans', { schedule: '0 3 * * *' }).catch(() => {});
        await ctx.cron.schedule(DRIFT_SENTINEL_CRON_NAME, { schedule: DRIFT_SENTINEL_SCHEDULE }).catch(() => {});
      }
    },
    cron: async (event: any, ctx: any) => {
      if (event?.name === 'purge-scans') {
        await purgeExpiredScans(ctx);
      } else if (event?.name === DRIFT_SENTINEL_CRON_NAME) {
        await runDriftSentinelSweep(ctx);
      }
    },
    'plugin:deactivate': async (_event: any, ctx: any) => {
      if (ctx?.cron && typeof ctx.cron.cancel === 'function') {
        await ctx.cron.cancel('purge-scans').catch(() => {});
        await ctx.cron.cancel(DRIFT_SENTINEL_CRON_NAME).catch(() => {});
      }
    },
  },
  routes: {
    admin: {
      permission: 'content:read_drafts',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        try {
          const { routeCtx, ctx, input, actor } = normalizeRouteArgs(arg1, arg2);
          const vals = input?.values && typeof input.values === 'object' ? input.values : {};
          const page = safeStr(input?.page, 120);
          const actionId = safeStr(input?.action_id, 60);
          const filter = String(vals.filter || 'account').trim().toLowerCase() === 'public' ? 'public' : 'account';
          const query = safeStr(vals.query, 120).trim();
          const redirectCsv = safeStr(vals.redirect_csv, 2000);
          const activeTab = resolveRadarTab(page, actionId);

          const ui = (routeCtx?.ui || ctx?.ui || arg1?.ui) as any;
          const rawRole = String(actor?.role ?? '').trim().toLowerCase();
          const roleFromName = rawRole === 'admin' ? 50 : rawRole === 'editor' ? 40 : rawRole === 'author' ? 30 : rawRole === 'contributor' ? 20 : rawRole === 'subscriber' ? 10 : null;
          const roleFromNum = typeof actor?.role === 'number' ? actor.role : /^\d+$/.test(rawRole) ? Number(rawRole) : null;
          const actorRole = Number(actor?.roleLevel ?? roleFromNum ?? roleFromName ?? 0);
          const isPlatformAdmin = Boolean(actor?.isPlatformAdmin) || rawRole === 'admin' || actorRole >= 50;
          const isWidget = page.startsWith('widget:') || ui?.surface === 'dashboard-widget' || Boolean(ctx?.widget);
          const hasActor = Boolean(actor && (actor.id || actor.email || actor.role !== undefined || actor.roleLevel !== undefined));
          const isInvestigateAllowed = activeTab === 'investigate' && actorRole >= 20;
          if (!isWidget && !isInvestigateAllowed && hasActor && actorRole < 40 && !isPlatformAdmin) {
            return {
              blocks: [
                {
                  type: 'banner',
                  variant: 'alert',
                  title: 'STEWARD_ROLE_40_REQUIRED',
                  description: 'Role >= 40 Steward/Editor required for full Acta Radar administration. Dashboard widgets and Investigate remain accessible for Role >= 20.',
                },
                {
                  type: 'actions',
                  elements: [
                    { type: 'button', action_id: 'tab_investigate', label: 'Open Investigate' },
                    { type: 'link', label: 'Run Public Scan (/scan)', target: { kind: 'external', url: 'https://vantages.app/scan' }, appearance: 'primary' },
                  ],
                },
              ],
            };
          }

          let latestScan: any = null;
          let scanError: string | null = null;
          let activeCrawlJob: any = null;
          let ownershipNotice: any = null;
          let engine2Notice: string | null = null;
          const resolvedTenantId = resolveActorTenantId(actor);
          const hasEngine2Config = Boolean(await ctx?.settings?.get?.('cloudflareAccountId').catch(() => ''));

          if (actionId === 'run_quick_scan') {
            const scanRes = await runSandboxQuickScan({
              ctx,
              actor,
              rawUrl: vals.url || vals.targetUrl,
              visibility: vals.visibility || 'private',
            });
            if (scanRes.ok) latestScan = scanRes.record;
            else scanError = scanRes.error || 'QUICK_SCAN_FAILED';
          } else if (actionId === 'run_engine2_scan') {
            const e2 = await runCloudflareUrlScannerV2({ ctx, actor, rawUrl: vals.url || vals.targetUrl || latestScan?.normalizedUrl, visibility: vals.visibility || 'unlisted' });
            if (e2.ok) engine2Notice = `Submitted Unlisted/Public Cloudflare URL Scan UUID=${e2.cfScanUuid}`;
            else scanError = e2.error || 'ENGINE2_SCAN_FAILED';
          } else if (actionId === 'run_verified_crawl' || actionId.startsWith('continue_crawl_')) {
            const resumeId = actionId.startsWith('continue_crawl_') ? actionId.slice('continue_crawl_'.length) : undefined;
            const crawlRes = await startOrAdvanceVerifiedCrawl({
              ctx,
              actor,
              rawUrl: vals.url || vals.targetUrl,
              visibility: vals.visibility || 'private',
              scanId: resumeId,
            });
            if (!crawlRes.ok) {
              scanError = crawlRes.error || 'VERIFIED_CRAWL_FAILED';
              if (crawlRes.ownership) ownershipNotice = crawlRes.ownership;
            } else if (crawlRes.status === 'completed') {
              latestScan = crawlRes.record;
              activeCrawlJob = crawlRes.job;
            } else {
              activeCrawlJob = crawlRes.job;
            }
          } else if (actionId === 'verify_domain_ownership') {
            ownershipNotice = await verifyDomainOwnership({
              ctx,
              tenantId: resolvedTenantId,
              rawDomainOrUrl: safeStr(vals.domain || vals.url || vals.targetUrl, 200),
            });
          }

          let watchlistDomains: any[] = [];
          try {
            if ((actionId === 'add_watchlist' || actionId.startsWith('remove_watchlist_')) && actorRole < 40 && !isPlatformAdmin) {
              scanError = 'STEWARD_ROLE_40_REQUIRED: Role >= 40 required to modify tenant watchlists.';
              const wlRes = await manageWatchlist({ ctx, tenantId: resolvedTenantId, action: 'list' });
              watchlistDomains = wlRes.domains;
            } else if (actionId === 'add_watchlist') {
              const wlRes = await manageWatchlist({
                ctx,
                tenantId: resolvedTenantId,
                action: 'add',
                rawDomain: safeStr(vals.domain || vals.url, 160),
              });
              watchlistDomains = wlRes.domains;
              if (!wlRes.ok && wlRes.error) scanError = wlRes.error;
            } else if (actionId.startsWith('remove_watchlist_')) {
              const wlRes = await manageWatchlist({
                ctx,
                tenantId: resolvedTenantId,
                action: 'remove',
                rawDomain: actionId.slice('remove_watchlist_'.length),
              });
              watchlistDomains = wlRes.domains;
            } else if (activeTab === 'investigate') {
              const wlRes = await manageWatchlist({ ctx, tenantId: resolvedTenantId, action: 'list' });
              watchlistDomains = wlRes.domains;
            }
          } catch {
            watchlistDomains = [];
          }

          const actorTenantId = safeStr(actor?.tenantId, 120).trim();
          let storedReports: any[] = [];
          let alertsCount = 0;
          try {
            const rawItems = await listStorageItems(ctx, 'radar_findings', 80);
            storedReports = rawItems.filter((r) => canActorViewScan(r, actor, isPlatformAdmin));
            const rawAlerts = await listStorageItems(ctx, 'radar_watchlist_alerts', 20);
            alertsCount = rawAlerts.filter((a) => {
              if (!a || typeof a !== 'object') return false;
              if (isPlatformAdmin) return true;
              return Boolean(actorTenantId) && a.tenantId === actorTenantId;
            }).length;
          } catch {
            storedReports = [];
            alertsCount = 0;
          }

          if (isWidget) {
            return buildWidgetPayload(storedReports, alertsCount);
          }

          const navBlocks: any[] = [
            { type: 'header', text: 'Acta Radar -- AI Governance & Readiness' },
            {
              type: 'actions',
              elements: [
                { type: 'button', action_id: 'tab_readiness', label: 'Overview & Readiness', style: activeTab === 'readiness' ? 'primary' : undefined },
                { type: 'button', action_id: 'tab_investigate', label: 'Investigate', style: activeTab === 'investigate' ? 'primary' : undefined },
                { type: 'button', action_id: 'tab_health', label: 'Health & Drift', style: activeTab === 'health' ? 'primary' : undefined },
                { type: 'button', action_id: 'tab_compliance', label: 'Compliance Evidence (10)', style: activeTab === 'compliance' ? 'primary' : undefined },
                { type: 'button', action_id: 'tab_inventory', label: 'Governance Inventory', style: activeTab === 'inventory' ? 'primary' : undefined },
                { type: 'button', action_id: 'tab_redirects', label: 'Redirect Guard', style: activeTab === 'redirects' ? 'primary' : undefined },
              ],
            },
          ];

          if (activeTab === 'investigate') {
            if (!latestScan && actionId.startsWith('inspect_scan_')) {
              const targetScanId = actionId.slice('inspect_scan_'.length);
              latestScan = storedReports.find((r) => String(r?.scanId || '') === targetScanId) || null;
              if (!latestScan) scanError = 'SCAN_NOT_FOUND_OR_UNAUTHORIZED';
            }
            return {
              blocks: [
                ...navBlocks,
                ...buildInvestigateTabBlocks({
                  reports: storedReports,
                  visFilter: resolveInvestigateFilter(actionId),
                  latestScan,
                  scanError,
                  activeCrawlJob,
                  ownershipNotice,
                  watchlistDomains,
                  hasEngine2Config,
                  engine2Notice,
                }),
              ],
            };
          }

          if (activeTab === 'health') {
            const healthBlocks = await handleHealthTabFlow({ ctx, tenantId: resolvedTenantId, isPlatformAdmin, actionId, storedReports, host: safeStr(vals.host, 120) });
            return { blocks: [...navBlocks, ...healthBlocks] };
          }

          if (activeTab === 'compliance') {
            const cols = await discoverCollectionsDynamic(ctx);
            const samples = await sampleEntriesAcrossCollections(ctx, cols, RADAR_MAX_ROWS);
            return { blocks: [...navBlocks, ...buildComplianceTabBlocks(cols, samples)] };
          }
          if (activeTab === 'inventory') {
            const cols = await discoverCollectionsDynamic(ctx);
            const samples = await sampleEntriesAcrossCollections(ctx, cols, RADAR_MAX_ROWS);
            return { blocks: [...navBlocks, ...buildInventoryTabBlocks(cols, samples, query)] };
          }
          if (activeTab === 'redirects') {
            return { blocks: [...navBlocks, ...buildRedirectsTabBlocks(redirectCsv)] };
          }

          let filtered = storedReports;
          if (filter === 'public') {
            filtered = filtered.filter((r) => r?.visibility === 'public');
          }
          if (query) {
            const qLower = query.toLowerCase();
            filtered = filtered.filter((r) => {
              const hay = `${safeStr(r?.targetHost, 120)} ${safeStr(r?.normalizedUrl, 200)} ${safeStr(r?.verdict, 40)}`.toLowerCase();
              return hay.includes(qLower);
            });
          }

          const readyCount = filtered.filter((r) => r?.verdict === 'Governance-Ready').length;
          const gapsCount = filtered.filter((r) => r?.verdict === 'Gaps Detected').length;
          const unsafeCount = filtered.filter((r) => r?.verdict === 'Not Safe').length;
          const rows = filtered.slice(0, RADAR_MAX_ROWS).map(buildReportRow);

          const blocks: any[] = [
            ...navBlocks,
            {
              type: 'stats',
              items: [
                { label: 'Governance-Ready', value: readyCount },
                { label: 'Gaps Detected', value: gapsCount },
                { label: 'Not Safe', value: unsafeCount },
                { label: 'Watchlist Alerts', value: alertsCount },
              ],
            },
            {
              type: 'form',
              block_id: 'acta_radar_filter_form',
              fields: [
                {
                  type: 'select',
                  action_id: 'filter',
                  label: 'Scope',
                  initial_value: filter,
                  options: [
                    { label: 'Account Scans (Tenant-Scoped)', value: 'account' },
                    { label: 'Public Verified Only', value: 'public' },
                  ],
                },
                { type: 'text_input', action_id: 'query', label: 'Filter by Host or Verdict', initial_value: query },
              ],
              submit: { action_id: 'apply_filter', label: 'Apply Filter' },
            },
          ];

          if (rows.length === 0) {
            blocks.push({
              type: 'empty',
              title: 'No scan reports found for this filter',
              description: 'Run a 1-click readiness scan at https://vantages.app/scan to record a governance baseline.',
            });
          } else {
            blocks.push({
              type: 'table',
              page_action_id: 'acta_radar_table',
              columns: [
                { key: 'targetHost', label: 'Target Host' },
                { key: 'visibility', label: 'Visibility', format: 'badge' },
                { key: 'verdict', label: 'Verdict', format: 'badge' },
                { key: 'delta', label: 'Delta' },
                { key: 'open', label: '', format: 'element' },
              ],
              rows,
            });
          }

          blocks.push({
            type: 'actions',
            elements: [
              { type: 'link', label: 'Run New Scan (/scan)', target: { kind: 'external', url: 'https://vantages.app/scan' }, appearance: 'primary' },
              { type: 'link', label: 'Open Triage Board (/bot)', target: { kind: 'external', url: 'https://vantages.app/bot' }, appearance: 'inline' },
            ],
          });

          return { blocks };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return {
            blocks: [
              {
                type: 'banner',
                variant: 'alert',
                title: 'ACTA_INTERNAL_ERROR: ACTA_RADAR_ADMIN_ROUTE',
                description: `Acta Radar encountered an internal error and failed closed (${msg.slice(0, 180)}).`,
              },
            ],
          };
        }
      },
    },
    health: {
      public: true,
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: 'r_sp75zncsdaea6rh5',
        slug: 'acta-radar',
        version: '1.9.2',
        publisherDid: 'did:web:vantages.app',
        tabs: ['readiness', 'investigate', 'health', 'compliance', 'inventory', 'redirects'],
        rulesCount: GOV_COMPLIANCE_RULES.length,
        lanes: ['NEEDS_REVIEWER_ART14', 'WORKING', 'WAITING_ON_CI_7_7', 'READY_FOR_NOTARY_SEAL'],
      }),
    },
    scan: {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { req, routeCtx, ctx, input, actor } = normalizeRouteArgs(arg1, arg2);
        const method = String(req?.method || routeCtx?.request?.method || (input ? 'POST' : 'GET')).toUpperCase();
        const url = new URL(String(req?.url || 'https://vantages.app/scan'));
        const targetUrl = safeStr(input?.targetUrl || input?.url, 240) || url.searchParams.get('targetUrl') || '';
        if (method === 'POST' && targetUrl && typeof ctx?.http?.fetch === 'function') {
          const res = await runSandboxQuickScan({
            ctx,
            actor,
            rawUrl: targetUrl,
            visibility: input?.visibility || 'private',
          });
          if (!res.ok) {
            return { ok: false, pluginId: 'r_sp75zncsdaea6rh5', version: '1.9.2', error: res.error, creditsDebited: 0 };
          }
          return {
            ok: true,
            pluginId: 'r_sp75zncsdaea6rh5',
            version: '1.9.2',
            scanId: res.record.scanId,
            targetUrl: res.record.normalizedUrl,
            visibility: res.record.visibility,
            verdict: res.record.verdict,
            observationHash: res.record.observationHash,
            notChecked: res.record.notChecked,
            creditsDebited: 0,
          };
        }
        return {
          ok: true,
          method,
          status: 'READ_ONLY_INFO',
          readOnly: method === 'GET',
          pluginId: 'r_sp75zncsdaea6rh5',
          version: '1.9.2',
          targetUrl: targetUrl || 'https://vantages.app',
          verdict: 'NOT_CHECKED',
          rulesCount: GOV_COMPLIANCE_RULES.length,
          creditsDebited: 0,
        };
      },
    },
    board: {
      permission: 'content:read',
      methods: ['GET'],
      handler: async () => ({
        ok: true,
        pluginId: 'r_sp75zncsdaea6rh5',
        version: '1.9.2',
        lanes: ['NEEDS_REVIEWER_ART14', 'WORKING', 'WAITING_ON_CI_7_7', 'READY_FOR_NOTARY_SEAL'],
        canonicalBoardUrl: 'https://vantages.app/bot',
      }),
    },
    'mcp/scan': {
      permission: 'content:read',
      methods: ['POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, actor } = normalizeRouteArgs(arg1, arg2);
        if (input?.scanId && typeof ctx?.kv?.get === 'function') {
          const isAdm = Boolean(actor?.isPlatformAdmin) || Number(actor?.roleLevel ?? 0) >= 50 || String(actor?.role || '').toLowerCase() === 'admin';
          const job = await ctx.kv.get(`scan_job:${safeStr(input.scanId, 80)}`).catch(() => null);
          if (job && canActorViewScan(job, actor, isAdm)) {
            return { ok: true, scanId: job.scanId, status: job.status, visited: job.visited?.length ?? 0 };
          }
          if (job) return { ok: false, error: 'CROSS_TENANT_OR_PRIVATE_CRAWL_FORBIDDEN' };
        }
        if (input?.mode === 'verified_crawl') {
          const cr = await startOrAdvanceVerifiedCrawl({
            ctx,
            actor,
            rawUrl: input?.url,
            visibility: input?.visibility || 'private',
            scanId: input?.scanId,
          });
          if (!cr.ok) return { ok: false, error: cr.error };
          return {
            ok: true,
            scanId: cr.record?.scanId || cr.job?.scanId,
            status: cr.status,
            verdict: cr.record?.verdict,
            observationHash: cr.record?.observationHash,
            notChecked: cr.record?.notChecked || [],
          };
        }
        const res = await runSandboxQuickScan({
          ctx,
          actor,
          rawUrl: input?.url,
          visibility: input?.visibility || 'private',
        });
        if (!res.ok) return { ok: false, error: res.error };
        return {
          ok: true,
          scanId: res.record.scanId,
          status: 'completed',
          verdict: res.record.verdict,
          observationHash: res.record.observationHash,
          notChecked: res.record.notChecked,
        };
      },
    },
    'mcp/reports': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: async (arg1: any, arg2: any) => {
        const { ctx, input, actor } = normalizeRouteArgs(arg1, arg2);
        const rawRole = String(actor?.role ?? '').trim().toLowerCase();
        const actorRole = Number(actor?.roleLevel ?? (rawRole === 'admin' ? 50 : rawRole === 'contributor' ? 20 : 0));
        const isPlatformAdmin = Boolean(actor?.isPlatformAdmin) || rawRole === 'admin' || actorRole >= 50;
        const visFilter = String(input?.visibility || 'all').toLowerCase();
        const limit = Math.min(50, Math.max(1, Number(input?.limit ?? 15) || 15));
        const rawItems = await listStorageItems(ctx, 'radar_findings', 80);
        const visible = rawItems
          .filter((r) => canActorViewScan(r, actor, isPlatformAdmin))
          .filter((r) => visFilter === 'all' || String(r?.visibility || '').toLowerCase() === visFilter)
          .slice(0, limit)
          .map((r) => ({
            scanId: r.scanId,
            targetHost: r.targetHost,
            visibility: r.visibility,
            verdict: r.verdict,
            observationHash: r.observationHash,
            notChecked: r.notChecked || [],
            createdAt: r.createdAt,
          }));
        return { ok: true, count: visible.length, items: visible };
      },
    },
    'mcp/problems': {
      permission: 'content:read',
      methods: ['GET', 'POST'],
      handler: handleMcpProblemsRoute,
    },
  },
  mcp: {
    tools: {
      acta_radar_scan: {
        description: 'Run a Quick 1-page AI governance scan or verified crawl batch and return an RFC 8785 receipt with NOT_CHECKED gaps.',
        route: 'mcp/scan',
        input: MCP_RADAR_SCAN_INPUT_SCHEMA as any,
        output: MCP_RADAR_SCAN_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_radar_reports: {
        description: 'List actor and tenant-scoped Acta Radar scan receipts filtered by visibility.',
        route: 'mcp/reports',
        input: MCP_RADAR_REPORTS_INPUT_SCHEMA as any,
        output: MCP_RADAR_REPORTS_OUTPUT_SCHEMA as any,
        destructive: false,
      },
      acta_radar_problems: {
        description: 'List tenant-scoped governance health problems (broken citations, RFC 9116 security.txt expiry, llms.txt voided exclusions, and Drift Sentinel alerts).',
        route: 'mcp/problems',
        input: MCP_RADAR_PROBLEMS_INPUT_SCHEMA as any,
        output: MCP_RADAR_PROBLEMS_OUTPUT_SCHEMA as any,
        destructive: false,
      },
    },
  },
};

export default plugin;
