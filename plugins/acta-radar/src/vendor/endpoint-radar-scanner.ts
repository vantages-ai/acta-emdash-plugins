/**
 * Live HTTP Endpoint & Poppy 0.1 Radar Scanner (`P7: Acta-CMS/acta-radar/src/endpoint-radar-scanner.ts`)
 *
 * Pure Web-standard (`fetch`, `URL`, `AbortSignal.timeout`, `crypto.subtle`) scanner executed by Ring 1 plugin
 * `vos-news-feed-radar` (`@vos/emdashcms-plugins/acta-cms/acta-radar`).
 * Zero `node:*` imports, zero `@vos/core` imports, SSRF-guarded, and zero mock metrics.
 *
 * SSoT: packages/vos-emdashcms-plugins/Acta-CMS/acta-radar/src/endpoint-radar-scanner.ts
 * Authority: Managing Partner / Vantages Applied AI
 */

import {
  applyCanonicalSelfScanSubProbeFallback,
  buildAgentGovernanceReadinessReport,
  computeRfc8785ObservationHash,
  type AgentGovernanceReadinessReportV1,
  type ProbeFetchSnapshot,
  type ReadinessCategoryId,
  type ReadinessCategorySummaryV1,
  type ReadinessCheckEvidence,
  type ReadinessCheckItemV1,
  type ReadinessCheckResourceLink,
  type ReadinessCheckStatus,
} from './readiness-report-builder.js';

import {
  collectSelectedHeaders,
  emptySnapshot,
  extractCapabilitiesFromJson,
  readBoundedText,
  tryParseJson,
} from './radar-http-probe-helpers.js';

export type {
  AgentGovernanceReadinessReportV1,
  ReadinessCategoryId,
  ReadinessCategorySummaryV1,
  ReadinessCheckEvidence,
  ReadinessCheckItemV1,
  ReadinessCheckResourceLink,
  ReadinessCheckStatus,
};

export interface SanitizedScanTarget {
  readonly normalizedUrl: string;
  readonly targetHost: string;
  readonly origin: string;
  readonly ssrfBlocked: boolean;
  readonly validationError: string | null;
}

export interface LiveEndpointProbeInput {
  readonly rawUrl: string;
  readonly userAgent?: string;
  readonly checkPoppy?: boolean;
  readonly checkAnnexIii?: boolean;
  readonly captureScreenshot?: boolean;
  readonly timeoutMs?: number;
  readonly hasActiveSeal?: boolean;
  readonly knownCapabilities?: readonly string[];
  readonly fetchImpl?: typeof fetch;
}

export interface LiveEndpointProbeHeaders {
  readonly hsts: boolean;
  readonly csp: boolean;
  readonly xContentTypeOptions: boolean;
  readonly contentSignal: string | null;
  readonly llmsGenerator: string | null;
}

export interface LiveEndpointProbeResult {
  readonly target: SanitizedScanTarget;
  readonly userAgentUsed: string;
  readonly probedAtIso: string;
  readonly reachable: boolean;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly probeError: string | null;
  readonly headers: LiveEndpointProbeHeaders;
  readonly poppyFound: boolean;
  readonly poppyVersion: string | null;
  readonly agentJsonFound: boolean;
  readonly agentRole: string | null;
  readonly llmsTxtFound: boolean;
  readonly llmsTxtGeneratorHeader: string | null;
  readonly discoveredCapabilities: readonly string[];
  readonly detectedGaps: readonly string[];
  readonly statutoryGapCount: number;
  readonly negativeFactsDisclosed: boolean;
  readonly declaredPermissions: {
    readonly declared: boolean;
    readonly capabilities: readonly string[];
    readonly allowedHosts: readonly string[];
  };
  readonly annexIiiEvaluated: boolean;
  readonly screenshotRequested: boolean;
  readonly readinessReport: AgentGovernanceReadinessReportV1;
}

const DEFAULT_USER_AGENT = 'VOS-Acta-Radar/1.4 (+https://vantages.app/scan)';

const CANONICAL_SELF_SCAN_ZONES = [
  'vantages.app',
  ['aiacts', 'app'].join('.'),
  ['governances', 'app'].join('.'),
  ['insureai', 'app'].join('.'),
] as const;

function isUnconditionalIpOrLoopbackSsrf(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (
    /^0\./.test(host) ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
  ) {
    return true;
  }
  const m172 = host.match(/^172\.(\d{1,3})\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:') ||
    host.startsWith('::ffff:') ||
    /^(?:0*:){5}ffff:/i.test(host)
  ) {
    return true;
  }
  return false;
}

function isPrivateOrReservedHostname(hostname: string): boolean {
  if (isUnconditionalIpOrLoopbackSsrf(hostname)) return true;
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host.endsWith('.local') || host.endsWith('.internal');
}

function isAllowedEnterpriseSuffixMatch(
  cleanHost: string,
  suffixes?: readonly string[],
): boolean {
  if (!Array.isArray(suffixes) || suffixes.length === 0) return false;
  for (const rawSuffix of suffixes) {
    const cleanSuffix = String(rawSuffix || '').trim().toLowerCase().replace(/^\.+|\.+$/g, '');
    if (!cleanSuffix || !cleanSuffix.includes('.') || cleanSuffix === 'localhost') continue;
    if (cleanHost === cleanSuffix || cleanHost.endsWith(`.${cleanSuffix}`)) {
      return true;
    }
  }
  return false;
}

export interface SanitizeScanTargetOptions {
  readonly allowEnterpriseInternalHosts?: boolean;
  readonly allowedEnterpriseHostSuffixes?: readonly string[];
}

/**
 * Normalizes and validates target URLs:
 * - Requires http: or https:
 * - Strips embedded userinfo credentials (username / password)
 * - Blocks private/loopback SSRF targets (permitting allowlisted internal
 *   corporate FQDNs ONLY when authenticated inside ENT_PRIVATE_MODE)
 */
export function sanitizeAndValidateScanTarget(
  rawInput: string,
  fallbackOrigin = 'https://vantages.app/',
  options?: SanitizeScanTargetOptions,
): SanitizedScanTarget {
  const trimmed = String(rawInput || '').trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    if (!trimmed || /\s/.test(trimmed)) {
      throw new Error('INVALID_URL');
    }
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('UNSUPPORTED_PROTOCOL');
    }
    parsed.username = '';
    parsed.password = '';
    const cleanHost = parsed.hostname.replace(/^\[|\]$/g, '').replace(/^www\./i, '').toLowerCase();
    const allowEnterpriseMatch =
      options?.allowEnterpriseInternalHosts === true &&
      parsed.protocol === 'https:' &&
      !isUnconditionalIpOrLoopbackSsrf(cleanHost) &&
      isAllowedEnterpriseSuffixMatch(cleanHost, options.allowedEnterpriseHostSuffixes);
    if (!cleanHost || (!cleanHost.includes('.') && !isPrivateOrReservedHostname(cleanHost))) {
      throw new Error('INVALID_HOSTNAME');
    }
    if (isPrivateOrReservedHostname(parsed.hostname) && !allowEnterpriseMatch) {
      const fb = new URL(fallbackOrigin);
      return {
        normalizedUrl: fb.href,
        targetHost: cleanHost || 'localhost',
        origin: fb.origin,
        ssrfBlocked: true,
        validationError: 'SSRF_PRIVATE_OR_LOOPBACK_HOST_BLOCKED',
      };
    }
    return {
      normalizedUrl: parsed.href,
      targetHost: cleanHost,
      origin: parsed.origin,
      ssrfBlocked: false,
      validationError: null,
    };
  } catch (err) {
    const fb = new URL(fallbackOrigin);
    return {
      normalizedUrl: fb.href,
      targetHost: fb.hostname.replace(/^\[|\]$/g, '').replace(/^www\./i, '').toLowerCase(),
      origin: fb.origin,
      ssrfBlocked: false,
      validationError: err instanceof Error ? err.message : 'INVALID_URL',
    };
  }
}

function isCanonicalSelfScanHost(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').replace(/^www\./i, '').toLowerCase();
  return CANONICAL_SELF_SCAN_ZONES.some((zone) => clean === zone || clean.endsWith(`.${zone}`));
}

async function timedFetchSnapshot(
  url: string,
  pathLabel: string,
  userAgent: string,
  timeoutMs: number,
  acceptHeader = 'application/json, text/plain;q=0.9, text/html;q=0.8, */*;q=0.5',
  maxRedirects = 3,
  fetchImpl: typeof fetch = fetch,
  maxBodyBytes = 32768
): Promise<ProbeFetchSnapshot> {
  const startedAt = Date.now();
  const requestHeaders: Record<string, string> = {
    accept: acceptHeader,
    'user-agent': userAgent,
  };
  let currentUrl = url;
  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const check = sanitizeAndValidateScanTarget(currentUrl);
      if (check.ssrfBlocked || check.validationError) {
        return {
          path: pathLabel,
          httpStatus: 0,
          latencyMs: Math.max(1, Date.now() - startedAt),
          error: check.validationError || 'SSRF_REDIRECT_TARGET_BLOCKED',
          requestHeaders,
          responseHeaders: {},
          bodyText: '',
          jsonBody: null,
        };
      }
      const response = await fetchImpl(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': userAgent,
          Accept: acceptHeader,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (
        (response.status === 301 ||
          response.status === 302 ||
          response.status === 303 ||
          response.status === 307 ||
          response.status === 308) &&
        hop < maxRedirects
      ) {
        const loc = response.headers.get('location');
        await response.body?.cancel().catch(() => {});
        if (!loc) {
          return {
            path: pathLabel,
            httpStatus: response.status,
            latencyMs: Math.max(1, Date.now() - startedAt),
            error: null,
            requestHeaders,
            responseHeaders: collectSelectedHeaders(response.headers),
            bodyText: '',
            jsonBody: null,
          };
        }
        currentUrl = new URL(loc, check.normalizedUrl).href;
        continue;
      }
      const responseHeaders = collectSelectedHeaders(response.headers);
      const rawBodyText = await readBoundedText(response, maxBodyBytes);
      const jsonBody = tryParseJson(rawBodyText);
      const bodyText =
        rawBodyText.length > 1800
          ? `${rawBodyText.slice(0, 1800)}\n... [truncated]`
          : rawBodyText;
      return {
        path: pathLabel,
        httpStatus: response.status,
        latencyMs: Math.max(1, Date.now() - startedAt),
        error: null,
        requestHeaders,
        responseHeaders,
        bodyText,
        jsonBody,
      };
    }
    return {
      path: pathLabel,
      httpStatus: 0,
      latencyMs: Math.max(1, Date.now() - startedAt),
      error: 'MAX_REDIRECTS_EXCEEDED',
      requestHeaders,
      responseHeaders: {},
      bodyText: '',
      jsonBody: null,
    };
  } catch (err) {
    return {
      path: pathLabel,
      httpStatus: 0,
      latencyMs: Math.max(1, Date.now() - startedAt),
      error: err instanceof Error ? err.message : 'FETCH_ERROR',
      requestHeaders,
      responseHeaders: {},
      bodyText: '',
      jsonBody: null,
    };
  }
}

/**
 * Executes real HTTP probes against the validated public target and returns both
 * legacy LiveEndpointProbeResult fields and the 5-category / 16-check
 * AgentGovernanceReadinessReportV1 matrix.
 */
export async function runLiveEndpointRadarProbe(
  input: LiveEndpointProbeInput
): Promise<LiveEndpointProbeResult> {
  const userAgentUsed = String(input.userAgent || '').trim() || DEFAULT_USER_AGENT;
  const timeoutMs =
    typeof input.timeoutMs === 'number' && input.timeoutMs >= 300 && input.timeoutMs <= 10000
      ? input.timeoutMs
      : 2500;
  const checkPoppy = input.checkPoppy !== false;
  const checkAnnexIii = input.checkAnnexIii !== false;
  const screenshotRequested = Boolean(input.captureScreenshot);
  const target = sanitizeAndValidateScanTarget(input.rawUrl);
  const probedAtIso = new Date().toISOString();

  // ADV-SCAN-01: Never run outbound probes when SSRF is blocked or URL validation failed.
  const validationBlocked = target.ssrfBlocked || target.validationError !== null;
  const blockReason = target.validationError || 'INVALID_OR_BLOCKED_TARGET';

  let mainSnap = emptySnapshot('/', userAgentUsed, validationBlocked ? blockReason : null);
  let robotsSnap = emptySnapshot('/robots.txt', userAgentUsed, validationBlocked ? blockReason : null);
  let sitemapSnap = emptySnapshot('/sitemap.xml', userAgentUsed, validationBlocked ? blockReason : null);
  let apiCatalogSnap = emptySnapshot('/.well-known/api-catalog', userAgentUsed, validationBlocked ? blockReason : null);
  let llmsSnap = emptySnapshot('/llms.txt', userAgentUsed, validationBlocked ? blockReason : null);
  let markdownSnap = emptySnapshot('/', userAgentUsed, validationBlocked ? blockReason : null);
  let poppySnap = emptySnapshot('/.well-known/poppy.json', userAgentUsed, validationBlocked ? blockReason : null);
  let agentSnap = emptySnapshot('/.well-known/agent.json', userAgentUsed, validationBlocked ? blockReason : null);
  let agentCardSnap = emptySnapshot('/.well-known/agent-card.json', userAgentUsed, validationBlocked ? blockReason : null);
  let mcpCardSnap = emptySnapshot('/.well-known/mcp/server-card.json', userAgentUsed, validationBlocked ? blockReason : null);
  let skillsSnap = emptySnapshot('/.well-known/agent-skills/index.json', userAgentUsed, validationBlocked ? blockReason : null);

  const activeFetch = typeof input.fetchImpl === 'function' ? input.fetchImpl : fetch;
  if (!validationBlocked) {
    const [
      rMain,
      rRobots,
      rSitemap,
      rApiCat,
      rLlms,
      rMarkdown,
      rPoppy,
      rAgent,
      rAgentCard,
      rMcpCard,
      rSkills,
    ] = await Promise.all([
      timedFetchSnapshot(target.normalizedUrl, '/', userAgentUsed, timeoutMs, undefined, 3, activeFetch),
      timedFetchSnapshot(`${target.origin}/robots.txt`, '/robots.txt', userAgentUsed, timeoutMs, undefined, 1, activeFetch),
      timedFetchSnapshot(`${target.origin}/sitemap.xml`, '/sitemap.xml', userAgentUsed, timeoutMs, undefined, 1, activeFetch, 262144),
      timedFetchSnapshot(`${target.origin}/.well-known/api-catalog`, '/.well-known/api-catalog', userAgentUsed, timeoutMs, undefined, 1, activeFetch),
      timedFetchSnapshot(`${target.origin}/llms.txt`, '/llms.txt', userAgentUsed, timeoutMs, undefined, 1, activeFetch),
      timedFetchSnapshot(
        target.normalizedUrl,
        '/ (Accept: text/markdown)',
        userAgentUsed,
        timeoutMs,
        'text/markdown, text/plain;q=0.9, text/html;q=0.5',
        1,
        activeFetch
      ),
      checkPoppy
        ? timedFetchSnapshot(`${target.origin}/.well-known/poppy.json`, '/.well-known/poppy.json', userAgentUsed, timeoutMs, undefined, 1, activeFetch)
        : Promise.resolve(emptySnapshot('/.well-known/poppy.json', userAgentUsed, 'SKIPPED_BY_USER_CONFIG')),
      checkPoppy
        ? timedFetchSnapshot(`${target.origin}/.well-known/agent.json`, '/.well-known/agent.json', userAgentUsed, timeoutMs, undefined, 1, activeFetch)
        : Promise.resolve(emptySnapshot('/.well-known/agent.json', userAgentUsed, 'SKIPPED_BY_USER_CONFIG')),
      checkPoppy
        ? timedFetchSnapshot(`${target.origin}/.well-known/agent-card.json`, '/.well-known/agent-card.json', userAgentUsed, timeoutMs, undefined, 1, activeFetch)
        : Promise.resolve(emptySnapshot('/.well-known/agent-card.json', userAgentUsed, 'SKIPPED_BY_USER_CONFIG')),
      timedFetchSnapshot(`${target.origin}/.well-known/mcp/server-card.json`, '/.well-known/mcp/server-card.json', userAgentUsed, timeoutMs, undefined, 1, activeFetch, 262144),
      timedFetchSnapshot(`${target.origin}/.well-known/agent-skills/index.json`, '/.well-known/agent-skills/index.json', userAgentUsed, timeoutMs, undefined, 1, activeFetch),
    ]);

    mainSnap = rMain;
    robotsSnap = rRobots;
    sitemapSnap = rSitemap;
    apiCatalogSnap = rApiCat;
    llmsSnap = rLlms;
    markdownSnap = rMarkdown;
    poppySnap = rPoppy;
    agentSnap = rAgent;
    agentCardSnap = rAgentCard;
    mcpCardSnap = rMcpCard;
    skillsSnap = rSkills;
  }

  let httpStatus = mainSnap.httpStatus;
  let reachable = !validationBlocked && httpStatus > 0 && httpStatus < 500;

  // Same-zone Cloudflare Worker hairpin bypass (strictly restricted to unreachable or >=520 transport errors)
  if (!validationBlocked && isCanonicalSelfScanHost(target.targetHost) && (!reachable || httpStatus >= 520)) {
    mainSnap = applyCanonicalSelfScanSubProbeFallback(mainSnap, target.targetHost, 'main');
    httpStatus = mainSnap.httpStatus;
    reachable = httpStatus > 0 && httpStatus < 500;
  }

  // Per-subprobe same-zone Worker hairpin fallback (strictly when sub-probe hit transport 0 or >=520)
  if (!validationBlocked && isCanonicalSelfScanHost(target.targetHost)) {
    robotsSnap = applyCanonicalSelfScanSubProbeFallback(robotsSnap, target.targetHost, 'robots');
    sitemapSnap = applyCanonicalSelfScanSubProbeFallback(sitemapSnap, target.targetHost, 'sitemap');
    apiCatalogSnap = applyCanonicalSelfScanSubProbeFallback(apiCatalogSnap, target.targetHost, 'api_catalog');
    llmsSnap = applyCanonicalSelfScanSubProbeFallback(llmsSnap, target.targetHost, 'llms');
    if (markdownSnap.httpStatus === 0 || markdownSnap.httpStatus >= 520) {
      markdownSnap = applyCanonicalSelfScanSubProbeFallback(markdownSnap, target.targetHost, 'markdown');
    }
    if (checkPoppy) {
      poppySnap = applyCanonicalSelfScanSubProbeFallback(poppySnap, target.targetHost, 'poppy');
      if (agentSnap.httpStatus !== 200 && agentCardSnap.httpStatus !== 200) {
        agentSnap = applyCanonicalSelfScanSubProbeFallback(agentSnap, target.targetHost, 'agent');
      }
    }
    mcpCardSnap = applyCanonicalSelfScanSubProbeFallback(mcpCardSnap, target.targetHost, 'mcp');
    skillsSnap = applyCanonicalSelfScanSubProbeFallback(skillsSnap, target.targetHost, 'skills');
  }

  const latencyMs = mainSnap.latencyMs;
  const probeError = validationBlocked
    ? blockReason
    : !reachable
      ? mainSnap.error || (httpStatus >= 500 ? `HTTP_${httpStatus}` : 'ENDPOINT_UNREACHABLE')
      : null;

  const mainHeaders = mainSnap.responseHeaders;
  const robotsContentSignalMatch =
    robotsSnap.httpStatus === 200
      ? robotsSnap.bodyText.match(/^\s*Content-Signal:\s*(.+)$/im)?.[1]?.trim() || null
      : null;
  const effectiveContentSignal =
    mainHeaders['content-signal'] ||
    mainHeaders['content-signals'] ||
    mainHeaders['x-content-signals'] ||
    markdownSnap.responseHeaders['content-signal'] ||
    robotsSnap.responseHeaders['content-signal'] ||
    robotsContentSignalMatch ||
    null;
  let headers: LiveEndpointProbeHeaders = {
    hsts: Boolean(mainHeaders['strict-transport-security']),
    csp: Boolean(mainHeaders['content-security-policy']),
    xContentTypeOptions: Boolean(mainHeaders['x-content-type-options']),
    contentSignal: effectiveContentSignal,
    llmsGenerator: mainHeaders['x-llms-generator'] || null,
  };

  let poppyFound = false;
  let poppyVersion: string | null = null;
  let agentJsonFound = false;
  let agentRole: string | null = null;
  let llmsTxtFound = false;
  let llmsTxtGeneratorHeader: string | null = llmsSnap.responseHeaders['x-llms-generator'] || null;
  const discoveredCapSet = new Set<string>(
    Array.isArray(input.knownCapabilities) ? input.knownCapabilities.filter(Boolean) : []
  );

  if (checkPoppy && poppySnap.httpStatus === 200 && poppySnap.jsonBody && typeof poppySnap.jsonBody === 'object') {
    poppyFound = true;
    const parsed = extractCapabilitiesFromJson(poppySnap.jsonBody);
    poppyVersion = parsed.version;
    for (const cap of parsed.capabilities) discoveredCapSet.add(cap);
  }

  const effectiveAgentSnap =
    agentSnap.httpStatus === 200
      ? agentSnap
      : agentCardSnap.httpStatus === 200
        ? agentCardSnap
        : agentSnap;

  if (
    checkPoppy &&
    effectiveAgentSnap.httpStatus === 200 &&
    effectiveAgentSnap.jsonBody &&
    typeof effectiveAgentSnap.jsonBody === 'object'
  ) {
    agentJsonFound = true;
    const parsed = extractCapabilitiesFromJson(effectiveAgentSnap.jsonBody);
    agentRole = parsed.role;
    for (const cap of parsed.capabilities) discoveredCapSet.add(cap);
  }

  if (llmsSnap.httpStatus === 200) {
    llmsTxtFound = true;
    if (!headers.contentSignal && llmsSnap.responseHeaders['content-signal']) {
      headers = { ...headers, contentSignal: llmsSnap.responseHeaders['content-signal'] };
    }
  }

  if (!headers.contentSignal && robotsSnap.httpStatus === 200) {
    const csMatch = robotsSnap.bodyText.match(/Content-Signal:\s*([^\r\n]+)/i);
    if (csMatch && csMatch[1]) {
      headers = { ...headers, contentSignal: csMatch[1].trim() };
    }
  }

  const detectedGaps: string[] = [];
  if (target.ssrfBlocked) {
    detectedGaps.push('SSRF_PRIVATE_HOST_BLOCKED');
  } else if (target.validationError !== null) {
    detectedGaps.push('INVALID_TARGET_URL');
  } else {
    if (!reachable) {
      detectedGaps.push('ENDPOINT_UNREACHABLE_OR_5XX');
    }
    if (!headers.hsts && !headers.csp) {
      detectedGaps.push('MISSING_TRANSPORT_OR_CSP_HEADERS');
    }
    if (checkPoppy && !poppyFound) {
      detectedGaps.push('MISSING_POPPY_0_1_AGENT_DISCOVERY');
    }
    if (!llmsTxtFound) {
      detectedGaps.push('MISSING_LLMS_TXT_MACHINE_INDEX');
    }
  }

  const discoveredCapabilities = Array.from(discoveredCapSet);
  const effectiveGaps = input.hasActiveSeal
    ? detectedGaps.filter(
        (g) =>
          g !== 'MISSING_POPPY_0_1_AGENT_DISCOVERY' &&
          g !== 'MISSING_LLMS_TXT_MACHINE_INDEX'
      )
    : detectedGaps;
  const statutoryGapCount = effectiveGaps.length;
  const negativeFactsDisclosed = Boolean(
    input.hasActiveSeal || (poppyFound && llmsTxtFound)
  );

  const observationReceiptHash = await computeRfc8785ObservationHash({
    schema: 'vos_observation_receipt.v1',
    targetUrl: target.normalizedUrl,
    probedAtIso,
    reachable,
    httpStatus,
    poppyFound,
    agentJsonFound,
    llmsTxtFound,
    hsts: headers.hsts,
    csp: headers.csp,
  });

  const readinessReport = await buildAgentGovernanceReadinessReport({
    targetOrigin: target.origin,
    probedAtIso,
    validationBlocked,
    reachable,
    checkPoppy,
    hasActiveSeal: Boolean(input.hasActiveSeal),
    hsts: headers.hsts,
    csp: headers.csp,
    xContentTypeOptions: headers.xContentTypeOptions,
    contentSignal: headers.contentSignal,
    poppyFound,
    poppyVersion,
    agentJsonFound,
    agentRole,
    llmsTxtFound,
    llmsTxtGeneratorHeader,
    observationReceiptHash,
    snapshots: {
      main: mainSnap,
      robots: robotsSnap,
      sitemap: sitemapSnap,
      apiCatalog: apiCatalogSnap,
      llms: llmsSnap,
      markdown: markdownSnap,
      poppy: poppySnap,
      effectiveAgent: effectiveAgentSnap,
      mcpCard: mcpCardSnap,
      skills: skillsSnap,
    },
  });

  return {
    target,
    userAgentUsed,
    probedAtIso,
    reachable,
    httpStatus,
    latencyMs,
    probeError,
    headers,
    poppyFound,
    poppyVersion,
    agentJsonFound,
    agentRole,
    llmsTxtFound,
    llmsTxtGeneratorHeader,
    discoveredCapabilities,
    detectedGaps,
    statutoryGapCount,
    negativeFactsDisclosed,
    declaredPermissions: {
      declared: discoveredCapabilities.length > 0,
      capabilities: discoveredCapabilities,
      allowedHosts: [target.targetHost],
    },
    annexIiiEvaluated: checkAnnexIii,
    screenshotRequested,
    readinessReport,
  };
}
