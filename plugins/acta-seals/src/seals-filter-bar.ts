/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-filter-bar.ts
 * STAGE-SEN-597 (Release 1C, v1.10.2): Simple-history style Seals Filter Bar
 * (`State`, `Collection`, `Window 24h/7d/30d/All`, cursor pagination, `retentionDays`)
 * and F13 Drift Sentinel prefill review banner (human Art. 14 confirmation required).
 *
 * Pure Web Standards, zero `node:*` or `@vos/core` imports, pure 7-bit ASCII.
 */

import { summarizeRecordState } from './seals-helpers.js';

export type SealsTimeWindow = 'all' | '24h' | '7d' | '30d';

export interface SealsFilterCriteria {
  state: string;
  collection: string;
  window: SealsTimeWindow;
  cursor: number;
  pageSize: number;
  retentionDays: number;
}

export interface DriftPrefillContext {
  subject: string;
  reason: string;
  host: string;
}

export interface FilteredSealsPage {
  items: any[];
  totalFiltered: number;
  cursor: number;
  nextCursor: number | null;
  prevCursor: number | null;
  hasMore: boolean;
  prunedByRetention: number;
}

const WINDOW_MS: Record<Exclude<SealsTimeWindow, 'all'>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

function safeStr(v: unknown, maxLen = 80): string {
  return typeof v === 'string' ? v.slice(0, maxLen).trim() : '';
}

export function extractDriftPrefill(req: any, input: any): DriftPrefillContext | null {
  let subject = safeStr(input?.values?.subject || input?.subject, 80);
  let reason = safeStr(input?.values?.reason || input?.reason, 32).toLowerCase();
  let host = safeStr(input?.values?.host || input?.host, 120);
  if (req?.url) {
    try {
      const u = new URL(String(req.url));
      if (!subject) subject = safeStr(u.searchParams.get('subject') || '', 80);
      if (!reason) reason = safeStr(u.searchParams.get('reason') || '', 32).toLowerCase();
      if (!host) host = safeStr(u.searchParams.get('host') || '', 120);
    } catch {
      // ignore malformed URL
    }
  }
  if (!subject || reason !== 'drift') return null;
  return { subject, reason, host: host || subject };
}

export function parseSealsFilterCriteria(
  input: any,
  req: any,
  retentionDaysSetting?: number,
): SealsFilterCriteria {
  const vals = input?.values && typeof input.values === 'object' ? input.values : {};
  const actionId = safeStr(input?.action_id, 140);
  let urlParams: URLSearchParams | null = null;
  if (req?.url) {
    try {
      urlParams = new URL(String(req.url)).searchParams;
    } catch {
      urlParams = null;
    }
  }

  let rawState = safeStr(vals.filter_state || urlParams?.get('state') || 'ALL', 32).toUpperCase();
  let rawCol = safeStr(vals.filter_collection || urlParams?.get('collection') || 'all', 40).toLowerCase();
  let rawWin = safeStr(vals.filter_window || urlParams?.get('window') || 'all', 12).toLowerCase();

  let cursor = Number(vals.filter_cursor ?? urlParams?.get('cursor') ?? 0);
  if (actionId.startsWith('seals_cursor_next_') || actionId.startsWith('seals_cursor_prev_')) {
    const payload = actionId.replace(/^seals_cursor_(?:next|prev)_/, '');
    const [cPart, sPart, colPart, wPart] = payload.split('|');
    cursor = Number(cPart);
    if (sPart) rawState = sPart.toUpperCase();
    if (colPart) rawCol = colPart.toLowerCase();
    if (wPart) rawWin = wPart.toLowerCase();
  } else if (actionId === 'apply_seals_filter') {
    cursor = 0;
  }
  const window: SealsTimeWindow =
    rawWin === '24h' || rawWin === '7d' || rawWin === '30d' ? rawWin : 'all';
  if (!Number.isFinite(cursor) || cursor < 0) cursor = 0;

  const retNum = Number(retentionDaysSetting ?? vals.retentionDays ?? 365);
  const retentionDays = Number.isFinite(retNum) ? Math.min(3650, Math.max(7, Math.round(retNum))) : 365;

  return {
    state: rawState || 'ALL',
    collection: rawCol || 'all',
    window,
    cursor: Math.floor(cursor),
    pageSize: 12,
    retentionDays,
  };
}

export function applySealsFilterAndCursor(
  records: any[],
  criteria: SealsFilterCriteria,
  nowIso: string = new Date().toISOString(),
): FilteredSealsPage {
  const nowMs = Date.parse(nowIso);
  const retentionMs = criteria.retentionDays * 24 * 60 * 60 * 1000;
  const winMs = criteria.window === 'all' ? null : WINDOW_MS[criteria.window];
  let prunedByRetention = 0;

  const filtered = records.filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const eff = summarizeRecordState(r, nowIso);
    if (criteria.state !== 'ALL' && eff !== criteria.state) return false;
    if (criteria.collection !== 'all' && String(r.collection || '').toLowerCase() !== criteria.collection) {
      return false;
    }
    const tsRaw = r.updatedAt || r.approvedAt || r.sealedAt || r.createdAt || null;
    if (tsRaw && Number.isFinite(nowMs)) {
      const tsMs = Date.parse(String(tsRaw));
      if (Number.isFinite(tsMs)) {
        const ageMs = nowMs - tsMs;
        if (ageMs > retentionMs) {
          prunedByRetention += 1;
          return false;
        }
        if (winMs !== null && ageMs > winMs) return false;
      }
    }
    return true;
  });

  const safeCursor = Math.min(criteria.cursor, Math.max(0, filtered.length - 1));
  const start = filtered.length === 0 ? 0 : Math.floor(safeCursor / criteria.pageSize) * criteria.pageSize;
  const items = filtered.slice(start, start + criteria.pageSize);
  const hasMore = start + criteria.pageSize < filtered.length;
  return {
    items,
    totalFiltered: filtered.length,
    cursor: start,
    nextCursor: hasMore ? start + criteria.pageSize : null,
    prevCursor: start > 0 ? Math.max(0, start - criteria.pageSize) : null,
    hasMore,
    prunedByRetention,
  };
}

export function extractPasskeyHandoffPrefill(
  req: any,
  input: any,
): { claimId: string; draftHash: string; tenantId: string; nonce: string } | null {
  let claimId = safeStr(input?.values?.handoff_claim || input?.handoff_claim, 100);
  let draftHash = safeStr(input?.values?.handoff_hash || input?.handoff_hash, 64);
  let tenantId = safeStr(input?.values?.handoff_tenant || input?.handoff_tenant, 80);
  let nonce = safeStr(input?.values?.handoff_nonce || input?.handoff_nonce, 64);
  if (req?.url) {
    try {
      const u = new URL(String(req.url));
      if (!claimId) claimId = safeStr(u.searchParams.get('handoff_claim') || '', 100);
      if (!draftHash) draftHash = safeStr(u.searchParams.get('handoff_hash') || '', 64);
      if (!tenantId) tenantId = safeStr(u.searchParams.get('handoff_tenant') || '', 80);
      if (!nonce) nonce = safeStr(u.searchParams.get('handoff_nonce') || '', 64);
    } catch {
      // ignore malformed URL
    }
  }
  if (!claimId || !/^[a-f0-9]{64}$/i.test(draftHash) || !/^[a-z0-9_-]{8,64}$/i.test(nonce)) return null;
  return { claimId, draftHash, tenantId: tenantId || 'default', nonce };
}

export async function checkVerifiedPasskeyHandoffPrefill(
  ctx: any,
  req: any,
  input: any,
): Promise<boolean> {
  const prefill = extractPasskeyHandoffPrefill(req, input);
  if (!prefill) return false;
  const hvStore =
    ctx?.storage?.handoff_verified ||
    (typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection('handoff_verified') : null);
  const hvRow = hvStore?.get
    ? await Promise.resolve()
        .then(() => hvStore.get(`handoff:${prefill.claimId}:${prefill.nonce}`))
        .catch(() => null)
    : null;
  return Boolean(
    hvRow &&
      String(hvRow.claimId || '') === prefill.claimId &&
      String(hvRow.draftHash || '') === prefill.draftHash,
  );
}

export function buildSealsFilterBarBlocks(
  criteria: SealsFilterCriteria,
  availableCollections: string[],
  pageInfo: FilteredSealsPage,
  driftPrefill: DriftPrefillContext | null,
  req?: any,
  input?: any,
  handoffVerified = false,
): any[] {
  const blocks: any[] = [];
  const handoffPrefill = extractPasskeyHandoffPrefill(req, input);
  if (handoffPrefill && handoffVerified) {
    blocks.push({
      type: 'banner',
      variant: 'default',
      title: `Passkey Seal Handoff Verified: ${handoffPrefill.claimId}`,
      description: `External MCP App requested Art. 14 Passkey oversight (tenant=${handoffPrefill.tenantId}, digest=${handoffPrefill.draftHash.slice(0, 16)}...). Review the matching entry below and approve with Role >= 40 / Role 50.`,
    });
  }
  if (driftPrefill) {
    blocks.push({
      type: 'banner',
      variant: 'alert',
      title: `Drift Proposal Received: ${driftPrefill.host}`,
      description: `Acta Radar detected observation hash drift (subject=${driftPrefill.subject.slice(0, 16)}...). Auto-void is disabled; review the matching entry below and confirm Art. 14 void or re-seal manually.`,
    });
  }
  const colOptions = [
    { label: 'All collections', value: 'all' },
    ...Array.from(new Set(availableCollections.filter((c) => Boolean(c) && c.toLowerCase() !== 'sigils'))).slice(0, 20).map((c) => ({ label: c, value: c })),
  ];
  blocks.push({
    type: 'form',
    block_id: 'acta_seals_filter_bar',
    fields: [
      {
        type: 'select',
        action_id: 'filter_state',
        label: 'State',
        initial_value: criteria.state,
        options: [
          { label: 'All states', value: 'ALL' },
          { label: 'SEALED_ACTIVE', value: 'SEALED_ACTIVE' },
          { label: 'APPROVED_GUARDED', value: 'APPROVED_GUARDED' },
          { label: 'PENDING_APPROVAL', value: 'PENDING_APPROVAL' },
          { label: 'CHANGES_REQUESTED', value: 'CHANGES_REQUESTED' },
          { label: 'VOIDED_ON_DRIFT', value: 'VOIDED_ON_DRIFT' },
          { label: 'REVIEW_OVERDUE', value: 'REVIEW_OVERDUE' },
          { label: 'EXPIRED_DUE', value: 'EXPIRED_DUE' },
        ],
      },
      {
        type: 'select',
        action_id: 'filter_collection',
        label: 'Collection',
        initial_value: criteria.collection,
        options: colOptions,
      },
      {
        type: 'select',
        action_id: 'filter_window',
        label: 'Window',
        initial_value: criteria.window,
        options: [
          { label: 'All (within retention)', value: 'all' },
          { label: 'Last 24h', value: '24h' },
          { label: 'Last 7d', value: '7d' },
          { label: 'Last 30d', value: '30d' },
        ],
      },
    ],
    submit: { action_id: 'apply_seals_filter', label: 'Apply Filter' },
  });

  const filterSuffix = `${criteria.state}|${criteria.collection}|${criteria.window}`;
  const navElements: any[] = [];
  if (pageInfo.prevCursor !== null) {
    navElements.push({ type: 'button', action_id: `seals_cursor_prev_${pageInfo.prevCursor}|${filterSuffix}`, label: 'Previous' });
  }
  if (pageInfo.nextCursor !== null) {
    navElements.push({ type: 'button', action_id: `seals_cursor_next_${pageInfo.nextCursor}|${filterSuffix}`, label: 'Next' });
  }
  blocks.push({
    type: 'context',
    text: `Showing ${pageInfo.items.length} of ${pageInfo.totalFiltered} records (cursor=${pageInfo.cursor}, retention=${criteria.retentionDays}d, pruned=${pageInfo.prunedByRetention}).`,
  });
  if (navElements.length > 0) {
    blocks.push({ type: 'actions', elements: navElements });
  }
  return blocks;
}
