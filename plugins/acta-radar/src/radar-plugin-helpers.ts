/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-radar/src/radar-plugin-helpers.ts
 * STAGE-SEN-596A (`GAP-596-05`): Extracted MCP schemas & UI/route helper utilities
 * for `@vantages/acta-radar` so `src/plugin.ts` stays <= 550 LOC.
 * Pure Web Standards, zero `node:*` or `@vos/core` imports, pure 7-bit ASCII.
 */

export type InvestigateVisibilityFilter = 'all' | 'private' | 'unlisted' | 'public';

export const MCP_RADAR_SCAN_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    url: { type: 'string', minLength: 4 },
    visibility: { type: 'string', enum: ['private', 'unlisted', 'public'], default: 'private' },
    mode: { type: 'string', enum: ['quick', 'verified_crawl'], default: 'quick' },
    scanId: { type: 'string' },
  },
} as const;

export const MCP_RADAR_SCAN_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    scanId: { type: 'string' },
    status: { type: 'string' },
    verdict: { type: 'string' },
    observationHash: { type: 'string' },
    notChecked: { type: 'array', items: { type: 'string' } },
    error: { type: 'string' },
  },
} as const;

export const MCP_RADAR_REPORTS_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    visibility: { type: 'string', enum: ['all', 'private', 'unlisted', 'public'], default: 'all' },
    limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
  },
} as const;

export const MCP_RADAR_REPORTS_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    count: { type: 'integer' },
    items: { type: 'array' },
  },
} as const;

export function safeStr(v: unknown, maxLen = 120): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

export function normalizeRouteArgs(arg1: any, arg2: any) {
  const baseActor = {
    ...(arg2?.user && typeof arg2.user === 'object' ? arg2.user : {}),
    ...(arg2?.actor && typeof arg2.actor === 'object' ? arg2.actor : {}),
    ...(arg1?.user && typeof arg1.user === 'object' ? arg1.user : {}),
  };
  if (arg2 && (arg1?.input !== undefined || arg1?.ui !== undefined || arg1?.user !== undefined || arg1?.request)) {
    return {
      req: arg1.request || null,
      routeCtx: arg1,
      ctx: arg2,
      input: arg1.input && typeof arg1.input === 'object' ? arg1.input : null,
      actor: baseActor,
    };
  }
  return {
    req: arg1 || null,
    routeCtx: null,
    ctx: arg2 || {},
    input: arg1?.input && typeof arg1.input === 'object' ? arg1.input : arg2?.input || null,
    actor: baseActor,
  };
}

export async function listStorageItems(ctx: any, collectionName: string, limit: number): Promise<any[]> {
  const nativeCol = ctx?.storage?.[collectionName];
  if (nativeCol && typeof nativeCol.query === 'function') {
    const res = await nativeCol.query({ limit });
    const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
    return items.map((it: any) => (it && typeof it === 'object' && it.data ? { ...it.data, _id: it.id ?? it.data._id } : it));
  }
  const compatCol = typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection(collectionName) : null;
  if (compatCol && typeof compatCol.list === 'function') {
    const listed = await compatCol.list({ limit });
    const items = Array.isArray(listed) ? listed : Array.isArray(listed?.items) ? listed.items : [];
    return items.map((it: any) => (it && typeof it === 'object' && it.data ? { ...it.data, _id: it.id ?? it.data._id } : it));
  }
  return [];
}

export function resolveRadarTab(rawPage: string, actionId: string): 'readiness' | 'investigate' | 'health' | 'compliance' | 'inventory' | 'redirects' {
  if (
    actionId === 'tab_health' ||
    actionId === 'run_drift_sentinel' ||
    actionId === 'probe_security_txt' ||
    actionId.startsWith('dismiss_problem_')
  ) {
    return 'health';
  }
  if (
    actionId === 'tab_investigate' ||
    actionId === 'run_quick_scan' ||
    actionId === 'run_verified_crawl' ||
    actionId === 'run_engine2_scan' ||
    actionId === 'verify_domain_ownership' ||
    actionId === 'add_watchlist' ||
    actionId === 'filter_all' ||
    actionId === 'filter_private' ||
    actionId === 'filter_unlisted' ||
    actionId === 'filter_public' ||
    actionId.startsWith('continue_crawl_') ||
    actionId.startsWith('remove_watchlist_') ||
    actionId.startsWith('inspect_scan_')
  ) {
    return 'investigate';
  }
  if (actionId === 'tab_compliance') return 'compliance';
  if (actionId === 'tab_inventory' || actionId === 'apply_inventory_filter') return 'inventory';
  if (actionId === 'tab_redirects' || actionId === 'audit_redirects') return 'redirects';
  if (actionId === 'tab_readiness') return 'readiness';
  const raw = String(rawPage || '').toLowerCase();
  if (raw.includes('tab=health') || raw.endsWith('/health')) return 'health';
  if (raw.includes('tab=investigate') || raw.endsWith('/investigate')) return 'investigate';
  if (raw.includes('tab=compliance') || raw.endsWith('/compliance')) return 'compliance';
  if (raw.includes('tab=inventory') || raw.endsWith('/inventory')) return 'inventory';
  if (raw.includes('tab=redirects') || raw.endsWith('/redirects')) return 'redirects';
  return 'readiness';
}

export function resolveInvestigateFilter(actionId: string): InvestigateVisibilityFilter {
  if (actionId === 'filter_private') return 'private';
  if (actionId === 'filter_unlisted') return 'unlisted';
  if (actionId === 'filter_public') return 'public';
  return 'all';
}

export function buildReportRow(report: any) {
  const scanId = safeStr(report?.scanId || report?.id || 'scan', 80);
  const host = safeStr(report?.targetHost || report?.normalizedUrl || scanId, 64);
  const vis = safeStr(report?.visibility || 'unlisted', 20);
  const verdict = safeStr(report?.verdict || 'Gaps Detected', 32);
  const deltaArr = Array.isArray(report?.deltaSummary) ? report.deltaSummary : [];
  const deltaText = deltaArr.length > 0 ? safeStr(String(deltaArr[0]), 48) : 'Baseline';
  return {
    targetHost: host,
    visibility: vis,
    verdict,
    delta: deltaText,
    open: {
      type: 'link',
      label: 'Open',
      target: { kind: 'external', url: 'https://vantages.app/scan/' + encodeURIComponent(scanId) },
    },
  };
}

export function buildWidgetPayload(reports: any[], alertsCount: number) {
  const ready = reports.filter((r) => r?.verdict === 'Governance-Ready').length;
  const gaps = reports.filter((r) => r?.verdict === 'Gaps Detected').length;
  const unsafe = reports.filter((r) => r?.verdict === 'Not Safe').length;
  const blocks: any[] = [
    {
      type: 'stats',
      items: [
        { label: 'Ready', value: ready },
        { label: 'Gaps', value: gaps },
        { label: 'Not Safe', value: unsafe },
        { label: 'Watchlist Alerts', value: alertsCount },
      ],
    },
  ];
  const topRows = reports.slice(0, 5).map(buildReportRow);
  if (topRows.length > 0) {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_widget_table',
      columns: [
        { key: 'targetHost', label: 'Target' },
        { key: 'visibility', label: 'Visibility', format: 'badge' },
        { key: 'verdict', label: 'Verdict', format: 'badge' },
        { key: 'open', label: '', format: 'element' },
      ],
      rows: topRows,
    });
  } else {
    blocks.push({ type: 'section', text: 'No tenant scan reports recorded yet.' });
  }
  blocks.push({
    type: 'actions',
    elements: [
      { type: 'link', label: 'Open Acta Radar', target: { kind: 'plugin-page', path: '/radar' }, appearance: 'primary' },
    ],
  });
  return { blocks };
}
