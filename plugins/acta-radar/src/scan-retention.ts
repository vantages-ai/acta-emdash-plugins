/**
 * Retention, Privacy Minimization, Quota & Robots Politeness for Acta Radar v1.9.0
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 250 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import { PLAN_SCAN_QUOTAS, type RadarPlanTier } from './vendor/agent-readiness-ratings.js';

export const REPORT_RETENTION_DAYS = 90;
export const RECEIPT_RETENTION_DAYS = 395; // ~13 months
export const HOST_RATE_LIMIT_MAX = 5;
export const HOST_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export interface NormalizedTargetResult {
  readonly ok: boolean;
  readonly normalizedUrl: string;
  readonly targetHost: string;
  readonly origin: string;
  readonly error: string | null;
}

export function normalizeScanUrlNoPii(rawUrl: unknown): NormalizedTargetResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, normalizedUrl: '', targetHost: '', origin: '', error: 'URL is required.' };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, normalizedUrl: '', targetHost: '', origin: '', error: 'Invalid URL syntax.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, normalizedUrl: '', targetHost: '', origin: '', error: 'Only http and https schemes are supported.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, normalizedUrl: '', targetHost: '', origin: '', error: 'URL credentials are not allowed.' };
  }
  // Strip query string and fragment to enforce PII/secret minimization (D7)
  parsed.search = '';
  parsed.hash = '';
  const targetHost = parsed.hostname.toLowerCase();
  const origin = `${parsed.protocol}//${parsed.host.toLowerCase()}`;
  const pathPart = parsed.pathname && parsed.pathname !== '' ? parsed.pathname : '/';
  return {
    ok: true,
    normalizedUrl: `${origin}${pathPart}`,
    targetHost,
    origin,
    error: null,
  };
}

export function resolveActorRoleLevel(actor: any): number {
  const rawRole = String(actor?.role ?? '').trim().toLowerCase();
  const roleFromName =
    rawRole === 'admin' ? 50
      : rawRole === 'editor' ? 40
        : rawRole === 'author' ? 30
          : rawRole === 'contributor' ? 20
            : rawRole === 'subscriber' ? 10
              : null;
  const roleFromNum = typeof actor?.role === 'number' ? actor.role : /^\d+$/.test(rawRole) ? Number(rawRole) : null;
  return Number(actor?.roleLevel ?? roleFromNum ?? roleFromName ?? 0);
}

export function resolveActorIdentity(actor: any): string {
  return String(actor?.id || actor?.email || actor?.sub || '').trim().toLowerCase();
}

export function resolveActorTenantId(actor: any): string {
  return String(actor?.tenantId || 'default-tenant').trim();
}

export function canActorViewScan(record: any, actor: any, isPlatformAdmin: boolean): boolean {
  if (!record || typeof record !== 'object') return false;
  if (isPlatformAdmin) return true;
  const vis = String(record.visibility || 'unlisted').toLowerCase();
  const actorTenantId = resolveActorTenantId(actor);
  const recTenantId = String(record.tenantId || '').trim();
  if (!recTenantId || !actorTenantId || recTenantId !== actorTenantId) {
    return false;
  }
  if (vis === 'private') {
    const roleLevel = resolveActorRoleLevel(actor);
    if (roleLevel >= 50) return true;
    const ownerId = String(record.actorId || '').trim().toLowerCase();
    // Legacy pre-1.9.0 records without actorId remain tenant-scoped; v1.9.0+ records bind strictly to actorId + Steward
    if (!ownerId) return true;
    const actorId = resolveActorIdentity(actor);
    return Boolean(actorId && actorId === ownerId);
  }
  return true;
}

export async function checkQuotaAndHostRateLimit(
  ctx: any,
  tenantId: string,
  planTier: RadarPlanTier,
  targetHost: string,
  nowMs = Date.now(),
): Promise<{ allowed: boolean; reason: string | null }> {
  const kv = ctx?.kv;
  if (!kv || typeof kv.get !== 'function' || typeof kv.set !== 'function') {
    return { allowed: true, reason: null };
  }
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const quotaKey = `radar_quota:${tenantId || 'anon'}:${dayKey}`;
  const quotaCap = PLAN_SCAN_QUOTAS[planTier]?.dailyScans ?? PLAN_SCAN_QUOTAS.starter.dailyScans;
  const currentQuota = Number((await kv.get(quotaKey).catch(() => 0)) || 0);
  if (currentQuota >= quotaCap) {
    return { allowed: false, reason: `DAILY_QUOTA_EXCEEDED (${currentQuota}/${quotaCap})` };
  }
  const hostKey = `radar_host:${tenantId || 'anon'}:${targetHost}`;
  const rawHostState = await kv.get(hostKey).catch(() => null);
  const hostState =
    rawHostState && typeof rawHostState === 'object' && nowMs - Number(rawHostState.windowStart || 0) < HOST_RATE_LIMIT_WINDOW_MS
      ? { windowStart: Number(rawHostState.windowStart), count: Number(rawHostState.count || 0) }
      : { windowStart: nowMs, count: 0 };
  if (hostState.count >= HOST_RATE_LIMIT_MAX) {
    return { allowed: false, reason: `HOST_RATE_LIMIT_EXCEEDED (max ${HOST_RATE_LIMIT_MAX} per 10m for ${targetHost})` };
  }
  await kv.set(quotaKey, currentQuota + 1).catch(() => {});
  await kv.set(hostKey, { windowStart: hostState.windowStart, count: hostState.count + 1 }).catch(() => {});
  return { allowed: true, reason: null };
}

export function isRobotsRootDisallowed(robotsTxt: string): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let currentAgents: string[] = [];
  const rules: Record<string, { disallowRoot: boolean; allowRoot: boolean }> = {};
  for (const rawLine of lines) {
    const clean = rawLine.replace(/#.*$/, '').trim();
    if (!clean) {
      currentAgents = [];
      continue;
    }
    const colon = clean.indexOf(':');
    if (colon <= 0) continue;
    const key = clean.slice(0, colon).trim().toLowerCase();
    const val = clean.slice(colon + 1).trim();
    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      currentAgents.push(ua);
      if (!rules[ua]) rules[ua] = { disallowRoot: false, allowRoot: false };
    } else if (key === 'disallow' && val === '/') {
      for (const ua of currentAgents) {
        rules[ua] = rules[ua] || { disallowRoot: false, allowRoot: false };
        rules[ua].disallowRoot = true;
      }
    } else if (key === 'allow' && val === '/') {
      for (const ua of currentAgents) {
        rules[ua] = rules[ua] || { disallowRoot: false, allowRoot: false };
        rules[ua].allowRoot = true;
      }
    }
  }
  const specific = rules.actascan || rules['actascan/1.9'];
  if (specific) {
    return specific.disallowRoot && !specific.allowRoot;
  }
  const wild = rules['*'];
  return Boolean(wild && wild.disallowRoot && !wild.allowRoot);
}

export async function checkRobotsAllowed(
  fetchImpl: typeof fetch,
  origin: string,
  userAgent: string,
): Promise<{ allowed: boolean; notCheckedReason: string | null }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      fetchImpl(`${origin}/robots.txt`, {
        method: 'GET',
        headers: { 'User-Agent': userAgent, Accept: 'text/plain' },
        redirect: 'manual',
      } as RequestInit),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error('ROBOTS_TIMEOUT')), 2000);
      }),
    ]);
    if (res.status === 404 || res.status === 410) {
      return { allowed: true, notCheckedReason: null };
    }
    if (!res.ok) {
      return { allowed: true, notCheckedReason: 'robots_txt_unreachable' };
    }
    const text = (await res.text()).slice(0, 65536);
    if (isRobotsRootDisallowed(text)) {
      return { allowed: false, notCheckedReason: 'blocked_by_robots_txt' };
    }
    return { allowed: true, notCheckedReason: null };
  } catch {
    return { allowed: true, notCheckedReason: 'robots_txt_unreachable' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function purgeExpiredScans(ctx: any, nowMs = Date.now()): Promise<{ purgedReports: number; deletedReceipts: number }> {
  const col = ctx?.storage?.radar_findings;
  if (!col || typeof col.query !== 'function') {
    return { purgedReports: 0, deletedReceipts: 0 };
  }
  let purgedReports = 0;
  let deletedReceipts = 0;
  let cursor: string | undefined;
  for (let page = 0; page < 5; page++) {
    const res = await col.query(cursor ? { limit: 200, cursor } : { limit: 200 }).catch(() => ({ items: [] }));
    const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
    for (const row of items) {
      const id = String(row?.id || row?.data?.scanId || '');
      const rec = row?.data && typeof row.data === 'object' ? row.data : row;
      if (!id || !rec || typeof rec !== 'object') continue;
      const createdMs = Date.parse(String(rec.createdAt || '')) || nowMs;
      const receiptExpMs = Date.parse(String(rec.receiptExpiresAt || '')) || createdMs + RECEIPT_RETENTION_DAYS * 86_400_000;
      const reportExpMs = Date.parse(String(rec.reportExpiresAt || '')) || createdMs + REPORT_RETENTION_DAYS * 86_400_000;
      if (nowMs >= receiptExpMs) {
        if (typeof col.delete === 'function') {
          await col.delete(id).catch(() => {});
          deletedReceipts += 1;
        }
        continue;
      }
      if (nowMs >= reportExpMs && !rec.reportPurged && typeof col.set === 'function') {
        const minimalReceipt = {
          schemaVersion: rec.schemaVersion || 'vos_radar_report.v1',
          scanId: rec.scanId || id,
          tenantId: rec.tenantId ?? null,
          actorId: rec.actorId ?? null,
          targetHost: rec.targetHost || '',
          normalizedUrl: rec.normalizedUrl || '',
          visibility: rec.visibility || 'private',
          verdict: rec.verdict || 'Gaps Detected',
          observationHash: rec.observationHash || rec.rfc8785Sha256 || '',
          rfc8785Sha256: rec.rfc8785Sha256 || rec.observationHash || '',
          notChecked: Array.isArray(rec.notChecked) ? rec.notChecked : [],
          createdAt: rec.createdAt,
          reportExpiresAt: new Date(reportExpMs).toISOString(),
          receiptExpiresAt: new Date(receiptExpMs).toISOString(),
          reportPurged: true,
          reportPurgedAt: new Date(nowMs).toISOString(),
        };
        await col.set(id, minimalReceipt).catch(() => {});
        purgedReports += 1;
      }
    }
    const nextCursor = typeof res?.cursor === 'string' && res.cursor ? res.cursor : undefined;
    if (!nextCursor || nextCursor === cursor || items.length === 0) break;
    cursor = nextCursor;
  }
  return { purgedReports, deletedReceipts };
}
