/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-radar/src/radar-health-and-drift.ts
 * STAGE-SEN-597 (Release 1C, v1.9.2): Tab Health (broken citations + dismiss,
 * RFC 9116 security.txt validator with daysLeft, llms.txt preview excluding VOIDED_ON_DRIFT),
 * W3 Drift Sentinel (daily 0 5 * * *, <= 10 verified domains/tenant, PROPOSED -> STALE_UNREVIEWED > 7d,
 * never auto-voids), W4 Dual Score (AI Visibility vs Governance Readiness), and MCP `acta_radar_problems`.
 *
 * Pure Web Standards & Web Crypto, zero `node:*` or `@vos/core` imports, pure 7-bit ASCII.
 */

import {
  discoverCollectionsDynamic,
  sampleEntriesAcrossCollections,
  RADAR_MAX_ROWS,
} from './radar-helpers.js';
import { listStorageItems, normalizeRouteArgs, safeStr } from './radar-plugin-helpers.js';
import { resolveActorTenantId } from './scan-retention.js';
import { runDriftSentinelSweep } from './radar-drift-sentinel.js';

export {
  DRIFT_SENTINEL_CRON_NAME,
  DRIFT_SENTINEL_SCHEDULE,
  DRIFT_MAX_WATCHLIST_PER_TENANT,
  DRIFT_STALE_WINDOW_MS,
  runDriftSentinelSweep,
} from './radar-drift-sentinel.js';

export const MCP_RADAR_PROBLEMS_INPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    host: { type: 'string' },
    includeDismissed: { type: 'boolean', default: false },
    limit: { type: 'integer', minimum: 1, maximum: 50, default: 25 },
  },
} as const;

export const MCP_RADAR_PROBLEMS_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    count: { type: 'integer' },
    securityTxt: { type: 'object' },
    llmsExcludedVoidedCount: { type: 'integer' },
    problems: { type: 'array' },
  },
} as const;

export interface SecurityTxtValidation {
  host: string;
  status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'INVALID_FORMAT' | 'MISSING' | 'NOT_CHECKED';
  daysLeft: number | null;
  expires: string | null;
  contact: string | null;
  note: string;
}

export interface DualScoreResult {
  aiVisibilityScore: number;
  governanceReadinessScore: number;
  aiVisibilityBand: string;
  governanceReadinessBand: string;
}

export interface HealthProblemItem {
  id: string;
  kind: 'broken_citation' | 'security_txt' | 'drift_alert' | 'stale_unreviewed';
  severity: 'high' | 'medium' | 'low';
  target: string;
  detail: string;
  dismissible: boolean;
}

export function validateSecurityTxtRfc9116(
  host: string,
  bodyText: string | null,
  nowIso: string = new Date().toISOString(),
): SecurityTxtValidation {
  const cleanHost = safeStr(host, 120).trim().toLowerCase() || 'vantages.app';
  if (!bodyText || !bodyText.trim()) {
    return {
      host: cleanHost,
      status: 'MISSING',
      daysLeft: null,
      expires: null,
      contact: null,
      note: 'No RFC 9116 /.well-known/security.txt found.',
    };
  }
  const lines = bodyText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  let contact: string | null = null;
  let expires: string | null = null;
  for (const line of lines) {
    if (!contact && /^contact:\s*(.+)$/i.test(line)) {
      contact = line.replace(/^contact:\s*/i, '').trim();
    }
    if (!expires && /^expires:\s*(.+)$/i.test(line)) {
      expires = line.replace(/^expires:\s*/i, '').trim();
    }
  }
  if (!contact || !expires) {
    return {
      host: cleanHost,
      status: 'INVALID_FORMAT',
      daysLeft: null,
      expires,
      contact,
      note: 'RFC 9116 requires both Contact and Expires fields.',
    };
  }
  const expMs = Date.parse(expires);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(expMs) || !Number.isFinite(nowMs)) {
    return {
      host: cleanHost,
      status: 'INVALID_FORMAT',
      daysLeft: null,
      expires,
      contact,
      note: 'Expires timestamp is not valid RFC 3339 / ISO-8601.',
    };
  }
  const daysLeft = Math.floor((expMs - nowMs) / 86400000);
  if (daysLeft < 0) {
    return { host: cleanHost, status: 'EXPIRED', daysLeft, expires, contact, note: `Expired ${Math.abs(daysLeft)} day(s) ago.` };
  }
  if (daysLeft <= 30) {
    return { host: cleanHost, status: 'EXPIRING_SOON', daysLeft, expires, contact, note: `Expires in ${daysLeft} day(s).` };
  }
  return { host: cleanHost, status: 'VALID', daysLeft, expires, contact, note: `Valid for ${daysLeft} day(s).` };
}

export async function probeSecurityTxt(
  ctx: any,
  rawHost: string,
  nowIso: string = new Date().toISOString(),
): Promise<SecurityTxtValidation> {
  const host = safeStr(rawHost, 120).replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim().toLowerCase() || 'vantages.app';
  if (!/^[a-z0-9](?:[a-z0-9.-]{0,118}[a-z0-9])?$/.test(host) || !host.includes('.') || /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(host)) {
    return { host, status: 'NOT_CHECKED', daysLeft: null, expires: null, contact: null, note: 'Invalid or non-public hostname rejected before probe.' };
  }
  const fetchImpl = typeof ctx?.http?.fetch === 'function' ? ctx.http.fetch.bind(ctx.http) : null;
  if (!fetchImpl) {
    return { host, status: 'NOT_CHECKED', daysLeft: null, expires: null, contact: null, note: 'Sandbox HTTP client unavailable.' };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      fetchImpl(`https://${host}/.well-known/security.txt`, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'user-agent': 'ActaScan/1.9 (+https://vantages.app/scan)' },
      }),
      new Promise<never>((_res, rej) => {
        timer = setTimeout(() => rej(new Error('TIMEOUT')), 6000);
      }),
    ]);
    const status = Number(res?.status || 0);
    if (status === 404 || status === 410) {
      return validateSecurityTxtRfc9116(host, null, nowIso);
    }
    if (status !== 200) {
      return { host, status: 'NOT_CHECKED', daysLeft: null, expires: null, contact: null, note: `HTTP ${status} while probing security.txt.` };
    }
    const text = typeof res.text === 'function' ? await res.text() : '';
    return validateSecurityTxtRfc9116(host, text.slice(0, 8192), nowIso);
  } catch {
    return { host, status: 'NOT_CHECKED', daysLeft: null, expires: null, contact: null, note: 'Probe timed out or blocked by policy.' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function buildLlmsTxtPreviewExcludingVoided(entries: any[]): {
  preview: string;
  includedCount: number;
  excludedVoidedCount: number;
  excludedVoidedIds: string[];
} {
  const lines: string[] = [
    '# Vantages Sovereign OS -- Governed llms.txt Preview',
    '> Excludes VOIDED_ON_DRIFT entries automatically.',
    '',
  ];
  let includedCount = 0;
  const excludedVoidedIds: string[] = [];
  for (const rawItem of entries) {
    const e = rawItem?.entry && typeof rawItem.entry === 'object' ? { ...rawItem.entry, _collection: rawItem.collection } : rawItem;
    if (!e || typeof e !== 'object') continue;
    const d = e.data && typeof e.data === 'object' ? e.data : {};
    const notary = String(e.vos_notary_status || d.vos_notary_status || e.notaryStatus || d.notaryStatus || '').toUpperCase();
    const id = safeStr(e.id || e.slug || 'entry', 64);
    if (notary === 'VOIDED_ON_DRIFT') {
      excludedVoidedIds.push(id);
      continue;
    }
    if (String(e.status || 'published').toLowerCase() === 'draft') continue;
    const col = safeStr(e._collection || e.collection || 'posts', 32);
    const slug = safeStr(e.slug || d.slug || id, 80);
    const title = safeStr(e.title || d.title || slug, 90).replace(/[\r\n]+/g, ' ');
    if (includedCount < 25) {
      lines.push(`- [${title}](https://vantages.app/${encodeURIComponent(col)}/${encodeURIComponent(slug)})`);
    }
    includedCount += 1;
  }
  if (includedCount === 0) {
    lines.push('- No published non-voided entries sampled.');
  }
  return {
    preview: lines.join('\n'),
    includedCount,
    excludedVoidedCount: excludedVoidedIds.length,
    excludedVoidedIds,
  };
}

const BROKEN_OR_RETIRED_URL_RE =
  /(https?:\/\/(?:localhost|127\.0\.0\.1|example\.com|studio\.vantages\.app|console\.vantages\.app|os\.vantages\.app|university\.governances\.app)[^\s"'<>)]*|\bTODO_URL\b|\]\(\s*\))/gi;

export function detectBrokenCitationsAndLinks(
  entries: any[],
  dismissedIds: Set<string>,
): HealthProblemItem[] {
  const problems: HealthProblemItem[] = [];
  for (const rawItem of entries) {
    const e = rawItem?.entry && typeof rawItem.entry === 'object' ? { ...rawItem.entry, _collection: rawItem.collection } : rawItem;
    if (!e || typeof e !== 'object') continue;
    const d = e.data && typeof e.data === 'object' ? e.data : {};
    const col = safeStr(e._collection || e.collection || 'posts', 32);
    const id = safeStr(e.id || e.slug || 'entry', 64);
    const bodyStr = typeof e.body === 'string' ? e.body : typeof d.body === 'string' ? d.body : '';
    const contentStr = typeof e.content === 'string' ? e.content : typeof d.content === 'string' ? d.content : '';
    const blob = JSON.stringify({
      url: e.url || d.url || e.canonicalUrl || d.canonicalUrl || '',
      body: bodyStr.slice(0, 2000),
      content: contentStr.slice(0, 2000),
      citations: Array.isArray(e.citations) ? e.citations.slice(0, 10) : Array.isArray(d.citations) ? d.citations.slice(0, 10) : [],
    });
    const matches = blob.match(BROKEN_OR_RETIRED_URL_RE);
    if (!matches || matches.length === 0) continue;
    const probId = `cit_${col}_${id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    if (dismissedIds.has(probId)) continue;
    problems.push({
      id: probId,
      kind: 'broken_citation',
      severity: 'medium',
      target: `${col}/${id}`,
      detail: `Broken or retired URL/citation detected: ${safeStr(matches[0], 72)}`,
      dismissible: true,
    });
  }
  return problems;
}

export async function loadDismissedProblems(ctx: any, tenantId: string): Promise<Set<string>> {
  if (!ctx?.kv || typeof ctx.kv.get !== 'function') return new Set();
  const raw = await ctx.kv.get(`health_dismissed:${tenantId}`).catch(() => null);
  return new Set(Array.isArray(raw) ? raw.map((x: any) => String(x)) : []);
}

export async function dismissHealthProblem(ctx: any, tenantId: string, problemId: string): Promise<Set<string>> {
  const current = await loadDismissedProblems(ctx, tenantId);
  const cleanId = safeStr(problemId, 64).trim();
  if (cleanId) current.add(cleanId);
  if (ctx?.kv && typeof ctx.kv.put === 'function') {
    await ctx.kv.put(`health_dismissed:${tenantId}`, Array.from(current).slice(-200)).catch(() => {});
  }
  return current;
}

export function computeDualScores(scan: any): DualScoreResult {
  if (!scan || typeof scan !== 'object') {
    return {
      aiVisibilityScore: 0,
      governanceReadinessScore: 0,
      aiVisibilityBand: 'Not Checked',
      governanceReadinessBand: 'Not Checked',
    };
  }
  const ratings = Array.isArray(scan.ratings) ? scan.ratings : [];
  let visPoints = 0;
  let visTotal = 0;
  for (const r of ratings) {
    const val = String(r?.value || r?.rating || r?.status || '').toLowerCase();
    visTotal += 1;
    if (val === 'strong' || val === 'pass' || val === 'good' || val === 'ready') visPoints += 100;
    else if (val === 'present') visPoints += 85;
    else if (val === 'partial' || val === 'warn') visPoints += 55;
    else if (val === 'weak') visPoints += 30;
    else if (val === 'missing' || val === 'fail') visPoints += 10;
    else visPoints += 40;
  }
  const aiVisibilityScore = visTotal > 0 ? Math.round(visPoints / visTotal) : scan.verdict === 'Governance-Ready' ? 85 : 50;

  let govScore = scan.verdict === 'Governance-Ready' ? 92 : scan.verdict === 'Gaps Detected' ? 62 : 28;
  const notCheckedCount = Array.isArray(scan.notChecked) ? scan.notChecked.length : 0;
  govScore = Math.max(5, Math.min(100, govScore - Math.min(30, notCheckedCount * 6)));

  const band = (n: number) => (n >= 80 ? 'Strong' : n >= 55 ? 'Partial' : 'Action Needed');
  return {
    aiVisibilityScore,
    governanceReadinessScore: govScore,
    aiVisibilityBand: band(aiVisibilityScore),
    governanceReadinessBand: band(govScore),
  };
}

export function buildHealthTabBlocks(opts: {
  securityTxt: SecurityTxtValidation;
  llmsPreview: ReturnType<typeof buildLlmsTxtPreviewExcludingVoided>;
  problems: HealthProblemItem[];
  driftAlerts: any[];
  dualScore: DualScoreResult;
  driftNotice?: string | null;
}): any[] {
  const blocks: any[] = [
    {
      type: 'stats',
      items: [
        { label: 'AI Visibility', value: `${opts.dualScore.aiVisibilityScore}/100` },
        { label: 'Governance Readiness', value: `${opts.dualScore.governanceReadinessScore}/100` },
        { label: 'security.txt', value: opts.securityTxt.daysLeft !== null ? `${opts.securityTxt.daysLeft}d left` : opts.securityTxt.status },
        { label: 'Drift Alerts', value: opts.driftAlerts.length },
      ],
    },
    {
      type: 'banner',
      variant: opts.securityTxt.status === 'VALID' ? 'default' : 'alert',
      title: `RFC 9116 security.txt (${opts.securityTxt.host}): ${opts.securityTxt.status}`,
      description: `${opts.securityTxt.note} llms.txt preview includes ${opts.llmsPreview.includedCount} entries and excludes ${opts.llmsPreview.excludedVoidedCount} VOIDED_ON_DRIFT entries.`,
    },
    {
      type: 'actions',
      elements: [
        { type: 'button', action_id: 'run_drift_sentinel', label: 'Run Drift Sentinel Now', style: 'primary' },
        { type: 'button', action_id: 'probe_security_txt', label: 'Re-check security.txt' },
      ],
    },
  ];
  if (opts.driftNotice) {
    blocks.push({ type: 'banner', variant: 'default', title: 'Drift Sentinel Sweep', description: opts.driftNotice });
  }
  if (opts.driftAlerts.length > 0) {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_drift_alerts_table',
      columns: [
        { key: 'domain', label: 'Domain' },
        { key: 'status', label: 'Status', format: 'badge' },
        { key: 'hash', label: 'Current Hash' },
        { key: 'action', label: 'Art. 14 Review', format: 'element' },
      ],
      rows: opts.driftAlerts.slice(0, 15).map((a) => ({
        domain: safeStr(a.domain || 'unknown', 64),
        status: safeStr(a.status || 'PROPOSED', 24),
        hash: safeStr(a.currentHash || '', 16),
        action: {
          type: 'link',
          label: 'Propose void',
          target: {
            kind: 'external',
            url: `https://vantages.app/_emdash/admin/plugins/r_wrlaqngqttpwu6wv/seals?subject=${encodeURIComponent(safeStr(a.subjectHash || a.domain, 80))}&reason=drift&host=${encodeURIComponent(safeStr(a.domain, 80))}`,
          },
          appearance: 'primary',
        },
      })),
    });
  }
  if (opts.problems.length > 0) {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_health_problems_table',
      columns: [
        { key: 'target', label: 'Target' },
        { key: 'severity', label: 'Severity', format: 'badge' },
        { key: 'detail', label: 'Detail' },
        { key: 'dismiss', label: '', format: 'element' },
      ],
      rows: opts.problems.slice(0, 15).map((p) => ({
        target: p.target,
        severity: p.severity,
        detail: p.detail,
        dismiss: { type: 'button', action_id: `dismiss_problem_${p.id}`, label: 'Dismiss' },
      })),
    });
  } else {
    blocks.push({ type: 'section', text: 'No active broken citations or retired domain links detected.' });
  }
  blocks.push({
    type: 'accordion',
    label: `llms.txt Preview (${opts.llmsPreview.includedCount} included, ${opts.llmsPreview.excludedVoidedCount} VOIDED_ON_DRIFT excluded)`,
    blocks: [{ type: 'code', code: opts.llmsPreview.preview }],
  });
  return blocks;
}

export async function handleMcpProblemsRoute(arg1: any, arg2: any) {
  const { ctx, input, actor } = normalizeRouteArgs(arg1, arg2);
  const tenantId = resolveActorTenantId(actor);
  const isAdm = Boolean(actor?.isPlatformAdmin) || Number(actor?.roleLevel ?? 0) >= 50 || String(actor?.role || '').toLowerCase() === 'admin';
  const host = safeStr(input?.host || 'vantages.app', 120);
  const limit = Math.min(50, Math.max(1, Number(input?.limit ?? 25) || 25));
  const includeDismissed = Boolean(input?.includeDismissed);

  const cols = await discoverCollectionsDynamic(ctx);
  const samples = await sampleEntriesAcrossCollections(ctx, cols, RADAR_MAX_ROWS);
  const dismissed = includeDismissed ? new Set<string>() : await loadDismissedProblems(ctx, tenantId);
  const citProblems = detectBrokenCitationsAndLinks(samples, dismissed);
  const secTxt = await probeSecurityTxt(ctx, host);
  const llms = buildLlmsTxtPreviewExcludingVoided(samples);
  const rawAlerts = await listStorageItems(ctx, 'radar_watchlist_alerts', 50);
  const tenantAlerts = rawAlerts.filter((a) => a && (isAdm || a.tenantId === tenantId));

  const problems: HealthProblemItem[] = [...citProblems];
  if (secTxt.status !== 'VALID' && secTxt.status !== 'NOT_CHECKED') {
    problems.push({
      id: `sec_txt_${secTxt.host}`,
      kind: 'security_txt',
      severity: secTxt.status === 'EXPIRED' || secTxt.status === 'MISSING' ? 'high' : 'medium',
      target: `https://${secTxt.host}/.well-known/security.txt`,
      detail: `${secTxt.status}: ${secTxt.note}`,
      dismissible: false,
    });
  }
  for (const a of tenantAlerts) {
    problems.push({
      id: safeStr(a.id || `drift_${a.domain}`, 64),
      kind: a.status === 'STALE_UNREVIEWED' ? 'stale_unreviewed' : 'drift_alert',
      severity: a.status === 'STALE_UNREVIEWED' ? 'high' : 'medium',
      target: safeStr(a.domain, 80),
      detail: `Drift alert (${safeStr(a.status, 24)}): human Art. 14 confirmation required in Acta Seals.`,
      dismissible: false,
    });
  }
  const sliced = problems.slice(0, limit);
  return {
    ok: true,
    count: sliced.length,
    securityTxt: secTxt,
    llmsExcludedVoidedCount: llms.excludedVoidedCount,
    problems: sliced,
  };
}

export async function handleHealthTabFlow(params: {
  ctx: any;
  tenantId: string;
  isPlatformAdmin: boolean;
  actionId: string;
  storedReports: any[];
  host?: string;
}): Promise<any[]> {
  const { ctx, tenantId, isPlatformAdmin, actionId, storedReports } = params;
  let driftNotice: string | null = null;
  if (actionId === 'run_drift_sentinel') {
    const res = await runDriftSentinelSweep(ctx, { tenantId: isPlatformAdmin ? undefined : tenantId });
    driftNotice = `Checked ${res.checkedDomains} verified domain(s); ${res.driftProposed} drift proposed; ${res.staleMarked} marked STALE_UNREVIEWED; ${res.skippedUnverified} skipped (unverified). Auto-voided: 0.`;
  }
  const dismissed = actionId.startsWith('dismiss_problem_')
    ? await dismissHealthProblem(ctx, tenantId, actionId.slice('dismiss_problem_'.length))
    : await loadDismissedProblems(ctx, tenantId);
  const cols = await discoverCollectionsDynamic(ctx);
  const samples = await sampleEntriesAcrossCollections(ctx, cols, RADAR_MAX_ROWS);
  const problems = detectBrokenCitationsAndLinks(samples, dismissed);
  const llmsPreview = buildLlmsTxtPreviewExcludingVoided(samples);
  const targetHost = safeStr(params.host || storedReports[0]?.targetHost || 'vantages.app', 120);
  const securityTxt = await probeSecurityTxt(ctx, targetHost);
  const rawAlerts = await listStorageItems(ctx, 'radar_watchlist_alerts', 50);
  const driftAlerts = rawAlerts.filter((a) => a && (isPlatformAdmin || a.tenantId === tenantId));
  const dualScore = computeDualScores(storedReports[0] || null);
  return buildHealthTabBlocks({ securityTxt, llmsPreview, problems, driftAlerts, dualScore, driftNotice });
}
