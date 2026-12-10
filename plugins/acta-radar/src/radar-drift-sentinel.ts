/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-radar/src/radar-drift-sentinel.ts
 * STAGE-SEN-597 (Release 1C, v1.9.2): W3 Drift Sentinel (D8 / F13).
 * Daily cron (`0 5 * * *`), max 10 verified domains/tenant, re-verifies ownership,
 * creates PROPOSED alerts (never auto-voids), marks STALE_UNREVIEWED after 7 days.
 *
 * Pure Web Standards & Web Crypto, zero `node:*` or `@vos/core` imports, pure 7-bit ASCII.
 */

import { verifyDomainOwnership } from './scan-ownership.js';
import { runSandboxQuickScan } from './radar-engine.js';
import { listStorageItems, safeStr } from './radar-plugin-helpers.js';

export const DRIFT_SENTINEL_CRON_NAME = 'drift-sentinel';
export const DRIFT_SENTINEL_SCHEDULE = '0 5 * * *';
export const DRIFT_MAX_WATCHLIST_PER_TENANT = 10;
export const DRIFT_STALE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getStorageCol(ctx: any, name: string) {
  if (ctx?.storage?.[name]) return ctx.storage[name];
  return typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection(name) : null;
}

async function putStorageDoc(col: any, id: string, data: Record<string, unknown>) {
  if (!col) return;
  if (typeof col.put === 'function') await col.put(id, data);
  else if (typeof col.set === 'function') await col.set(id, data);
  else if (typeof col.upsert === 'function') await col.upsert(id, data);
}

export async function runDriftSentinelSweep(
  ctx: any,
  options?: { nowIso?: string; tenantId?: string },
): Promise<{
  ok: boolean;
  checkedDomains: number;
  driftProposed: number;
  staleMarked: number;
  skippedUnverified: number;
  skippedErrors: number;
  autoVoidedCount: 0;
}> {
  const nowIso = options?.nowIso || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const watchlists = await listStorageItems(ctx, 'radar_watchlists', 200);
  const alerts = await listStorageItems(ctx, 'radar_watchlist_alerts', 200);
  const wlCol = getStorageCol(ctx, 'radar_watchlists');
  const alertCol = getStorageCol(ctx, 'radar_watchlist_alerts');

  let checkedDomains = 0;
  let driftProposed = 0;
  let staleMarked = 0;
  let skippedUnverified = 0;
  let skippedErrors = 0;

  for (const a of alerts) {
    if (!a || a.status !== 'PROPOSED') continue;
    if (options?.tenantId && a.tenantId !== options.tenantId) continue;
    const createdMs = Date.parse(String(a.createdAt || ''));
    if (Number.isFinite(createdMs) && Number.isFinite(nowMs) && nowMs - createdMs > DRIFT_STALE_WINDOW_MS) {
      const alertId = safeStr(a.id || `alert_${a.tenantId}_${a.domain}`, 80);
      await putStorageDoc(alertCol, alertId, {
        ...a,
        status: 'STALE_UNREVIEWED',
        autoVoided: false,
        staleMarkedAt: nowIso,
      });
      staleMarked += 1;
    }
  }

  const perTenantCount = new Map<string, number>();
  for (const w of watchlists) {
    const tenantId = safeStr(w?.tenantId, 120).trim();
    const domain = safeStr(w?.domain, 120).trim().toLowerCase();
    if (!tenantId || !domain) continue;
    if (options?.tenantId && tenantId !== options.tenantId) continue;
    const count = perTenantCount.get(tenantId) || 0;
    if (count >= DRIFT_MAX_WATCHLIST_PER_TENANT) continue;
    perTenantCount.set(tenantId, count + 1);

    const ownership = await verifyDomainOwnership({
      ctx,
      tenantId,
      rawDomainOrUrl: domain,
      skipCache: true,
    }).catch(() => ({
      verified: false,
    }));
    if (!ownership?.verified) {
      skippedUnverified += 1;
      continue;
    }
    const scanRes = await runSandboxQuickScan({
      ctx,
      actor: { id: 'cron:drift-sentinel', tenantId, roleLevel: 50 },
      rawUrl: `https://${domain}`,
      visibility: 'private',
    });
    if (!scanRes.ok || !scanRes.record) {
      skippedErrors += 1;
      continue;
    }
    checkedDomains += 1;

    const newHash = String(scanRes.record.observationHash || '');
    const prevHash = String(w.lastObservationHash || '');
    const wlKey = safeStr(w._id || w.id || `${tenantId}:${domain}`, 120);
    await putStorageDoc(wlCol, wlKey, {
      ...w,
      lastObservationHash: newHash,
      lastCheckedAt: nowIso,
    });

    if (prevHash && newHash && prevHash !== newHash) {
      const subjectHash = await sha256Hex(domain);
      const alertId = `drift_${tenantId}_${domain}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const sealsPrefillUrl =
        `https://vantages.app/_emdash/admin/plugins/r_wrlaqngqttpwu6wv/seals?subject=${encodeURIComponent(subjectHash)}&reason=drift&host=${encodeURIComponent(domain)}`;
      await putStorageDoc(alertCol, alertId, {
        id: alertId,
        tenantId,
        domain,
        subjectHash,
        previousHash: prevHash,
        currentHash: newHash,
        status: 'PROPOSED',
        autoVoided: false,
        sealsPrefillUrl,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      driftProposed += 1;
    }
  }

  return {
    ok: true,
    checkedDomains,
    driftProposed,
    staleMarked,
    skippedUnverified,
    skippedErrors,
    autoVoidedCount: 0,
  };
}
