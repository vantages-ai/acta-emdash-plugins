/**
 * Domain Ownership Verification for Acta Radar v1.9.1 (F15 / D2)
 * Supports two independent non-recursive proofs:
 *   (a) HTTPS GET https://<domain>/.well-known/acta-scan.txt
 *   (b) DNS-over-HTTPS TXT _acta-scan.<domain> via cloudflare-dns.com/dns-query
 * Results are cached in ctx.kv for 24h; negative checks are never permanently cached.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 200 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import { sanitizeAndValidateScanTarget } from './vendor/endpoint-radar-scanner.js';
import { createReceiptAwareFetch, type RedirectHopRecord } from './radar-engine.js';

export const OWNERSHIP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const OWNERSHIP_PROBE_TIMEOUT_MS = 3000;

export interface OwnershipVerificationResult {
  readonly verified: boolean;
  readonly domain: string;
  readonly token: string;
  readonly method: 'well_known' | 'doh_txt' | null;
  readonly cached: boolean;
  readonly verifiedAt: string | null;
  readonly instructions: string;
}

export async function computeTenantOwnershipToken(tenantId: string): Promise<string> {
  const cleanTenant = String(tenantId || 'default-tenant').trim() || 'default-tenant';
  const bytes = new TextEncoder().encode(`vos:acta-scan-ownership:v1:${cleanTenant}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `acta-scan-verify=${hex.slice(0, 24)}`;
}

async function fetchWithShortTimeout(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
): Promise<Response | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetchImpl(url, { method: 'GET', headers, redirect: 'manual' } as RequestInit),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error('OWNERSHIP_PROBE_TIMEOUT')), OWNERSHIP_PROBE_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function buildOwnershipInstructions(domain: string, token: string): string {
  return `Publish "${token}" at https://${domain}/.well-known/acta-scan.txt OR TXT record _acta-scan.${domain}`;
}

export async function verifyDomainOwnership(params: {
  ctx: any;
  tenantId: string;
  rawDomainOrUrl: string;
  nowMs?: number;
  skipCache?: boolean;
}): Promise<OwnershipVerificationResult> {
  const { ctx, tenantId, rawDomainOrUrl, skipCache = false } = params;
  const nowMs = params.nowMs ?? Date.now();
  const normalizedInput = /^https?:\/\//i.test(rawDomainOrUrl.trim())
    ? rawDomainOrUrl.trim()
    : `https://${rawDomainOrUrl.trim()}`;
  const target = sanitizeAndValidateScanTarget(normalizedInput);
  const domain = target.targetHost.toLowerCase();
  const token = await computeTenantOwnershipToken(tenantId);

  if (!domain || target.ssrfBlocked || target.validationError) {
    return {
      verified: false,
      domain: domain || String(rawDomainOrUrl || '').slice(0, 80),
      token,
      method: null,
      cached: false,
      verifiedAt: null,
      instructions: `Invalid or SSRF-blocked domain (${target.validationError || domain}).`,
    };
  }

  const cacheKey = `ownership:${tenantId}:${domain}`;
  if (!skipCache && ctx?.kv && typeof ctx.kv.get === 'function') {
    const cachedRaw = await ctx.kv.get(cacheKey).catch(() => null);
    if (cachedRaw && typeof cachedRaw === 'object' && cachedRaw.verified && cachedRaw.token === token) {
      const expMs = Date.parse(String(cachedRaw.expiresAt || '')) || 0;
      if (expMs > nowMs) {
        return {
          verified: true,
          domain,
          token,
          method: cachedRaw.method === 'doh_txt' ? 'doh_txt' : 'well_known',
          cached: true,
          verifiedAt: String(cachedRaw.verifiedAt || ''),
          instructions: buildOwnershipInstructions(domain, token),
        };
      }
    }
  }

  const rawFetch = ctx?.http?.fetch;
  if (typeof rawFetch !== 'function') {
    return {
      verified: false,
      domain,
      token,
      method: null,
      cached: false,
      verifiedAt: null,
      instructions: 'HTTP capability unavailable (network:request:unrestricted required).',
    };
  }

  const hops: RedirectHopRecord[] = [];
  const notChecked = new Set<string>();
  let aborted = false;
  const safeFetch = createReceiptAwareFetch(rawFetch.bind(ctx.http), hops, notChecked, () => {
    aborted = true;
  });

  let matchedMethod: 'well_known' | 'doh_txt' | null = null;
  const wellKnownUrl = `https://${domain}/.well-known/acta-scan.txt`;
  const wkRes = await fetchWithShortTimeout(safeFetch, wellKnownUrl, { Accept: 'text/plain' });
  if (!aborted && wkRes && wkRes.ok) {
    const text = (await wkRes.text().catch(() => '')).slice(0, 16384);
    if (text.includes(token)) {
      matchedMethod = 'well_known';
    }
  }

  if (!matchedMethod) {
    const dohUrl = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_acta-scan.${domain}`)}&type=TXT`;
    const dohRes = await fetchWithShortTimeout(rawFetch.bind(ctx.http), dohUrl, {
      Accept: 'application/dns-json',
    });
    if (dohRes && dohRes.ok) {
      const dnsJson: any = await dohRes.json().catch(() => null);
      const answers = Array.isArray(dnsJson?.Answer) ? dnsJson.Answer : [];
      for (const ans of answers) {
        const cleanData = String(ans?.data || '').replace(/^"|"$/g, '').replace(/"\s*"/g, '');
        if (cleanData.includes(token)) {
          matchedMethod = 'doh_txt';
          break;
        }
      }
    }
  }

  if (matchedMethod) {
    const verifiedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + OWNERSHIP_CACHE_TTL_MS).toISOString();
    if (ctx?.kv && typeof ctx.kv.set === 'function') {
      await ctx.kv.set(cacheKey, {
        verified: true,
        method: matchedMethod,
        token,
        verifiedAt,
        expiresAt,
      }).catch(() => {});
    }
    return {
      verified: true,
      domain,
      token,
      method: matchedMethod,
      cached: false,
      verifiedAt,
      instructions: buildOwnershipInstructions(domain, token),
    };
  }

  return {
    verified: false,
    domain,
    token,
    method: null,
    cached: false,
    verifiedAt: null,
    instructions: buildOwnershipInstructions(domain, token),
  };
}
