/**
 * Pure Web-API Agent Readiness Ratings & Delta Evaluator
 * Extracted from `./radar-report-store.ts` so both D1 routes and sandboxed
 * Ring 1 bundles share one canonical evaluator with zero D1/node:* imports.
 *
 * Pure 7-bit ASCII, < 400 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import type {
  LiveEndpointProbeResult,
  ReadinessCategorySummaryV1,
} from './endpoint-radar-scanner.js';
import { evaluateConsentAwareTelemetryPosture } from './radar-consent-telemetry.js';

export const RADAR_STORAGE_PLUGIN_ID = 'r_sp75zncsdaea6rh5' as const;
export const RADAR_STORAGE_COLLECTION = 'radar_findings' as const;
export const RADAR_RATE_LIMIT_COLLECTION = 'radar_rate_limits' as const;
export const RADAR_ALERTS_COLLECTION = 'radar_watchlist_alerts' as const;

export const RADAR_RATE_LIMIT_MAX_SCANS = 10 as const;
export const RADAR_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RADAR_ADMIN_MAX_ROWS = 12 as const;

export type RadarScanVisibility = 'unlisted' | 'private' | 'public';
export type RadarScanVerdict = 'Governance-Ready' | 'Gaps Detected' | 'Not Safe';
export type RadarPlanTier = 'starter' | 'room' | 'chamber' | 'enterprise';

export interface RadarPlanQuotaConfig {
  readonly tier: RadarPlanTier;
  readonly dailyScans: number;
  readonly watchlistUrls: number;
  readonly creditsPerScan: 0;
}

export const PLAN_SCAN_QUOTAS: Readonly<Record<RadarPlanTier, RadarPlanQuotaConfig>> = Object.freeze({
  starter: { tier: 'starter', dailyScans: 10, watchlistUrls: 3, creditsPerScan: 0 },
  room: { tier: 'room', dailyScans: 50, watchlistUrls: 10, creditsPerScan: 0 },
  chamber: { tier: 'chamber', dailyScans: 200, watchlistUrls: 50, creditsPerScan: 0 },
  enterprise: { tier: 'enterprise', dailyScans: 200, watchlistUrls: 50, creditsPerScan: 0 },
});

export interface AgentReadinessRatingItem {
  readonly key:
    | 'retrievability'
    | 'agentDiscovery'
    | 'transportTrust'
    | 'structuredData'
    | 'citationRate'
    | 'entityClarity'
    | 'informationGain';
  readonly label: string;
  readonly value: string | 'NOT_CHECKED';
  readonly evidence: readonly string[];
  readonly reason?: string;
}

export interface RadarTopFixItem {
  readonly recipeSlug: string;
  readonly summary: string;
}

export interface RadarReportSignalsSnapshot {
  readonly llmsTxtFound: boolean;
  readonly poppyFound: boolean;
  readonly agentJsonFound: boolean;
  readonly hsts: boolean;
  readonly csp: boolean;
  readonly contentSignal: boolean;
  readonly overallScore: number;
  readonly level: number;
}

export interface RadarReportRecord {
  readonly schemaVersion: 'vos_radar_report.v1';
  readonly scanId: string;
  readonly tenantId: string | null;
  readonly visibility: RadarScanVisibility;
  readonly normalizedUrl: string;
  readonly targetHost: string;
  readonly verdict: RadarScanVerdict;
  readonly ratings: readonly AgentReadinessRatingItem[];
  readonly topFixes: readonly RadarTopFixItem[];
  readonly signals: RadarReportSignalsSnapshot;
  readonly rfc8785Sha256: string;
  readonly previousScanId: string | null;
  readonly deltaSummary: readonly string[];
  readonly watchlist: boolean;
  readonly sealAlertRaised: boolean;
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly readinessCategories?: readonly ReadinessCategorySummaryV1[];
}

const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

export function mintOpaqueScanId(): string {
  const bytes = new Uint8Array(13);
  globalThis.crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < 20) {
      bits -= 5;
      out += BASE32_ALPHABET[(value >>> bits) & 31];
    }
  }
  return `scan_${out}`;
}

export function normalizeRadarVisibility(raw: unknown): RadarScanVisibility {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'public') return 'public';
  if (v === 'private') return 'private';
  return 'unlisted';
}

export function resolvePlanTierForRole(roleLevel: number, explicitTier?: unknown): RadarPlanTier {
  const cleanExplicit = String(explicitTier || '').trim().toLowerCase();
  if (
    cleanExplicit === 'starter' ||
    cleanExplicit === 'room' ||
    cleanExplicit === 'chamber' ||
    cleanExplicit === 'enterprise'
  ) {
    return cleanExplicit;
  }
  if (roleLevel >= 50) return 'enterprise';
  if (roleLevel >= 40) return 'chamber';
  if (roleLevel >= 30) return 'room';
  return 'starter';
}

export function evaluateAgentReadinessRatings(
  probe: LiveEndpointProbeResult,
  options?: { readonly htmlBody?: string | null },
): {
  readonly verdict: RadarScanVerdict;
  readonly ratings: readonly AgentReadinessRatingItem[];
  readonly topFixes: readonly RadarTopFixItem[];
  readonly signals: RadarReportSignalsSnapshot;
} {
  const headers = (probe?.headers ?? {}) as Partial<LiveEndpointProbeResult['headers']>;
  const discoveredCapabilities = Array.isArray(probe?.discoveredCapabilities)
    ? probe.discoveredCapabilities
    : [];
  const retrievabilityEv: string[] = [];
  if (probe?.llmsTxtFound) retrievabilityEv.push('/llms.txt present');
  if (headers.contentSignal) retrievabilityEv.push(`Content-Signal: ${headers.contentSignal}`);
  if (headers.llmsGenerator) retrievabilityEv.push(`X-Llms-Generator: ${headers.llmsGenerator}`);

  const discoveryEv: string[] = [];
  if (probe?.poppyFound) discoveryEv.push(`/.well-known/poppy.json (${probe.poppyVersion || 'present'})`);
  if (probe?.agentJsonFound) discoveryEv.push(`/.well-known/agent.json (${probe.agentRole || 'present'})`);
  for (const cap of discoveredCapabilities.slice(0, 4)) {
    discoveryEv.push(`capability:${cap}`);
  }

  const trustEv: string[] = [];
  if (headers.hsts) trustEv.push('Strict-Transport-Security');
  if (headers.csp) trustEv.push('Content-Security-Policy');
  if (headers.xContentTypeOptions) trustEv.push('X-Content-Type-Options');

  const html = typeof options?.htmlBody === 'string' ? options.htmlBody : '';
  const hasJsonLd = /<script[^>]+type=["']application\/ld\+json["']/i.test(html);
  const structuredRating: AgentReadinessRatingItem = html
    ? {
        key: 'structuredData',
        label: 'Structured Data (JSON-LD)',
        value: hasJsonLd ? 'Present' : 'Missing',
        evidence: hasJsonLd ? ['application/ld+json script detected in HTML response'] : ['No application/ld+json block in sampled HTML'],
      }
    : {
        key: 'structuredData',
        label: 'Structured Data (JSON-LD)',
        value: 'NOT_CHECKED',
        evidence: [],
        reason: 'HTML body not sampled within bounded well-known probe budget.',
      };

  const ratings: AgentReadinessRatingItem[] = [
    {
      key: 'retrievability',
      label: 'Agent Retrievability',
      value: retrievabilityEv.length >= 2 ? 'Strong' : retrievabilityEv.length === 1 ? 'Partial' : 'Missing',
      evidence: retrievabilityEv.length > 0 ? retrievabilityEv : ['Missing /llms.txt and Content-Signal headers'],
    },
    {
      key: 'agentDiscovery',
      label: 'Agent Discovery (.well-known)',
      value: discoveryEv.length >= 2 ? 'Strong' : discoveryEv.length === 1 ? 'Partial' : 'Missing',
      evidence: discoveryEv.length > 0 ? discoveryEv : ['Missing /.well-known/poppy.json and /.well-known/agent.json'],
    },
    {
      key: 'transportTrust',
      label: 'Transport Trust Headers',
      value: trustEv.length >= 2 ? 'Strong' : trustEv.length === 1 ? 'Partial' : 'Weak',
      evidence: trustEv.length > 0 ? trustEv : ['Missing HSTS, CSP, and X-Content-Type-Options headers'],
    },
    structuredRating,
    {
      key: 'citationRate',
      label: 'AI Citation Rate',
      value: 'NOT_CHECKED',
      evidence: [],
      reason: 'v1 measures local agent-readiness signals only; external LLM citation rate is NOT_CHECKED.',
    },
    {
      key: 'entityClarity',
      label: 'Entity Clarity',
      value: 'NOT_CHECKED',
      evidence: [],
      reason: 'Semantic entity disambiguation across third-party indexes is NOT_CHECKED in v1.',
    },
    {
      key: 'informationGain',
      label: 'Information Gain',
      value: 'NOT_CHECKED',
      evidence: [],
      reason: 'Cross-corpus originality scoring is NOT_CHECKED in v1.',
    },
  ];

  const topFixes: RadarTopFixItem[] = [];
  if (!probe?.llmsTxtFound) {
    topFixes.push({
      recipeSlug: 'agent-llms-txt-discovery',
      summary: 'Publish /llms.txt with canonical capabilities and machine-readable markdown links.',
    });
  }
  if (!probe?.poppyFound || !probe?.agentJsonFound) {
    topFixes.push({
      recipeSlug: 'poppy-well-known-agent-card',
      summary: 'Expose /.well-known/poppy.json and /.well-known/agent.json identity metadata.',
    });
  }
  if (!headers.hsts || !headers.csp) {
    topFixes.push({
      recipeSlug: 'edge-transport-security-headers',
      summary: 'Enable Strict-Transport-Security and Content-Security-Policy edge headers.',
    });
  }
  if (html) {
    const telemetryEval = evaluateConsentAwareTelemetryPosture(null, html);
    if (telemetryEval.posture === 'UNGATED_TELEMETRY_OBSERVED' && telemetryEval.recipeSlug) {
      topFixes.push({
        recipeSlug: telemetryEval.recipeSlug,
        summary: 'Gate browser RUM and analytics beacons behind Cloudflare Zaraz Consent or an EEA/UK/CH opt-in CMP.',
      });
    }
  }

  const httpStatus = typeof probe?.httpStatus === 'number' ? probe.httpStatus : 0;
  const statutoryGapCount = typeof probe?.statutoryGapCount === 'number' ? probe.statutoryGapCount : 0;
  let verdict: RadarScanVerdict = 'Governance-Ready';
  if (probe?.target?.ssrfBlocked || !probe?.reachable || httpStatus >= 500 || httpStatus === 0) {
    verdict = 'Not Safe';
  } else if (topFixes.length > 0 || statutoryGapCount > 0) {
    verdict = 'Gaps Detected';
  }

  const signals: RadarReportSignalsSnapshot = {
    llmsTxtFound: Boolean(probe?.llmsTxtFound),
    poppyFound: Boolean(probe?.poppyFound),
    agentJsonFound: Boolean(probe?.agentJsonFound),
    hsts: Boolean(headers.hsts),
    csp: Boolean(headers.csp),
    contentSignal: Boolean(headers.contentSignal),
    overallScore:
      typeof probe?.readinessReport?.overallScore === 'number' && Number.isFinite(probe.readinessReport.overallScore)
        ? probe.readinessReport.overallScore
        : 0,
    level:
      typeof probe?.readinessReport?.level === 'number' && Number.isFinite(probe.readinessReport.level)
        ? probe.readinessReport.level
        : 0,
  };

  return { verdict, ratings, topFixes: topFixes.slice(0, 3), signals };
}

export function computeScanDelta(
  current: Pick<RadarReportRecord, 'verdict' | 'signals'>,
  previous: Pick<RadarReportRecord, 'verdict' | 'signals'> | null | undefined,
): readonly string[] {
  if (!previous) return [];
  const deltas: string[] = [];
  if (current.verdict !== previous.verdict) {
    deltas.push(`verdict changed: ${previous.verdict} -> ${current.verdict}`);
  }
  const checks: ReadonlyArray<{ key: keyof RadarReportSignalsSnapshot; label: string }> = [
    { key: 'llmsTxtFound', label: 'llms.txt' },
    { key: 'poppyFound', label: 'poppy.json' },
    { key: 'agentJsonFound', label: 'agent.json' },
    { key: 'hsts', label: 'HSTS' },
    { key: 'csp', label: 'CSP' },
    { key: 'contentSignal', label: 'Content-Signal' },
  ];
  for (const c of checks) {
    const prevVal = Boolean(previous.signals[c.key]);
    const currVal = Boolean(current.signals[c.key]);
    if (prevVal && !currVal) {
      deltas.push(`${c.label} removed`);
    } else if (!prevVal && currVal) {
      deltas.push(`${c.label} added`);
    }
  }
  return deltas;
}

export function buildProbeFromRadarReportRecord(report: RadarReportRecord): LiveEndpointProbeResult {
  let origin = `https://${report.targetHost}`;
  try {
    origin = new URL(report.normalizedUrl).origin;
  } catch {
    // Keep synthesized origin
  }
  const notSafe = report.verdict === 'Not Safe';
  const gapCount = report.topFixes.length;
  const categories: readonly ReadinessCategorySummaryV1[] =
    Array.isArray(report.readinessCategories) && report.readinessCategories.length > 0
      ? report.readinessCategories
      : [];
  let observedPassed = 0;
  let observedTotal = 0;
  let notCheckedCount = 0;
  for (const cat of categories) {
    observedPassed += Number(cat.passedCount || 0);
    observedTotal += Number(cat.observedCount || 0);
    notCheckedCount += Number(cat.notCheckedCount || 0);
  }
  if (observedTotal === 0) {
    const checks = [
      report.signals.llmsTxtFound,
      report.signals.poppyFound,
      report.signals.agentJsonFound,
      report.signals.hsts,
      report.signals.csp,
      report.signals.contentSignal,
    ];
    observedTotal = checks.length;
    observedPassed = checks.filter(Boolean).length;
    notCheckedCount = report.ratings.filter((r) => r.value === 'NOT_CHECKED').length;
  }

  return {
    target: {
      normalizedUrl: report.normalizedUrl,
      targetHost: report.targetHost,
      origin,
      ssrfBlocked: false,
      validationError: null,
    },
    userAgentUsed: 'VOS-Acta-Radar/1.4 (Cached D1 Snapshot)',
    probedAtIso: report.createdAt,
    reachable: !notSafe,
    httpStatus: notSafe ? 0 : 200,
    latencyMs: 0,
    probeError: notSafe ? 'CACHED_NOT_SAFE_SNAPSHOT' : null,
    headers: {
      hsts: report.signals.hsts,
      csp: report.signals.csp,
      xContentTypeOptions: report.signals.hsts && report.signals.csp,
      contentSignal: report.signals.contentSignal ? 'present (cached)' : null,
      llmsGenerator: null,
    },
    poppyFound: report.signals.poppyFound,
    poppyVersion: report.signals.poppyFound ? '0.1' : null,
    agentJsonFound: report.signals.agentJsonFound,
    agentRole: report.signals.agentJsonFound ? 'agent' : null,
    llmsTxtFound: report.signals.llmsTxtFound,
    llmsTxtGeneratorHeader: null,
    discoveredCapabilities: [],
    detectedGaps: report.topFixes.map((f) => f.summary),
    statutoryGapCount: gapCount,
    negativeFactsDisclosed: true,
    declaredPermissions: {
      declared: report.signals.poppyFound || report.signals.agentJsonFound,
      capabilities: [],
      allowedHosts: [],
    },
    annexIiiEvaluated: true,
    screenshotRequested: false,
    readinessReport: {
      schemaVersion: 'vos_agent_governance_readiness.v1',
      overallScore: report.signals.overallScore,
      level: Math.max(0, Math.min(5, report.signals.level)) as 0 | 1 | 2 | 3 | 4 | 5,
      levelLabel: `Level ${Math.max(0, Math.min(5, report.signals.level))} (Cached Snapshot)`,
      observedChecksPassed: observedPassed,
      observedChecksTotal: observedTotal,
      notCheckedCount,
      observationReceiptHash: report.rfc8785Sha256,
      categories,
    },
  };
}
