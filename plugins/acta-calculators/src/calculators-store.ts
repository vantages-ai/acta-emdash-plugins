/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-calculators/src/calculators-store.ts
 * STAGE-SEN-599: Native @emdash-cms/cloudflare StorageCollection persistence for
 * `@vantages/acta-calculators` (`calculator_quotes`: get, put, query).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import type { CalculatorQuoteRecord } from './calculators-crypto.js';

const MAX_SCAN = 100;

interface NativeStorageCollection<T = Record<string, unknown>> {
  get(id: string): Promise<T | null>;
  put(id: string, data: T): Promise<void>;
  compareAndSet?(id: string, expectedRevision: number | null, data: T): Promise<{ applied: boolean }>;
  query(options?: {
    where?: Record<string, unknown>;
    limit?: number;
    cursor?: string;
  }): Promise<{ items: Array<{ id: string; data: T }>; cursor: string | null }>;
}

function getQuoteCollection(ctx: any): NativeStorageCollection<CalculatorQuoteRecord> | null {
  const col = ctx?.storage?.calculator_quotes;
  if (col && typeof col.put === 'function' && typeof col.query === 'function') {
    return col as NativeStorageCollection<CalculatorQuoteRecord>;
  }
  return null;
}

export function resolveCalcTenantId(ctx: any, routeCtx?: any): string {
  const explicit =
    routeCtx?.user?.tenantId ||
    routeCtx?.tenantId ||
    ctx?.tenant?.id ||
    ctx?.user?.tenantId ||
    '';
  const safe = String(explicit || 'default').trim();
  return safe || 'default';
}

export async function listCalculatorQuotes(
  ctx: any,
  tenantId: string,
  limit = 20,
): Promise<CalculatorQuoteRecord[]> {
  const col = getQuoteCollection(ctx);
  if (!col) return [];
  const res = await col.query({
    where: { tenantId },
    limit: Math.min(Math.max(1, limit), MAX_SCAN),
  });
  const items = Array.isArray(res?.items) ? res.items : [];
  return items
    .map((entry) => entry.data)
    .filter((q): q is CalculatorQuoteRecord => Boolean(q && q.quoteId && q.tenantId === tenantId))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function getCalculatorQuoteById(
  ctx: any,
  tenantId: string,
  quoteId: string,
): Promise<CalculatorQuoteRecord | null> {
  const col = getQuoteCollection(ctx);
  if (!col || typeof col.get !== 'function') return null;
  const found = await col.get(`${tenantId}:${quoteId}`);
  if (!found || found.tenantId !== tenantId) return null;
  return found;
}

export async function saveCalculatorQuote(
  ctx: any,
  record: CalculatorQuoteRecord,
): Promise<{ persisted: boolean; deduplicated?: boolean; record: CalculatorQuoteRecord }> {
  const col = getQuoteCollection(ctx);
  if (!col) {
    return { persisted: false, deduplicated: false, record };
  }
  const existing = typeof col.get === 'function' ? await col.get(record.id) : null;
  if (existing && existing.tenantId === record.tenantId) {
    return { persisted: true, deduplicated: true, record: existing };
  }
  if (typeof col.compareAndSet === 'function') {
    const cas = await col.compareAndSet(record.id, null, record);
    if (!cas?.applied && typeof col.get === 'function') {
      const winner = await col.get(record.id);
      if (winner && winner.tenantId === record.tenantId) {
        return { persisted: true, deduplicated: true, record: winner };
      }
    }
    return { persisted: Boolean(cas?.applied), deduplicated: false, record };
  }
  await col.put(record.id, record);
  return { persisted: true, deduplicated: false, record };
}
