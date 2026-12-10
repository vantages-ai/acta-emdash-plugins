/**
 * Verified Async Multi-Page Crawl (R2/F5 Clean-Room), Tenant Watchlist & BYO Engine 2
 * Cloudflare URL Scanner v2 Client for `@vantages/acta-radar` v1.9.1.
 * Zero GPL Wappalyzer code, zero page-body persistence, pure 7-bit ASCII, < 360 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import { computeRfc8785ObservationHash } from './vendor/readiness-report-builder.js';
import {
  evaluateAgentReadinessRatings,
  mintOpaqueScanId,
  normalizeRadarVisibility,
  resolvePlanTierForRole,
} from './vendor/agent-readiness-ratings.js';
import {
  ACTA_SCAN_USER_AGENT,
  createReceiptAwareFetch,
  type RedirectHopRecord,
} from './radar-engine.js';
import { verifyDomainOwnership } from './scan-ownership.js';
import {
  canActorViewScan,
  checkQuotaAndHostRateLimit,
  checkRobotsAllowed,
  normalizeScanUrlNoPii,
  RECEIPT_RETENTION_DAYS,
  REPORT_RETENTION_DAYS,
  resolveActorIdentity,
  resolveActorRoleLevel,
  resolveActorTenantId,
} from './scan-retention.js';

export const MAX_VERIFIED_CRAWL_PAGES = 8;
export const CRAWL_PAGES_PER_BATCH = 3;
export const MAX_WATCHLIST_DOMAINS_PER_TENANT = 10;

export interface VerifiedCrawlJob {
  readonly scanId: string;
  readonly tenantId: string;
  readonly actorId: string;
  readonly targetHost: string;
  readonly origin: string;
  readonly visibility: 'private' | 'unlisted' | 'public';
  readonly ownershipMethod: 'well_known' | 'doh_txt';
  readonly queue: string[];
  readonly visited: string[];
  readonly pages: Array<{ url: string; status: number; hsts: boolean; csp: boolean; titleMatched: boolean }>;
  readonly techStack: string[];
  readonly hops: RedirectHopRecord[];
  readonly notChecked: string[];
  readonly status: 'running' | 'completed';
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function detectCleanRoomTechStack(headers: Headers, htmlSnippet: string): string[] {
  const detected = new Set<string>();
  const server = String(headers.get('server') || '').toLowerCase();
  const poweredBy = String(headers.get('x-powered-by') || '').toLowerCase();
  if (server.includes('cloudflare') || headers.has('cf-ray')) detected.add('Cloudflare');
  if (server.includes('nginx')) detected.add('Nginx');
  if (server.includes('vercel') || headers.has('x-vercel-id')) detected.add('Vercel');
  if (server.includes('netlify') || headers.has('x-nf-request-id')) detected.add('Netlify');
  if (headers.has('strict-transport-security')) detected.add('HSTS');
  if (headers.has('content-security-policy')) detected.add('CSP');
  if (poweredBy.includes('next.js') || /_next\/static\//i.test(htmlSnippet)) detected.add('Next.js');
  if (/__astro|astro-island|generator["'][^>]*Astro/i.test(htmlSnippet)) detected.add('Astro');
  if (/emdash|_emdash\//i.test(htmlSnippet)) detected.add('EmDash CMS');
  if (/wp-content\/|wp-includes\/|generator["'][^>]*WordPress/i.test(htmlSnippet)) detected.add('WordPress');
  if (/modelContext|data-vos-webmcp-bootstrap|\btoolname=/i.test(htmlSnippet)) detected.add('WebMCP');
  if (/\/cdn-cgi\/zaraz\/|zaraz\.consent/i.test(htmlSnippet)) detected.add('Cloudflare Zaraz');
  if (/static\.cloudflareinsights\.com/i.test(htmlSnippet)) detected.add('Cloudflare RUM');
  return Array.from(detected).sort();
}

function extractSameOriginLinks(htmlSnippet: string, baseUrl: string, origin: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const hrefRe = /<a\b[^>]*href=["']([^"'#>\s]+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRe.exec(htmlSnippet)) !== null && out.length < 16) {
    try {
      const resolved = new URL(match[1], baseUrl);
      if (resolved.origin !== origin) continue;
      if (/\.(png|jpe?g|gif|webp|svg|ico|css|js|pdf|zip)$/i.test(resolved.pathname)) continue;
      const clean = `${resolved.origin}${resolved.pathname || '/'}`;
      if (!seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    } catch {
      // skip malformed href
    }
  }
  return out;
}

async function persistRadarFinding(ctx: any, scanId: string, record: any): Promise<void> {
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

export async function startOrAdvanceVerifiedCrawl(params: {
  ctx: any;
  actor: any;
  rawUrl?: unknown;
  visibility?: unknown;
  scanId?: string;
  nowMs?: number;
}): Promise<{ ok: boolean; status?: 'running' | 'completed'; progress?: string; job?: VerifiedCrawlJob; record?: any; error?: string; ownership?: any }> {
  const { ctx, actor, rawUrl, visibility, scanId: resumeId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const tenantId = resolveActorTenantId(actor);
  const actorId = resolveActorIdentity(actor) || 'steward';

  if (!ctx?.kv || typeof ctx.kv.get !== 'function' || typeof ctx.kv.set !== 'function') {
    return { ok: false, error: 'KV_CAPABILITY_REQUIRED_FOR_ASYNC_CRAWL' };
  }
  const rawFetch = ctx?.http?.fetch;
  if (typeof rawFetch !== 'function') {
    return { ok: false, error: 'HTTP_CAPABILITY_UNAVAILABLE: network:request:unrestricted required.' };
  }

  const isPlatformAdmin = Boolean(actor?.isPlatformAdmin) || resolveActorRoleLevel(actor) >= 50;
  let job: VerifiedCrawlJob | null = null;
  if (resumeId) {
    const existing = await ctx.kv.get(`scan_job:${resumeId}`).catch(() => null);
    if (!existing || typeof existing !== 'object') {
      return { ok: false, error: 'CRAWL_JOB_NOT_FOUND' };
    }
    if (!canActorViewScan(existing, actor, isPlatformAdmin)) {
      return { ok: false, error: 'CROSS_TENANT_OR_PRIVATE_CRAWL_FORBIDDEN' };
    }
    job = existing as VerifiedCrawlJob;
  } else {
    const norm = normalizeScanUrlNoPii(rawUrl);
    if (!norm.ok) return { ok: false, error: norm.error || 'INVALID_URL' };
    const planTier = resolvePlanTierForRole(resolveActorRoleLevel(actor));
    const quotaRes = await checkQuotaAndHostRateLimit(ctx, tenantId, planTier, norm.targetHost, nowMs);
    if (!quotaRes.allowed) {
      return { ok: false, error: quotaRes.reason || 'QUOTA_EXCEEDED' };
    }
    const own = await verifyDomainOwnership({ ctx, tenantId, rawDomainOrUrl: norm.targetHost, nowMs });
    if (!own.verified || !own.method) {
      return {
        ok: false,
        error: `DOMAIN_OWNERSHIP_REQUIRED: ${own.instructions}`,
        ownership: own,
      };
    }
    const hops: RedirectHopRecord[] = [];
    const notChecked = new Set<string>();
    const wrappedForRobots = createReceiptAwareFetch(rawFetch.bind(ctx.http), hops, notChecked);
    const robots = await checkRobotsAllowed(wrappedForRobots, norm.origin, ACTA_SCAN_USER_AGENT);
    if (!robots.allowed) {
      return { ok: false, error: `ROBOTS_DISALLOWED: ${norm.origin}/robots.txt disallows crawling.` };
    }
    if (robots.notCheckedReason) notChecked.add(robots.notCheckedReason);

    const newScanId = mintOpaqueScanId();
    const normalizedVis = normalizeRadarVisibility(visibility ?? 'private');
    job = {
      scanId: newScanId,
      tenantId,
      actorId,
      targetHost: norm.targetHost,
      origin: norm.origin,
      visibility: normalizedVis,
      ownershipMethod: own.method,
      queue: [norm.normalizedUrl, `${norm.origin}/llms.txt`, `${norm.origin}/.well-known/agent.json`].filter(
        (v, idx, arr) => arr.indexOf(v) === idx,
      ),
      visited: [],
      pages: [],
      techStack: [],
      hops,
      notChecked: Array.from(notChecked),
      status: 'running',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const queue = [...job.queue];
  const visited = [...job.visited];
  const pages = [...job.pages];
  const techSet = new Set<string>(job.techStack || []);
  const hops = [...job.hops];
  const notChecked = new Set<string>(job.notChecked || []);
  const wrappedFetch = createReceiptAwareFetch(rawFetch.bind(ctx.http), hops, notChecked);

  let batchCount = 0;
  let lastLlmsFound = false;
  let lastAgentFound = false;
  while (batchCount < CRAWL_PAGES_PER_BATCH && visited.length < MAX_VERIFIED_CRAWL_PAGES && queue.length > 0) {
    const nextUrl = queue.shift()!;
    if (visited.includes(nextUrl)) continue;
    visited.push(nextUrl);
    batchCount += 1;

    let pageTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const res = await Promise.race([
        wrappedFetch(nextUrl, { method: 'GET', headers: { Accept: 'text/html,text/plain,application/json' } }),
        new Promise<never>((_, rej) => {
          pageTimer = setTimeout(() => rej(new Error('CRAWL_PAGE_TIMEOUT_3500MS')), 3500);
        }),
      ]);
      const bodyHead = (await res.text().catch(() => '')).slice(0, 16384);
      const hsts = res.headers.has('strict-transport-security');
      const csp = res.headers.has('content-security-policy');
      pages.push({
        url: nextUrl,
        status: res.status,
        hsts,
        csp,
        titleMatched: /<title>[^<]+<\/title>/i.test(bodyHead),
      });
      for (const tech of detectCleanRoomTechStack(res.headers, bodyHead)) {
        techSet.add(tech);
      }
      if (nextUrl.endsWith('/llms.txt') && res.ok) {
        techSet.add('llms.txt');
        lastLlmsFound = true;
      }
      if (nextUrl.endsWith('/agent.json') && res.ok) {
        techSet.add('agent.json');
        lastAgentFound = true;
      }
      const ctype = String(res.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('html')) {
        for (const link of extractSameOriginLinks(bodyHead, nextUrl, job.origin)) {
          if (!visited.includes(link) && !queue.includes(link)) queue.push(link);
        }
      }
    } catch {
      notChecked.add('crawl_page_unreachable');
    } finally {
      if (pageTimer !== undefined) clearTimeout(pageTimer);
    }
  }

  const completed = visited.length >= MAX_VERIFIED_CRAWL_PAGES || queue.length === 0;
  const updatedJob: VerifiedCrawlJob = {
    ...job,
    queue,
    visited,
    pages,
    techStack: Array.from(techSet).sort(),
    hops,
    notChecked: Array.from(notChecked).sort(),
    status: completed ? 'completed' : 'running',
    updatedAt: nowIso,
  };
  await ctx.kv.set(`scan_job:${updatedJob.scanId}`, updatedJob);

  if (!completed) {
    return {
      ok: true,
      status: 'running',
      progress: `${visited.length}/${MAX_VERIFIED_CRAWL_PAGES}`,
      job: updatedJob,
    };
  }

  const rootOk = pages.some((p) => p.status >= 200 && p.status < 400);
  const anyHsts = pages.some((p) => p.hsts);
  const anyCsp = pages.some((p) => p.csp);
  const synthProbe: any = {
    target: { normalizedUrl: visited[0] || job.origin, targetHost: job.targetHost, origin: job.origin },
    userAgentUsed: ACTA_SCAN_USER_AGENT,
    probedAtIso: nowIso,
    reachable: rootOk,
    httpStatus: pages[0]?.status || 0,
    headers: { hsts: anyHsts, csp: anyCsp, xContentTypeOptions: true, contentSignal: null, llmsGenerator: null },
    poppyFound: false,
    agentJsonFound: lastAgentFound,
    llmsTxtFound: lastLlmsFound || techSet.has('llms.txt'),
    discoveredCapabilities: [],
    detectedGaps: [],
    readinessReport: {
      schemaVersion: 'vos_agent_governance_readiness.v1',
      overallScore: rootOk ? Math.min(100, 40 + (anyHsts ? 15 : 0) + (anyCsp ? 15 : 0) + (lastLlmsFound ? 15 : 0) + (lastAgentFound ? 15 : 0)) : 0,
      level: rootOk && anyHsts && anyCsp ? 3 : rootOk ? 2 : 0,
      levelLabel: rootOk ? 'Level 2 (Verified Crawl)' : 'Level 0',
      categories: [],
    },
  };
  const evaluated = evaluateAgentReadinessRatings(synthProbe);
  const receiptBody = {
    schemaVersion: 'vos_radar_report.v1' as const,
    scanId: updatedJob.scanId,
    scanMode: 'verified_crawl',
    tenantId: updatedJob.tenantId,
    actorId: updatedJob.actorId,
    visibility: updatedJob.visibility,
    normalizedUrl: visited[0] || `${updatedJob.origin}/`,
    targetHost: updatedJob.targetHost,
    ownershipMethod: updatedJob.ownershipMethod,
    pagesScanned: visited.length,
    pages,
    techStack: updatedJob.techStack,
    verdict: evaluated.verdict,
    signals: evaluated.signals,
    ratings: evaluated.ratings,
    topFixes: evaluated.topFixes,
    hops: updatedJob.hops,
    notChecked: updatedJob.notChecked,
    createdAt: updatedJob.createdAt,
  };
  const observationHash = await computeRfc8785ObservationHash(receiptBody);
  const fullRecord = {
    ...receiptBody,
    observationHash,
    rfc8785Sha256: observationHash,
    deltaSummary: [`Verified ${visited.length}-page crawl`],
    reportExpiresAt: new Date(nowMs + REPORT_RETENTION_DAYS * 86_400_000).toISOString(),
    receiptExpiresAt: new Date(nowMs + RECEIPT_RETENTION_DAYS * 86_400_000).toISOString(),
    reportPurged: false,
    markdownReport: `# Acta Verified Crawl Receipt (${updatedJob.scanId})\n- Host: ${updatedJob.targetHost}\n- Ownership: ${updatedJob.ownershipMethod}\n- Pages scanned: ${visited.length}/8\n- Tech stack: ${updatedJob.techStack.join(', ') || 'none'}\n- RFC 8785 Hash: ${observationHash}`,
  };
  await persistRadarFinding(ctx, updatedJob.scanId, fullRecord);
  return { ok: true, status: 'completed', progress: `${visited.length}/8`, job: updatedJob, record: fullRecord };
}

export async function manageWatchlist(params: {
  ctx: any;
  tenantId: string;
  action: 'list' | 'add' | 'remove';
  rawDomain?: string;
}): Promise<{ ok: boolean; domains: any[]; error?: string; added?: any }> {
  const { ctx, tenantId, action, rawDomain } = params;
  const col = ctx?.storage?.radar_watchlists;
  const listRes = col && typeof col.query === 'function' ? await col.query({ limit: 50 }).catch(() => ({ items: [] })) : { items: [] };
  const allRows = (Array.isArray(listRes?.items) ? listRes.items : []).map((r: any) => (r?.data ? { ...r.data, _id: r.id } : r));
  const tenantRows = allRows.filter((r: any) => String(r?.tenantId || '') === tenantId);

  if (action === 'list') return { ok: true, domains: tenantRows };

  const cleanDomain = String(rawDomain || '').replace(/^https?:\/\//i, '').split('/')[0].trim().toLowerCase();
  if (!cleanDomain) return { ok: false, domains: tenantRows, error: 'DOMAIN_REQUIRED' };
  const docId = `${tenantId}:${cleanDomain}`;

  if (action === 'remove') {
    if (col && typeof col.delete === 'function') await col.delete(docId).catch(() => {});
    return { ok: true, domains: tenantRows.filter((r: any) => r.domain !== cleanDomain) };
  }

  const alreadyExists = tenantRows.some((r: any) => r.domain === cleanDomain);
  if (!alreadyExists && tenantRows.length >= MAX_WATCHLIST_DOMAINS_PER_TENANT) {
    return { ok: false, domains: tenantRows, error: `WATCHLIST_LIMIT_REACHED: Max ${MAX_WATCHLIST_DOMAINS_PER_TENANT} verified domains per tenant.` };
  }
  const own = await verifyDomainOwnership({ ctx, tenantId, rawDomainOrUrl: cleanDomain });
  if (!own.verified) {
    return { ok: false, domains: tenantRows, error: `DOMAIN_OWNERSHIP_REQUIRED: ${own.instructions}` };
  }
  const entry = {
    tenantId,
    domain: cleanDomain,
    ownershipMethod: own.method,
    addedAt: new Date().toISOString(),
  };
  if (col && typeof col.set === 'function') await col.set(docId, entry);
  const nextDomains = alreadyExists ? tenantRows.map((r: any) => (r.domain === cleanDomain ? entry : r)) : [entry, ...tenantRows];
  return { ok: true, domains: nextDomains, added: entry };
}

export async function runCloudflareUrlScannerV2(params: {
  ctx: any;
  actor: any;
  rawUrl: unknown;
  visibility?: unknown;
}): Promise<{ ok: boolean; cfScanUuid?: string; visibility?: string; error?: string }> {
  const { ctx, actor, rawUrl, visibility } = params;
  const vis = String(visibility ?? 'unlisted').trim().toLowerCase();
  if (vis === 'private') {
    return { ok: false, error: 'ENGINE2_PRIVATE_BLOCKED: Cloudflare URL Scanner v2 is disabled for Private scans (F10).' };
  }
  const norm = normalizeScanUrlNoPii(rawUrl);
  if (!norm.ok) return { ok: false, error: norm.error || 'INVALID_URL' };

  const accountId = String((await ctx?.settings?.get?.('cloudflareAccountId').catch(() => '')) || '').trim();
  const apiToken = String((await ctx?.settings?.get?.('cloudflareApiToken').catch(() => '')) || '').trim();
  const allowPublic = Boolean(await ctx?.settings?.get?.('allowPublicCfScans').catch(() => false));
  if (!accountId || !apiToken) {
    return { ok: false, error: 'ENGINE2_NOT_CONFIGURED: Configure cloudflareAccountId and cloudflareApiToken in Acta Radar settings.' };
  }
  if (vis === 'public') {
    if (!allowPublic) {
      return { ok: false, error: 'ENGINE2_PUBLIC_OPT_IN_REQUIRED: Enable allowPublicCfScans in settings to submit Public scans.' };
    }
    const own = await verifyDomainOwnership({ ctx, tenantId: resolveActorTenantId(actor), rawDomainOrUrl: norm.targetHost });
    if (!own.verified) {
      return { ok: false, error: `ENGINE2_PUBLIC_OWNERSHIP_REQUIRED: ${own.instructions}` };
    }
  }
  const rawFetch = ctx?.http?.fetch;
  if (typeof rawFetch !== 'function') return { ok: false, error: 'HTTP_CAPABILITY_UNAVAILABLE' };

  const cfVis = vis === 'public' ? 'Public' : 'Unlisted';
  const res = await rawFetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/urlscanner/v2/scan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: norm.normalizedUrl, visibility: cfVis }),
  });
  const payload: any = await res.json().catch(() => ({}));
  const cfScanUuid = String(payload?.uuid || payload?.result?.uuid || '');
  if (!res.ok || !cfScanUuid) {
    return { ok: false, error: `ENGINE2_CF_ERROR_${res.status}: ${payload?.errors?.[0]?.message || 'Scan submission rejected'}` };
  }
  return { ok: true, cfScanUuid, visibility: cfVis.toLowerCase() };
}

export async function pollCloudflareUrlScannerV2(params: {
  ctx: any;
  cfScanUuid: string;
}): Promise<{ ok: boolean; status?: string; wappa?: string[]; asn?: string | null; country?: string | null; radarRank?: number | null; error?: string }> {
  const { ctx, cfScanUuid } = params;
  const accountId = String((await ctx?.settings?.get?.('cloudflareAccountId').catch(() => '')) || '').trim();
  const apiToken = String((await ctx?.settings?.get?.('cloudflareApiToken').catch(() => '')) || '').trim();
  if (!accountId || !apiToken || typeof ctx?.http?.fetch !== 'function') {
    return { ok: false, error: 'ENGINE2_NOT_CONFIGURED' };
  }
  const res = await ctx.http.fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/urlscanner/v2/result/${encodeURIComponent(cfScanUuid)}`,
    { method: 'GET', headers: { Authorization: `Bearer ${apiToken}` } },
  );
  if (res.status === 404) return { ok: true, status: 'pending' };
  if (!res.ok) return { ok: false, error: `ENGINE2_POLL_ERROR_${res.status}` };
  const data: any = await res.json().catch(() => ({}));
  const wappaRaw = Array.isArray(data?.meta?.processors?.wappa?.data) ? data.meta.processors.wappa.data : [];
  const wappa = wappaRaw.map((w: any) => String(w?.app || '')).filter(Boolean).slice(0, 20);
  return {
    ok: true,
    status: 'finished',
    wappa,
    asn: data?.page?.asn ? String(data.page.asn) : null,
    country: data?.page?.country ? String(data.page.country) : null,
    radarRank: typeof data?.meta?.processors?.radarRank?.data?.[0]?.rank === 'number' ? data.meta.processors.radarRank.data[0].rank : null,
  };
}
