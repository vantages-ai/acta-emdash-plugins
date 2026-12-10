/**
 * Sandbox-Native Quick 1-Page Engine 1 Adapter for Acta Radar v1.9.0
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 350 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import {
  runLiveEndpointRadarProbe,
  sanitizeAndValidateScanTarget,
  type LiveEndpointProbeResult,
} from './vendor/endpoint-radar-scanner.js';
import { computeRfc8785ObservationHash } from './vendor/readiness-report-builder.js';
import {
  evaluateAgentReadinessRatings,
  mintOpaqueScanId,
  normalizeRadarVisibility,
  resolvePlanTierForRole,
  type RadarPlanTier,
} from './vendor/agent-readiness-ratings.js';
import {
  checkQuotaAndHostRateLimit,
  checkRobotsAllowed,
  normalizeScanUrlNoPii,
  RECEIPT_RETENTION_DAYS,
  REPORT_RETENTION_DAYS,
  resolveActorIdentity,
  resolveActorRoleLevel,
  resolveActorTenantId,
} from './scan-retention.js';

export const ACTA_SCAN_USER_AGENT = 'ActaScan/1.9 (+https://vantages.app/scan)';
export const MAX_QUICK_SCAN_WALL_MS = 8000;
export const MAX_REDIRECT_HOPS = 5;
export const MAX_RECORDED_HOPS = 20;

export interface RedirectHopRecord {
  readonly hop: number;
  readonly status: number;
  readonly path: string;
  readonly fromHost: string;
  readonly toHost: string;
}

function isResponseTooLargeError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /exceeds the \d+ byte limit|8388608|too large|body exceeds/i.test(msg);
}

function isSsrfBlockedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /blocked fetch|ssrf|private|loopback|not allowed/i.test(msg);
}

export function createReceiptAwareFetch(
  rawFetch: typeof fetch,
  hopsOut: RedirectHopRecord[],
  notCheckedOut: Set<string>,
  onSsrfAbort?: (reason: string) => void,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let currentUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const baseHeaders = new Headers(init?.headers || undefined);
    baseHeaders.set('User-Agent', ACTA_SCAN_USER_AGENT);
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const check = sanitizeAndValidateScanTarget(currentUrl);
      if (check.ssrfBlocked || check.validationError) {
        const msg = `SSRF_GUARD_BLOCKED: ${check.validationError || check.targetHost}`;
        onSsrfAbort?.(msg);
        throw new Error(msg);
      }
      let res: Response;
      try {
        res = await rawFetch(currentUrl, {
          ...init,
          headers: baseHeaders,
          redirect: 'manual',
        });
      } catch (err) {
        if (isResponseTooLargeError(err)) {
          notCheckedOut.add('response_too_large');
          return new Response('', { status: 413, statusText: 'Response exceeds 8 MiB sandbox cap' });
        }
        if (isSsrfBlockedError(err)) {
          const msg = err instanceof Error ? err.message : String(err);
          onSsrfAbort?.(msg);
        }
        throw err;
      }
      const location = res.headers.get('location') || res.headers.get('Location');
      if (location && res.status >= 300 && res.status < 400) {
        const nextUrl = new URL(location, currentUrl).toString();
        const curParsed = new URL(currentUrl);
        const fromHost = curParsed.hostname.toLowerCase();
        const toHost = new URL(nextUrl).hostname.toLowerCase();
        if (hopsOut.length < MAX_RECORDED_HOPS) {
          hopsOut.push({ hop: hop + 1, status: res.status, path: curParsed.pathname || '/', fromHost, toHost });
        }
        const nextCheck = sanitizeAndValidateScanTarget(nextUrl);
        if (nextCheck.ssrfBlocked || nextCheck.validationError) {
          const msg = `SSRF_REDIRECT_BLOCKED: ${nextCheck.validationError || toHost}`;
          onSsrfAbort?.(msg);
          throw new Error(msg);
        }
        currentUrl = nextUrl;
        continue;
      }
      return res;
    }
    notCheckedOut.add('max_redirects_exceeded');
    return new Response('', { status: 310, statusText: 'Too many redirects' });
  }) as typeof fetch;
}

function buildMarkdownSummaryReport(record: any): string {
  const lines = [
    `# Acta Scan Receipt (${record.scanId})`,
    `- **Target:** ${record.normalizedUrl}`,
    `- **Host:** ${record.targetHost}`,
    `- **Visibility:** ${record.visibility}`,
    `- **Verdict:** ${record.verdict} (Score: ${record.signals?.overallScore ?? 0}/100, Level ${record.signals?.level ?? 0})`,
    `- **RFC 8785 Observation Hash:** \`${record.observationHash}\``,
    `- **Hops:** ${Array.isArray(record.hops) ? record.hops.length : 0}`,
    `- **NOT_CHECKED:** ${(record.notChecked || []).join(', ') || 'none'}`,
    '',
    '## Top Fixes',
    ...(Array.isArray(record.topFixes) && record.topFixes.length > 0
      ? record.topFixes.map((f: any) => `- **${f.recipeSlug}:** ${f.summary}`)
      : ['- No immediate statutory or agent-readiness gaps flagged in 1-page probe.']),
  ];
  return lines.join('\n');
}

async function persistScanRecord(ctx: any, scanId: string, record: any): Promise<void> {
  const col = ctx?.storage?.radar_findings;
  if (col && typeof col.set === 'function') {
    await col.set(scanId, record);
    return;
  }
  const compat = typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection('radar_findings') : null;
  if (compat && typeof compat.set === 'function') {
    await compat.set(scanId, record);
  }
}

export async function runSandboxQuickScan(params: {
  ctx: any;
  actor: any;
  rawUrl: unknown;
  visibility?: unknown;
  nowMs?: number;
}): Promise<{ ok: boolean; record?: any; error?: string }> {
  const { ctx, actor, rawUrl, visibility } = params;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const norm = normalizeScanUrlNoPii(rawUrl);
  if (!norm.ok) {
    return { ok: false, error: norm.error || 'INVALID_URL' };
  }
  const targetCheck = sanitizeAndValidateScanTarget(norm.normalizedUrl);
  if (targetCheck.ssrfBlocked || targetCheck.validationError) {
    return { ok: false, error: `SSRF_BLOCKED: ${targetCheck.validationError || targetCheck.targetHost}` };
  }
  const rawFetch = ctx?.http?.fetch;
  if (typeof rawFetch !== 'function') {
    return { ok: false, error: 'HTTP_CAPABILITY_UNAVAILABLE: network:request:unrestricted required.' };
  }

  const tenantId = resolveActorTenantId(actor);
  const actorId = resolveActorIdentity(actor) || 'steward';
  const roleLevel = resolveActorRoleLevel(actor);
  const planTier: RadarPlanTier = resolvePlanTierForRole(roleLevel);
  const quotaRes = await checkQuotaAndHostRateLimit(ctx, tenantId, planTier, norm.targetHost, nowMs);
  if (!quotaRes.allowed) {
    return { ok: false, error: quotaRes.reason || 'QUOTA_EXCEEDED' };
  }

  const hops: RedirectHopRecord[] = [];
  const notChecked = new Set<string>(['multi_page_crawl_requires_verified_ownership']);
  let ssrfAbortReason: string | null = null;
  const wrappedFetch = createReceiptAwareFetch(
    rawFetch.bind(ctx.http),
    hops,
    notChecked,
    (reason) => {
      if (!ssrfAbortReason) ssrfAbortReason = reason;
    },
  );

  const robots = await checkRobotsAllowed(wrappedFetch, norm.origin, ACTA_SCAN_USER_AGENT);
  if (ssrfAbortReason) {
    return { ok: false, error: ssrfAbortReason };
  }
  if (robots.notCheckedReason) notChecked.add(robots.notCheckedReason);
  if (!robots.allowed) {
    return { ok: false, error: `ROBOTS_DISALLOWED: ${norm.origin}/robots.txt disallows crawling.` };
  }

  const startMs = Date.now();
  let probe: LiveEndpointProbeResult | null = null;
  let wallTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    probe = await Promise.race([
      runLiveEndpointRadarProbe({
        rawUrl: norm.normalizedUrl,
        userAgent: ACTA_SCAN_USER_AGENT,
        timeoutMs: 3500,
        fetchImpl: wrappedFetch,
      }),
      new Promise<never>((_, rej) => {
        wallTimer = setTimeout(() => rej(new Error('SCAN_WALL_TIMEOUT_8S')), MAX_QUICK_SCAN_WALL_MS);
      }),
    ]);
  } catch (err) {
    if (ssrfAbortReason || isSsrfBlockedError(err)) {
      return { ok: false, error: ssrfAbortReason || (err instanceof Error ? err.message : String(err)) };
    }
    if (isResponseTooLargeError(err)) {
      notChecked.add('response_too_large');
    } else if (String(err).includes('SCAN_WALL_TIMEOUT_8S')) {
      notChecked.add('scan_timeout_8s');
    } else {
      notChecked.add('probe_partial_error');
    }
  } finally {
    if (wallTimer !== undefined) clearTimeout(wallTimer);
  }
  if (ssrfAbortReason) {
    return { ok: false, error: ssrfAbortReason };
  }

  const durationMs = Math.max(1, Date.now() - startMs);
  const safeProbe: LiveEndpointProbeResult = probe || {
    target: targetCheck,
    userAgentUsed: ACTA_SCAN_USER_AGENT,
    probedAtIso: nowIso,
    reachable: false,
    httpStatus: 0,
    latencyMs: durationMs,
    probeError: Array.from(notChecked).join(','),
    headers: { hsts: false, csp: false, xContentTypeOptions: false, contentSignal: null, llmsGenerator: null },
    poppyFound: false,
    poppyVersion: null,
    agentJsonFound: false,
    agentRole: null,
    llmsTxtFound: false,
    llmsTxtGeneratorHeader: null,
    discoveredCapabilities: [],
    detectedGaps: [],
    statutoryGapCount: 0,
    negativeFactsDisclosed: true,
    declaredPermissions: { declared: false, capabilities: [], allowedHosts: [] },
    annexIiiEvaluated: false,
    screenshotRequested: false,
    readinessReport: {
      schemaVersion: 'vos_agent_governance_readiness.v1',
      overallScore: 0,
      level: 0,
      levelLabel: 'Level 0 (Incomplete)',
      observedChecksPassed: 0,
      observedChecksTotal: 0,
      notCheckedCount: notChecked.size,
      observationReceiptHash: '0'.repeat(64),
      categories: [],
    },
  };

  const sampledHtmlBody =
    probe?.readinessReport?.categories
      ?.find((c) => c.id === 'discoverability')
      ?.checks?.find((ch) => ch.id === 'link_headers')
      ?.evidence?.snippet || '';
  const evaluated = evaluateAgentReadinessRatings(safeProbe, {
    htmlBody: sampledHtmlBody || undefined,
  });
  for (const r of evaluated.ratings) {
    if (r.value === 'NOT_CHECKED') notChecked.add(r.key);
  }
  const notCheckedList = Array.from(notChecked).sort();
  const scanVis = normalizeRadarVisibility(visibility ?? 'private');
  const scanId = mintOpaqueScanId();
  const receiptBody = {
    schemaVersion: 'vos_radar_report.v1' as const,
    scanId,
    scanMode: 'quick_1_page',
    tenantId,
    actorId,
    visibility: scanVis,
    normalizedUrl: norm.normalizedUrl,
    targetHost: norm.targetHost,
    verdict: evaluated.verdict,
    signals: evaluated.signals,
    ratings: evaluated.ratings,
    topFixes: evaluated.topFixes,
    hops,
    notChecked: notCheckedList,
    durationMs,
    createdAt: nowIso,
  };
  const observationHash = await computeRfc8785ObservationHash(receiptBody);
  const fullRecord = {
    ...receiptBody,
    observationHash,
    rfc8785Sha256: observationHash,
    deltaSummary: ['Quick 1-page baseline'],
    reportExpiresAt: new Date(nowMs + REPORT_RETENTION_DAYS * 86_400_000).toISOString(),
    receiptExpiresAt: new Date(nowMs + RECEIPT_RETENTION_DAYS * 86_400_000).toISOString(),
    reportPurged: false,
    markdownReport: buildMarkdownSummaryReport({ ...receiptBody, observationHash }),
  };

  await persistScanRecord(ctx, scanId, fullRecord);
  return { ok: true, record: fullRecord };
}
