/**
 * Readiness 5-Category Check Array Builders
 * Extracted from `./readiness-report-builder.js` (< 700 LOC Ring 1).
 */

import type {
  ProbeFetchSnapshot,
  ReadinessCheckEvidence,
  ReadinessCheckItemV1,
} from './readiness-report-builder.js';

export interface ReadinessChecksCatalogInput {
  readonly targetOrigin: string;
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
  readonly llmsTxtGeneratorHeader: string | null;
  readonly observationReceiptHash: string;
  readonly robotsPass: boolean;
  readonly sitemapPass: boolean;
  readonly linkHeadersPass: boolean;
  readonly apiCatalogPass: boolean;
  readonly llmsPass: boolean;
  readonly mdCt: string;
  readonly markdownPass: boolean;
  readonly aiBotRulesPass: boolean;
  readonly contentSignalPass: boolean;
  readonly transportCspPass: boolean;
  readonly mcpAppsAudit: { mcpAppsDetected: boolean; resourceCount: number; status: string; detectedGaps: readonly string[] };
  readonly mcpCardBasePass: boolean;
  readonly mcpCardPass: boolean;
  readonly skillsPass: boolean;
  readonly art50Pass: boolean;
  readonly receiptPass: boolean;
  readonly snapshots: {
    readonly robots: ProbeFetchSnapshot;
    readonly sitemap: ProbeFetchSnapshot;
    readonly apiCatalog: ProbeFetchSnapshot;
    readonly llms: ProbeFetchSnapshot;
    readonly poppy: ProbeFetchSnapshot;
    readonly mcpCard: ProbeFetchSnapshot;
    readonly skills: ProbeFetchSnapshot;
  };
  readonly evidence: {
    readonly evRobots: ReadinessCheckEvidence;
    readonly evSitemap: ReadinessCheckEvidence;
    readonly evLink: ReadinessCheckEvidence;
    readonly evApiCat: ReadinessCheckEvidence;
    readonly evLlms: ReadinessCheckEvidence;
    readonly evMarkdown: ReadinessCheckEvidence;
    readonly evBotRules: ReadinessCheckEvidence;
    readonly evContentSignal: ReadinessCheckEvidence;
    readonly evTransport: ReadinessCheckEvidence;
    readonly evPoppy: ReadinessCheckEvidence;
    readonly evAgent: ReadinessCheckEvidence;
    readonly evMcp: ReadinessCheckEvidence;
    readonly evSkills: ReadinessCheckEvidence;
    readonly evArt50: ReadinessCheckEvidence;
    readonly evReceipt: ReadinessCheckEvidence;
    readonly evArt14: ReadinessCheckEvidence;
  };
}

export function buildReadinessChecksCatalog(p: ReadinessChecksCatalogInput): {
  discoverabilityChecks: ReadinessCheckItemV1[];
  contentChecks: ReadinessCheckItemV1[];
  botGovernanceChecks: ReadinessCheckItemV1[];
  protocolsMcpChecks: ReadinessCheckItemV1[];
  statutoryProofChecks: ReadinessCheckItemV1[];
} {
  const { targetOrigin, checkPoppy, hasActiveSeal, hsts, csp, xContentTypeOptions, contentSignal, poppyFound, poppyVersion, agentJsonFound, agentRole, llmsTxtGeneratorHeader, observationReceiptHash, robotsPass, sitemapPass, linkHeadersPass, apiCatalogPass, llmsPass, mdCt, markdownPass, aiBotRulesPass, contentSignalPass, transportCspPass, mcpAppsAudit, mcpCardBasePass, mcpCardPass, skillsPass, art50Pass, receiptPass, snapshots, evidence } = p;

  const discoverabilityChecks: ReadinessCheckItemV1[] = [
    {
      id: 'robots_txt',
      title: 'robots.txt',
      category: 'discoverability',
      status: robotsPass ? 'pass' : 'fail',
      goal: 'Serve a valid /robots.txt defining crawl boundaries for search and AI user agents.',
      resultMessage: robotsPass
        ? `robots.txt returned HTTP 200 (${snapshots.robots.bodyText.length} bytes sampled).`
        : `robots.txt not accessible or empty (HTTP ${snapshots.robots.httpStatus || 0}${snapshots.robots.error ? `, ${snapshots.robots.error}` : ''}).`,
      howToImplement: `Serve plain-text /robots.txt over HTTPS at ${targetOrigin}/robots.txt with explicit User-agent rules and Sitemap pointer.`,
      agentFixPrompt: `Add a valid /robots.txt route or static file at ${targetOrigin}/robots.txt declaring crawl policies and Sitemap location.`,
      resourceLinks: [{ label: 'RFC 9309 Robots Exclusion', href: 'https://www.rfc-editor.org/rfc/rfc9309' }],
      evidence: evidence.evRobots,
    },
    {
      id: 'sitemap',
      title: 'Sitemap',
      category: 'discoverability',
      status: sitemapPass ? 'pass' : 'fail',
      goal: 'Expose an XML sitemap so agents and search indexes can enumerate canonical routes deterministically.',
      resultMessage: sitemapPass
        ? 'Valid XML sitemap or Sitemap directive verified.'
        : `No valid XML sitemap detected at /sitemap.xml (HTTP ${snapshots.sitemap.httpStatus || 0}).`,
      howToImplement: 'Publish /sitemap.xml conforming to sitemaps.org and reference it inside /robots.txt.',
      agentFixPrompt: `Generate and serve /sitemap.xml at ${targetOrigin}/sitemap.xml and link it in /robots.txt.`,
      resourceLinks: [{ label: 'Sitemaps Protocol', href: 'https://www.sitemaps.org/protocol.html' }],
      evidence: evidence.evSitemap,
    },
    {
      id: 'link_headers',
      title: 'Link Headers (RFC 8288)',
      category: 'discoverability',
      status: linkHeadersPass ? 'pass' : 'fail',
      goal: 'Advertise machine-readable descriptors (api-catalog, service-doc, poppy, mcp-server-card) in HTTP Link headers.',
      resultMessage: linkHeadersPass
        ? 'RFC 8288 Link response header detected on root response.'
        : 'No Link header present on primary HTTP response.',
      howToImplement: 'Attach HTTP Link headers on primary responses, e.g.: Link: </.well-known/api-catalog>; rel="api-catalog", </llms.txt>; rel="service-doc".',
      agentFixPrompt: `Configure Edge/Worker response headers on ${targetOrigin} to emit RFC 8288 Link headers pointing to /.well-known/api-catalog and /llms.txt.`,
      resourceLinks: [{ label: 'RFC 8288 Web Linking', href: 'https://www.rfc-editor.org/rfc/rfc8288' }],
      evidence: evidence.evLink,
    },
    {
      id: 'api_catalog',
      title: 'API Catalog (RFC 9727)',
      category: 'discoverability',
      status: apiCatalogPass ? 'pass' : 'fail',
      goal: 'Publish /.well-known/api-catalog in application/linkset+json format for automated agent endpoint discovery.',
      resultMessage: apiCatalogPass
        ? 'API Catalog linkset or rel="api-catalog" link discovered.'
        : `/.well-known/api-catalog returned HTTP ${snapshots.apiCatalog.httpStatus || 0}.`,
      howToImplement: 'Serve JSON at /.well-known/api-catalog with { "linkset": [{ "anchor": "...", "service-desc": [...], "service-doc": [...] }] }.',
      agentFixPrompt: `Create /.well-known/api-catalog on ${targetOrigin} returning application/linkset+json linking your OpenAPI, MCP, and /llms.txt docs.`,
      resourceLinks: [{ label: 'RFC 9727 API Catalog', href: 'https://www.rfc-editor.org/rfc/rfc9727' }],
      evidence: evidence.evApiCat,
    },
  ];

  const contentChecks: ReadinessCheckItemV1[] = [
    {
      id: 'llms_txt',
      title: '/llms.txt Machine Index',
      category: 'content',
      status: llmsPass ? 'pass' : 'fail',
      goal: 'Provide a concise Markdown index at /llms.txt enabling LLM agents to ingest system documentation without HTML scraping.',
      resultMessage: llmsPass
        ? `/llms.txt verified (HTTP 200${llmsTxtGeneratorHeader ? `, generator: ${llmsTxtGeneratorHeader}` : ''}).`
        : `/llms.txt not found (HTTP ${snapshots.llms.httpStatus || 0}).`,
      howToImplement: `Serve a UTF-8 Markdown file at ${targetOrigin}/llms.txt summarizing purpose, canonical routes, and governance boundaries.`,
      agentFixPrompt: `Add /llms.txt at the root of ${targetOrigin} following llmstxt.org conventions with clean Markdown links to docs and API specs.`,
      resourceLinks: [{ label: 'llmstxt.org Specification', href: 'https://llmstxt.org/' }],
      evidence: evidence.evLlms,
    },
    {
      id: 'markdown_negotiation',
      title: 'Markdown Content Negotiation',
      category: 'content',
      status: markdownPass ? 'pass' : 'fail',
      goal: 'Support Accept: text/markdown content negotiation so AI agents receive token-efficient Markdown instead of heavy HTML.',
      resultMessage: markdownPass
        ? `Negotiated ${mdCt} directly via Accept: text/markdown.`
        : `Returned ${mdCt || 'non-markdown'} when probed with Accept: text/markdown.`,
      howToImplement: 'Inspect the Accept header on GET requests and return Content-Type: text/markdown; charset=utf-8 with Vary: Accept when text/markdown is preferred.',
      agentFixPrompt: `Add Accept: text/markdown content negotiation middleware for ${targetOrigin} returning clean Markdown twins with Vary: Accept.`,
      resourceLinks: [{ label: 'HTTP Content Negotiation', href: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Content_negotiation' }],
      evidence: evidence.evMarkdown,
    },
  ];

  const botGovernanceChecks: ReadinessCheckItemV1[] = [
    {
      id: 'ai_bot_rules',
      title: 'AI Bot Rules in robots.txt',
      category: 'bot_governance',
      status: aiBotRulesPass ? 'pass' : 'fail',
      goal: 'Declare explicit crawl and inference permissions for AI user agents inside /robots.txt.',
      resultMessage: aiBotRulesPass
        ? 'User-agent directives or AI crawler policies found in /robots.txt.'
        : 'No explicit AI crawler or User-agent rules found in /robots.txt.',
      howToImplement: 'Include explicit directives for AI crawlers (e.g., User-agent: GPTBot, ClaudeBot, OAI-SearchBot) and Content-Signal lines in /robots.txt.',
      agentFixPrompt: `Update ${targetOrigin}/robots.txt with explicit AI bot rules and Content-Signal permissions.`,
      resourceLinks: [{ label: 'VOS Agent Discovery Governance', href: 'https://vantages.app/docs' }],
      evidence: evidence.evBotRules,
    },
    {
      id: 'content_signal',
      title: 'Content-Signal Policy',
      category: 'bot_governance',
      status: contentSignalPass ? 'pass' : 'fail',
      goal: 'Publish Content-Signal preferences (search, ai-input, ai-train) via HTTP header or robots.txt.',
      resultMessage: contentSignalPass
        ? `Advertised Content-Signal: ${contentSignal}`
        : 'Content-Signal header or robots.txt directive not advertised.',
      howToImplement: 'Emit HTTP response header Content-Signal: ai-train=no, search=yes, ai-input=yes (or your organization policy).',
      agentFixPrompt: `Configure ${targetOrigin} to emit the Content-Signal HTTP header specifying ai-train, search, and ai-input preferences.`,
      resourceLinks: [{ label: 'Content Signals Framework', href: 'https://contentsignals.org/' }],
      evidence: evidence.evContentSignal,
    },
    {
      id: 'transport_csp',
      title: 'Transport & CSP Security Headers',
      category: 'bot_governance',
      status: transportCspPass ? 'pass' : 'fail',
      goal: 'Enforce HSTS, Content-Security-Policy, and X-Content-Type-Options to satisfy EU AI Act Art. 15 cybersecurity posture.',
      resultMessage: transportCspPass
        ? `HSTS: ${hsts ? 'Present' : 'Missing'}, CSP: ${csp ? 'Present' : 'Missing'}, nosniff: ${xContentTypeOptions ? 'Present' : 'Missing'}.`
        : 'Missing both Strict-Transport-Security (HSTS) and Content-Security-Policy (CSP) headers.',
      howToImplement: 'Set Strict-Transport-Security: max-age=31536000; includeSubDomains, Content-Security-Policy, and X-Content-Type-Options: nosniff.',
      agentFixPrompt: `Harden response headers on ${targetOrigin} with HSTS, CSP, and X-Content-Type-Options: nosniff.`,
      resourceLinks: [{ label: 'EU AI Act Art. 15 Cybersecurity', href: 'https://vantages.app/docs' }],
      evidence: evidence.evTransport,
    },
  ];

  const protocolsMcpChecks: ReadinessCheckItemV1[] = [
    {
      id: 'poppy_protocol',
      title: 'Personal Agent Protocol (Poppy 0.1)',
      category: 'protocols_mcp',
      status: !checkPoppy ? 'informational' : poppyFound ? 'pass' : 'fail',
      goal: 'Expose /.well-known/poppy.json with protocol_version "0.1", organization identity, and declared agent capabilities.',
      resultMessage: !checkPoppy
        ? 'Skipped by user scan configuration (poppy=0).'
        : poppyFound
          ? `Poppy manifest verified (v${poppyVersion || '0.1'}).`
          : `/.well-known/poppy.json not found or invalid JSON (HTTP ${snapshots.poppy.httpStatus || 0}).`,
      howToImplement: 'Serve /.well-known/poppy.json over HTTPS with protocol_version "0.1", organization.name, organization.domain, and web/agent/apis bindings.',
      agentFixPrompt: `Serve a valid /.well-known/poppy.json manifest at ${targetOrigin}/.well-known/poppy.json matching Poppy v0.1 schema.`,
      resourceLinks: [{ label: 'Personal Agent Protocol', href: 'https://personalagentprotocol.org/' }],
      evidence: evidence.evPoppy,
    },
    {
      id: 'agent_card',
      title: 'A2A / Agent Card',
      category: 'protocols_mcp',
      status: !checkPoppy ? 'informational' : agentJsonFound ? 'pass' : 'fail',
      goal: 'Publish /.well-known/agent.json or /.well-known/agent-card.json for Agent-to-Agent identity and capability negotiation.',
      resultMessage: !checkPoppy
        ? 'Skipped by user scan configuration (poppy=0).'
        : agentJsonFound
          ? `Agent Card verified (${agentRole || 'Agent Identity'}).`
          : 'Neither /.well-known/agent.json nor /.well-known/agent-card.json returned HTTP 200.',
      howToImplement: 'Publish JSON at /.well-known/agent-card.json declaring name, description, url, version, and supported capabilities.',
      agentFixPrompt: `Add /.well-known/agent-card.json at ${targetOrigin} describing your agent identity, endpoints, and skills.`,
      resourceLinks: [{ label: 'Agent2Agent Protocol', href: 'https://vantages.app/listings' }],
      evidence: evidence.evAgent,
    },
    {
      id: 'mcp_server_card',
      title: 'MCP Server Card',
      category: 'protocols_mcp',
      status: mcpCardPass ? 'pass' : 'fail',
      goal: 'Expose /.well-known/mcp/server-card.json so Model Context Protocol clients can discover tools and streamable-http transport.',
      resultMessage: mcpCardPass
        ? mcpAppsAudit.mcpAppsDetected
          ? `MCP Server Card + SEP-1865 CSP verified (${mcpAppsAudit.resourceCount} ui:// resources).`
          : 'MCP Server Card verified (HTTP 200 JSON).'
        : mcpCardBasePass && mcpAppsAudit.mcpAppsDetected && mcpAppsAudit.status === 'fail'
          ? `MCP Server Card failed SEP-1865 CSP/visibility scan: ${mcpAppsAudit.detectedGaps.join(', ')}.`
          : `/.well-known/mcp/server-card.json not found (HTTP ${snapshots.mcpCard.httpStatus || 0}).`,
      howToImplement: 'Serve /.well-known/mcp/server-card.json declaring serverInfo, transport URL, and available read/write MCP capabilities.',
      agentFixPrompt: `Publish /.well-known/mcp/server-card.json on ${targetOrigin} referencing your streamable-http MCP gateway endpoint.`,
      resourceLinks: [{ label: 'MCP Server Card Draft', href: 'https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2127' }],
      evidence: evidence.evMcp,
    },
    {
      id: 'agent_skills_webmcp',
      title: 'Agent Skills & WebMCP',
      category: 'protocols_mcp',
      status: skillsPass ? 'pass' : 'fail',
      goal: 'Advertise /.well-known/agent-skills/index.json or browser WebMCP (navigator.modelContext.registerTool) definitions.',
      resultMessage: skillsPass
        ? 'Agent Skills index or WebMCP registration surface detected.'
        : `No /.well-known/agent-skills/index.json or WebMCP marker detected (HTTP ${snapshots.skills.httpStatus || 0}).`,
      howToImplement: 'Publish /.well-known/agent-skills/index.json listing skill manifests or register read-only tools via navigator.modelContext.registerTool().',
      agentFixPrompt: `Expose /.well-known/agent-skills/index.json on ${targetOrigin} or register declarative WebMCP tools in the page runtime.`,
      resourceLinks: [{ label: 'Cloudflare Agent Skills RFC', href: 'https://github.com/cloudflare/agent-skills-discovery-rfc' }],
      evidence: evidence.evSkills,
    },
  ];

  const statutoryProofChecks: ReadinessCheckItemV1[] = [
    {
      id: 'eu_ai_act_art50',
      title: 'EU AI Act Art. 50 Transparency Signal',
      category: 'statutory_proof',
      status: art50Pass ? 'pass' : 'fail',
      goal: 'Provide machine-readable AI interaction and provenance disclosures aligned with EU AI Act Article 50 transparency duties.',
      resultMessage: art50Pass
        ? 'Machine-readable AI disclosure signals (/llms.txt, Poppy, Agent Card, or transparency header) observed.'
        : 'No machine-readable AI provenance or transparency disclosure signal observed on endpoint.',
      howToImplement: 'Serve /.well-known/poppy.json, /llms.txt, or X-VOS-Transparency headers explicitly identifying AI system role and operator identity.',
      agentFixPrompt: `Add EU AI Act Art. 50 machine-readable AI disclosure headers and /llms.txt metadata to ${targetOrigin}.`,
      resourceLinks: [{ label: 'EU AI Act Art. 50 Guide', href: 'https://vantages.app/docs' }],
      evidence: evidence.evArt50,
    },
    {
      id: 'rfc8785_observation',
      title: 'RFC 8785 Observation Receipt',
      category: 'statutory_proof',
      status: receiptPass ? 'pass' : 'fail',
      goal: 'Anchor all observed HTTP probes into a deterministic RFC 8785 JCS SHA-256 observation digest for tamper-evident verification.',
      resultMessage: receiptPass
        ? `Observation anchored cleanly (SHA-256: ${observationReceiptHash.slice(0, 24)}...).`
        : 'Cannot issue observation receipt because target endpoint was unreachable or blocked.',
      howToImplement: 'Export the signed RFC 8785 preflight receipt JSON and verify consistency on https://vantages.app/governance.',
      agentFixPrompt: `Ensure ${targetOrigin} responds over HTTPS 2xx so VOS Acta Radar can compute a deterministic RFC 8785 preflight digest.`,
      resourceLinks: [{ label: 'RFC 8785 JCS Standard', href: 'https://www.rfc-editor.org/rfc/rfc8785' }],
      evidence: evidence.evReceipt,
    },
    {
      id: 'eu_ai_act_art14_boundary',
      title: 'EU AI Act Art. 14 / Annex III Boundary',
      category: 'statutory_proof',
      status: hasActiveSeal ? 'pass' : 'not_checked',
      goal: 'Verify internal Annex III risk controls, Article 14 human-in-the-loop oversight hooks, and zero-leakage policies.',
      resultMessage: hasActiveSeal
        ? 'SEALED: Active PQC Notarial Seal and Article 14 human oversight dossier verified in VOS D1 Registry.'
        : 'NOT_CHECKED: Internal Art. 14 human oversight and Annex III controls cannot be verified from external HTTP probes alone. Requires 48h AIActs Evidence Review or Cookbook Remix.',
      howToImplement: 'Dispatch a free Cookbook Remix (/bot) to wire Article 14 human oversight hooks or request the 48h AIActs Evidence Review (EUR 850) to issue an enforceable PQC Seal.',
      agentFixPrompt: 'Run /acta audit @governances on your repository to bind EU AI Act Art. 14 human oversight hooks and generate an RFC 8785 Evidence Package.',
      resourceLinks: [
        { label: '48h Evidence Review (EUR 850)', href: '/evidence-review' },
        { label: 'Free Cookbook Remix', href: '/bot' },
      ],
      evidence: evidence.evArt14,
    },
  ];

  return { discoverabilityChecks, contentChecks, botGovernanceChecks, protocolsMcpChecks, statutoryProofChecks };
}
