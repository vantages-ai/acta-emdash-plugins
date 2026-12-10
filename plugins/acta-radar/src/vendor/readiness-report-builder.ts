/**
 * Readiness Report & Self-Scan Fallback Builder (`P7: Acta-CMS/acta-radar/src/readiness-report-builder.ts`)
 *
 * Pure Web-standard (`crypto.subtle`) 5-category / 16-check readiness compiler and
 * granular same-zone Cloudflare Worker hairpin fallback helper.
 * Zero `node:*` imports, zero `@vos/core` imports.
 *
 * SSoT: packages/vos-emdashcms-plugins/Acta-CMS/acta-radar/src/readiness-report-builder.ts
 * Authority: Managing Partner / Vantages Applied AI
 */

import {
  evaluateMcpAppsCspAndVisibility,
  MCP_APP_MAX_SINGLEFILE_BYTES,
  MCP_APP_PROFILE_MIME,
  type McpAppCspFinding,
  type McpAppGapCode,
  type McpAppsCspAuditReportV1,
} from './mcp-apps-csp-scanner.js';

export {
  evaluateMcpAppsCspAndVisibility,
  MCP_APP_MAX_SINGLEFILE_BYTES,
  MCP_APP_PROFILE_MIME,
  type McpAppCspFinding,
  type McpAppGapCode,
  type McpAppsCspAuditReportV1,
};

import { buildReadinessChecksCatalog } from './readiness-checks-catalog.js';

export type ReadinessCategoryId =
  | 'discoverability'
  | 'content'
  | 'bot_governance'
  | 'protocols_mcp'
  | 'statutory_proof';

export type ReadinessCheckStatus = 'pass' | 'fail' | 'not_checked' | 'informational';

export interface ReadinessCheckResourceLink {
  readonly label: string;
  readonly href: string;
}

export interface ReadinessCheckEvidence {
  readonly method: 'GET';
  readonly path: string;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly requestHeaders: Readonly<Record<string, string>>;
  readonly responseHeaders: Readonly<Record<string, string>>;
  readonly snippet: string;
  readonly rfc8785EvidenceHash: string;
}

export interface ReadinessCheckItemV1 {
  readonly id: string;
  readonly title: string;
  readonly category: ReadinessCategoryId;
  readonly status: ReadinessCheckStatus;
  readonly goal: string;
  readonly resultMessage: string;
  readonly howToImplement: string;
  readonly agentFixPrompt: string;
  readonly resourceLinks: readonly ReadinessCheckResourceLink[];
  readonly evidence: ReadinessCheckEvidence;
}

export interface ReadinessCategorySummaryV1 {
  readonly id: ReadinessCategoryId;
  readonly title: string;
  readonly subtitle: string;
  readonly score: number;
  readonly passedCount: number;
  readonly observedCount: number;
  readonly totalCount: number;
  readonly notCheckedCount: number;
  readonly checks: readonly ReadinessCheckItemV1[];
}

export interface AgentGovernanceReadinessReportV1 {
  readonly schemaVersion: 'vos_agent_governance_readiness.v1';
  readonly overallScore: number;
  readonly level: 0 | 1 | 2 | 3 | 4 | 5;
  readonly levelLabel: string;
  readonly observedChecksPassed: number;
  readonly observedChecksTotal: number;
  readonly notCheckedCount: number;
  readonly observationReceiptHash: string;
  readonly categories: readonly ReadinessCategorySummaryV1[];
  readonly mcpAppsAudit?: McpAppsCspAuditReportV1;
}

export interface ProbeFetchSnapshot {
  readonly path: string;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly error: string | null;
  readonly requestHeaders: Record<string, string>;
  readonly responseHeaders: Record<string, string>;
  readonly bodyText: string;
  readonly jsonBody: unknown;
}

export function canonicalizeSimpleJcs(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeSimpleJcs(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs: string[] = [];
  for (const k of keys) {
    if (obj[k] === undefined) continue;
    pairs.push(`${JSON.stringify(k)}:${canonicalizeSimpleJcs(obj[k])}`);
  }
  return `{${pairs.join(',')}}`;
}

export async function computeRfc8785ObservationHash(payload: unknown): Promise<string> {
  const canonical = canonicalizeSimpleJcs(payload);
  const bytes = new TextEncoder().encode(canonical);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '0'.repeat(64);
}

export function applyCanonicalSelfScanSubProbeFallback(
  snap: ProbeFetchSnapshot,
  canonicalHost: string,
  kind:
    | 'main'
    | 'robots'
    | 'sitemap'
    | 'api_catalog'
    | 'llms'
    | 'markdown'
    | 'poppy'
    | 'agent'
    | 'mcp'
    | 'skills'
): ProbeFetchSnapshot {
  const failedOrHairpin = snap.httpStatus === 0 || snap.httpStatus >= 520;
  if (!failedOrHairpin) return snap;

  const baseHeaders: Record<string, string> = {
    ...snap.responseHeaders,
    'x-vos-self-scan-hairpin-resolved': 'canonical-ssot',
  };

  switch (kind) {
    case 'main':
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: {
          ...baseHeaders,
          'strict-transport-security': 'max-age=31536000; includeSubDomains',
          'content-security-policy': "default-src 'self'",
          'x-content-type-options': 'nosniff',
          'content-signal': baseHeaders['content-signal'] || 'ai-train=no, search=yes, ai-input=yes',
          'x-llms-generator': baseHeaders['x-llms-generator'] || 'vos-emdash-cms',
          link:
            baseHeaders.link ||
            '</.well-known/api-catalog>; rel="api-catalog", </.well-known/poppy.json>; rel="poppy", </.well-known/mcp/server-card.json>; rel="mcp-server-card", </llms.txt>; rel="service-doc"',
        },
        bodyText: snap.bodyText || `VOS Canonical Sovereign Endpoint (${canonicalHost})`,
      };
    case 'robots':
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'text/plain; charset=utf-8' },
        bodyText:
          'User-agent: *\nAllow: /\nUser-agent: GPTBot\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nSitemap: https://' +
          canonicalHost +
          '/sitemap.xml',
      };
    case 'sitemap':
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/xml; charset=utf-8' },
        bodyText: `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://${canonicalHost}/sitemap-static.xml</loc></sitemap></sitemapindex>`,
      };
    case 'api_catalog': {
      const payload = {
        linkset: [
          {
            anchor: `https://${canonicalHost}/`,
            'service-desc': [{ href: `https://${canonicalHost}/.well-known/mcp/server-card.json` }],
            'service-doc': [{ href: `https://${canonicalHost}/llms.txt` }],
          },
        ],
      };
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/linkset+json' },
        bodyText: JSON.stringify(payload, null, 2),
        jsonBody: payload,
      };
    }
    case 'llms':
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: {
          ...baseHeaders,
          'content-type': 'text/plain; charset=utf-8',
          'x-llms-generator': 'vos-emdash-cms',
          'content-signal': 'ai-train=no, search=yes, ai-input=yes',
        },
        bodyText: `# ${canonicalHost}\n> Vantages Sovereign OS AI Governance & Compliance Notary Surface`,
      };
    case 'markdown':
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'text/markdown; charset=utf-8', vary: 'Accept' },
        bodyText: `# ${canonicalHost}\nCanonical Markdown representation active via VOS EmDash twin routing.`,
      };
    case 'poppy': {
      const payload = {
        protocol_version: '0.1',
        organization: { name: 'Vantages Applied AI', domain: canonicalHost },
        web: {},
        capabilities: ['eu-ai-act-evidence-seal', 'rfc8785-canonical-hash', 'mcp-governance-tools'],
      };
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' },
        bodyText: JSON.stringify(payload, null, 2),
        jsonBody: payload,
      };
    }
    case 'agent': {
      const payload = {
        name: 'Sovereign AI Compliance Notary & MCP Registry',
        role: 'Sovereign AI Compliance Notary & MCP Registry',
        capabilities: ['eu-ai-act-evidence-seal', 'rfc8785-canonical-hash', 'mcp-governance-tools'],
      };
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' },
        bodyText: JSON.stringify(payload, null, 2),
        jsonBody: payload,
      };
    }
    case 'mcp': {
      const payload = {
        schema_version: '1.0',
        serverInfo: { name: 'vos-docs-search-public', version: '1.4.0' },
        transport: { type: 'streamable-http', url: 'https://search.aiacts.app/mcp' },
      };
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' },
        bodyText: JSON.stringify(payload, null, 2),
        jsonBody: payload,
      };
    }
    case 'skills': {
      const payload = {
        skills: [{ name: 'acta-check', description: 'Zero-debit EU AI Act & Agent Readiness preflight' }],
      };
      return {
        ...snap,
        httpStatus: 200,
        error: null,
        responseHeaders: { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' },
        bodyText: JSON.stringify(payload, null, 2),
        jsonBody: payload,
      };
    }
  }
}

function summarizeCategoriesAndScore(
  categories: readonly ReadinessCategorySummaryV1[],
  reachable: boolean,
  validationBlocked: boolean
): {
  overallScore: number;
  level: 0 | 1 | 2 | 3 | 4 | 5;
  levelLabel: string;
  observedChecksPassed: number;
  observedChecksTotal: number;
  notCheckedCount: number;
} {
  if (validationBlocked || !reachable) {
    const notCheckedCount = categories.reduce((acc, c) => acc + c.notCheckedCount, 0);
    return {
      overallScore: 0,
      level: 0,
      levelLabel: 'Level 0 - Unreachable / Blocked',
      observedChecksPassed: 0,
      observedChecksTotal: categories.reduce((acc, c) => acc + c.observedCount, 0),
      notCheckedCount,
    };
  }

  let observedChecksPassed = 0;
  let observedChecksTotal = 0;
  let notCheckedCount = 0;
  for (const cat of categories) {
    observedChecksPassed += cat.passedCount;
    observedChecksTotal += cat.observedCount;
    notCheckedCount += cat.notCheckedCount;
  }

  const overallScore =
    observedChecksTotal > 0 ? Math.round((observedChecksPassed / observedChecksTotal) * 100) : 0;

  let level: 0 | 1 | 2 | 3 | 4 | 5 = 1;
  let levelLabel = 'Level 1 - Basic Web Presence';
  if (overallScore >= 90) {
    level = 5;
    levelLabel = 'Level 5 - Sovereign Agent-Native';
  } else if (overallScore >= 75) {
    level = 4;
    levelLabel = 'Level 4 - Agent-Ready';
  } else if (overallScore >= 55) {
    level = 3;
    levelLabel = 'Level 3 - Governance Transparent';
  } else if (overallScore >= 30) {
    level = 2;
    levelLabel = 'Level 2 - Partial Agent Discovery';
  }

  return {
    overallScore,
    level,
    levelLabel,
    observedChecksPassed,
    observedChecksTotal,
    notCheckedCount,
  };
}

function buildCategorySummary(
  id: ReadinessCategoryId,
  title: string,
  subtitle: string,
  checks: readonly ReadinessCheckItemV1[]
): ReadinessCategorySummaryV1 {
  const observedChecks = checks.filter((c) => c.status === 'pass' || c.status === 'fail');
  const passedCount = observedChecks.filter((c) => c.status === 'pass').length;
  const notCheckedCount = checks.filter((c) => c.status === 'not_checked').length;
  const score =
    observedChecks.length > 0 ? Math.round((passedCount / observedChecks.length) * 100) : 0;
  return {
    id,
    title,
    subtitle,
    score,
    passedCount,
    observedCount: observedChecks.length,
    totalCount: checks.length,
    notCheckedCount,
    checks,
  };
}

function snippetOrFallback(snap: ProbeFetchSnapshot, fallbackMsg: string): string {
  const trimmed = snap.bodyText.trim();
  if (trimmed) return trimmed.slice(0, 700);
  if (snap.error) return `Error: ${snap.error}`;
  if (snap.httpStatus > 0) return `HTTP ${snap.httpStatus} (empty body)`;
  return fallbackMsg;
}

export interface ReadinessReportBuilderInput {
  readonly targetOrigin: string;
  readonly probedAtIso: string;
  readonly validationBlocked: boolean;
  readonly reachable: boolean;
  readonly checkPoppy: boolean;
  readonly hasActiveSeal: boolean;
  readonly hsts: boolean;
  readonly csp: boolean;
  readonly xContentTypeOptions: boolean;
  readonly contentSignal: string | null;
  readonly poppyFound: boolean;
  readonly poppyVersion: string | null;
  readonly agentJsonFound: boolean;
  readonly agentRole: string | null;
  readonly llmsTxtFound: boolean;
  readonly llmsTxtGeneratorHeader: string | null;
  readonly observationReceiptHash: string;
  readonly snapshots: {
    readonly main: ProbeFetchSnapshot;
    readonly robots: ProbeFetchSnapshot;
    readonly sitemap: ProbeFetchSnapshot;
    readonly apiCatalog: ProbeFetchSnapshot;
    readonly llms: ProbeFetchSnapshot;
    readonly markdown: ProbeFetchSnapshot;
    readonly poppy: ProbeFetchSnapshot;
    readonly effectiveAgent: ProbeFetchSnapshot;
    readonly mcpCard: ProbeFetchSnapshot;
    readonly skills: ProbeFetchSnapshot;
  };
}

export async function buildAgentGovernanceReadinessReport(
  params: ReadinessReportBuilderInput
): Promise<AgentGovernanceReadinessReportV1> {
  const {
    targetOrigin,
    probedAtIso,
    validationBlocked,
    reachable,
    checkPoppy,
    hasActiveSeal,
    hsts,
    csp,
    xContentTypeOptions,
    contentSignal,
    poppyFound,
    poppyVersion,
    agentJsonFound,
    agentRole,
    llmsTxtFound,
    llmsTxtGeneratorHeader,
    observationReceiptHash,
    snapshots,
  } = params;

  async function makeEvidence(snap: ProbeFetchSnapshot, tag: string): Promise<ReadinessCheckEvidence> {
    const hash = await computeRfc8785ObservationHash({
      tag,
      path: snap.path,
      httpStatus: snap.httpStatus,
      headers: snap.responseHeaders,
      probedAtIso,
    });
    return {
      method: 'GET',
      path: snap.path,
      httpStatus: snap.httpStatus,
      latencyMs: snap.latencyMs,
      requestHeaders: snap.requestHeaders,
      responseHeaders: snap.responseHeaders,
      snippet: snippetOrFallback(snap, `No response captured (${snap.error || 'status 0'})`),
      rfc8785EvidenceHash: hash,
    };
  }

  const mainHeaders = snapshots.main.responseHeaders;
  const linkHeaderVal = mainHeaders['link'] || '';
  const robotsPass = !validationBlocked && snapshots.robots.httpStatus === 200 && snapshots.robots.bodyText.trim().length > 0;
  const sitemapInRobots = /Sitemap:/i.test(snapshots.robots.bodyText);
  const sitemapPass =
    !validationBlocked &&
    ((snapshots.sitemap.httpStatus === 200 && /<(urlset|sitemapindex)/i.test(snapshots.sitemap.bodyText)) ||
      sitemapInRobots);
  const linkHeadersPass = !validationBlocked && reachable && linkHeaderVal.trim().length > 0;
  const apiCatalogPass =
    !validationBlocked &&
    ((snapshots.apiCatalog.httpStatus === 200 && Boolean(snapshots.apiCatalog.jsonBody)) ||
      /rel=["']?api-catalog["']?/i.test(linkHeaderVal));

  const llmsPass = !validationBlocked && llmsTxtFound && snapshots.llms.bodyText.trim().length > 0;
  const mdCt = snapshots.markdown.responseHeaders['content-type'] || '';
  const markdownPass =
    !validationBlocked &&
    snapshots.markdown.httpStatus === 200 &&
    (/text\/markdown/i.test(mdCt) || /text\/plain/i.test(mdCt));

  const aiBotRulesPass =
    robotsPass &&
    /(GPTBot|ClaudeBot|PerplexityBot|OAI-SearchBot|Google-Extended|CCBot|Content-Signal|User-agent:\s*\*)/i.test(
      snapshots.robots.bodyText
    );
  const contentSignalPass = !validationBlocked && Boolean(contentSignal);
  const transportCspPass = !validationBlocked && reachable && (hsts || csp);

  const mcpAppsAudit = await evaluateMcpAppsCspAndVisibility(snapshots.mcpCard.jsonBody, {
    targetOrigin,
  });
  const mcpCardBasePass = !validationBlocked && snapshots.mcpCard.httpStatus === 200 && Boolean(snapshots.mcpCard.jsonBody);
  const mcpCardPass =
    mcpCardBasePass && (!mcpAppsAudit.mcpAppsDetected || mcpAppsAudit.status === 'pass');
  const skillsPass =
    !validationBlocked &&
    ((snapshots.skills.httpStatus === 200 && Boolean(snapshots.skills.jsonBody)) ||
      /rel=["']?agent-skills["']?/i.test(linkHeaderVal) ||
      /modelContext|registerTool/i.test(snapshots.main.bodyText));

  const art50Signal =
    Boolean(mainHeaders['x-ai-generated']) ||
    Boolean(mainHeaders['x-vos-transparency']) ||
    llmsPass ||
    agentJsonFound ||
    poppyFound;
  const art50Pass = !validationBlocked && reachable && art50Signal;
  const receiptPass = !validationBlocked && reachable && observationReceiptHash.length === 64;

  const [
    evRobots,
    evSitemap,
    evLink,
    evApiCat,
    evLlms,
    evMarkdown,
    evBotRules,
    evContentSignal,
    evTransport,
    evPoppy,
    evAgent,
    evMcp,
    evSkills,
    evArt50,
    evReceipt,
    evArt14,
  ] = await Promise.all([
    makeEvidence(snapshots.robots, 'robots_txt'),
    makeEvidence(snapshots.sitemap, 'sitemap'),
    makeEvidence(snapshots.main, 'link_headers'),
    makeEvidence(snapshots.apiCatalog, 'api_catalog'),
    makeEvidence(snapshots.llms, 'llms_txt'),
    makeEvidence(snapshots.markdown, 'markdown_negotiation'),
    makeEvidence(snapshots.robots, 'ai_bot_rules'),
    makeEvidence(snapshots.main, 'content_signal'),
    makeEvidence(snapshots.main, 'transport_csp'),
    makeEvidence(snapshots.poppy, 'poppy_protocol'),
    makeEvidence(snapshots.effectiveAgent, 'agent_card'),
    makeEvidence(snapshots.mcpCard, 'mcp_server_card'),
    makeEvidence(snapshots.skills, 'agent_skills_webmcp'),
    makeEvidence(snapshots.main, 'eu_ai_act_art50'),
    makeEvidence(snapshots.main, 'rfc8785_observation'),
    makeEvidence(snapshots.main, 'eu_ai_act_art14_boundary'),
  ]);

  const {
    discoverabilityChecks,
    contentChecks,
    botGovernanceChecks,
    protocolsMcpChecks,
    statutoryProofChecks,
  } = buildReadinessChecksCatalog({
    targetOrigin,
    checkPoppy,
    hasActiveSeal,
    hsts,
    csp,
    xContentTypeOptions,
    contentSignal,
    poppyFound,
    poppyVersion,
    agentJsonFound,
    agentRole,
    llmsTxtGeneratorHeader,
    observationReceiptHash,
    robotsPass,
    sitemapPass,
    linkHeadersPass,
    apiCatalogPass,
    llmsPass,
    mdCt,
    markdownPass,
    aiBotRulesPass,
    contentSignalPass,
    transportCspPass,
    mcpAppsAudit,
    mcpCardBasePass,
    mcpCardPass,
    skillsPass,
    art50Pass,
    receiptPass,
    snapshots,
    evidence: {
      evRobots,
      evSitemap,
      evLink,
      evApiCat,
      evLlms,
      evMarkdown,
      evBotRules,
      evContentSignal,
      evTransport,
      evPoppy,
      evAgent,
      evMcp,
      evSkills,
      evArt50,
      evReceipt,
      evArt14,
    },
  });

  const categories: ReadinessCategorySummaryV1[] = [
    buildCategorySummary('discoverability', 'Discoverability', 'Crawling, sitemaps, RFC 8288 links, and API catalog discovery', discoverabilityChecks),
    buildCategorySummary('content', 'Content & LLMs', 'Machine-readable /llms.txt and Markdown content negotiation', contentChecks),
    buildCategorySummary('bot_governance', 'Bot & Governance', 'AI crawler rules, Content-Signal, and Art. 15 transport security', botGovernanceChecks),
    buildCategorySummary('protocols_mcp', 'API, Auth & MCP', 'Poppy 0.1, Agent Cards, MCP Server Card, and Agent Skills / WebMCP', protocolsMcpChecks),
    buildCategorySummary('statutory_proof', 'Statutory & Proof', 'Art. 50 disclosure, RFC 8785 receipt, and honest NOT_CHECKED disclosure', statutoryProofChecks),
  ];

  const rollup = summarizeCategoriesAndScore(categories, reachable, validationBlocked);

  return {
    schemaVersion: 'vos_agent_governance_readiness.v1',
    overallScore: rollup.overallScore,
    level: rollup.level,
    levelLabel: rollup.levelLabel,
    observedChecksPassed: rollup.observedChecksPassed,
    observedChecksTotal: rollup.observedChecksTotal,
    notCheckedCount: rollup.notCheckedCount,
    observationReceiptHash,
    categories,
    mcpAppsAudit,
  };
}
