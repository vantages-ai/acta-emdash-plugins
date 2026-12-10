/**
 * Native EmDash Block Kit UI for Acta Radar `Investigate` Tab (v1.9.1)
 * Supports Quick 1-Page Engine 1, Verified Multi-Page Crawl (R2), W2 Open Seal Docket,
 * Domain Ownership Check (F15), Watchlist (<=10 verified domains), and Optional BYO Engine 2.
 * Zero custom CSS/HTML; Block Kit only; pure 7-bit ASCII, < 280 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

import { computeDualScores } from './radar-health-and-drift.js';
import type { InvestigateVisibilityFilter } from './radar-plugin-helpers.js';

export type { InvestigateVisibilityFilter };

function safeStr(v: unknown, maxLen = 120): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

function buildRecentScanRow(report: any) {
  const scanId = safeStr(report?.scanId || 'scan', 80);
  const host = safeStr(report?.targetHost || report?.normalizedUrl || scanId, 48);
  const vis = safeStr(report?.visibility || 'private', 16);
  const verdict = safeStr(report?.verdict || 'Gaps Detected', 28);
  const purFlag = report?.reportPurged ? 'Receipt only' : `${Number(report?.signals?.overallScore ?? 0)}/100`;
  const created = safeStr(report?.createdAt, 10) || '-';
  return {
    targetHost: host,
    visibility: vis,
    verdict,
    score: purFlag,
    created,
    open:
      vis.toLowerCase() === 'private'
        ? { type: 'button', action_id: `inspect_scan_${scanId}`, label: 'Inspect' }
        : {
            type: 'link',
            label: 'Inspect',
            target: { kind: 'external', url: `https://vantages.app/scan/${encodeURIComponent(scanId)}` },
          },
  };
}

export function buildInvestigateTabBlocks(params: {
  reports: any[];
  visFilter: InvestigateVisibilityFilter;
  latestScan?: any | null;
  scanError?: string | null;
  activeCrawlJob?: any | null;
  ownershipNotice?: any | null;
  watchlistDomains?: any[];
  hasEngine2Config?: boolean;
  engine2Notice?: string | null;
}): any[] {
  const { reports, visFilter, latestScan, scanError, activeCrawlJob, ownershipNotice, watchlistDomains = [], hasEngine2Config = false, engine2Notice } = params;
  const blocks: any[] = [
    {
      type: 'context',
      text: 'Quick 1-page scan (Engine 1, <=8s) or Verified crawl (<=8 pages, domain ownership required). Private = Author + Steward only; zero page body saved.',
    },
    {
      type: 'form',
      block_id: 'acta_radar_investigate_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'url',
          label: 'Target URL or Domain (https://...)',
          initial_value: safeStr(latestScan?.normalizedUrl || activeCrawlJob?.origin || '', 240),
        },
        {
          type: 'select',
          action_id: 'visibility',
          label: 'Scan Visibility',
          initial_value: 'private',
          options: [
            { label: 'Private (Author + Steward only, 90d report / 13mo receipt)', value: 'private' },
            { label: 'Unlisted (Tenant Admin shareable link)', value: 'unlisted' },
            { label: 'Public (Published on tenant directory)', value: 'public' },
          ],
        },
      ],
      submit: { action_id: 'run_quick_scan', label: 'Run Quick Scan (1 page)' },
    },
    {
      type: 'form',
      block_id: 'acta_radar_verified_crawl_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'url',
          label: 'Verified Domain / URL (<= 8 pages async + watchlist)',
          initial_value: safeStr(latestScan?.normalizedUrl || '', 240),
        },
        {
          type: 'select',
          action_id: 'visibility',
          label: 'Verified Crawl Visibility',
          initial_value: 'private',
          options: [
            { label: 'Private (Engine 1 only)', value: 'private' },
            { label: 'Unlisted (Shareable)', value: 'unlisted' },
            { label: 'Public (Verified Domain)', value: 'public' },
          ],
        },
      ],
      submit: { action_id: 'run_verified_crawl', label: 'Start Verified Crawl (<= 8 pages)' },
    },
  ];

  if (hasEngine2Config) {
    blocks.push({
      type: 'actions',
      elements: [{ type: 'button', action_id: 'run_engine2_scan', label: 'Submit Engine 2 Scan (Unlisted)' }],
    });
  }
  if (engine2Notice) {
    blocks.push({ type: 'banner', variant: 'default', title: 'Engine 2 (Cloudflare URL Scanner v2)', description: safeStr(engine2Notice, 300) });
  }

  if (ownershipNotice && typeof ownershipNotice === 'object') {
    blocks.push({
      type: 'banner',
      variant: ownershipNotice.verified ? 'default' : 'alert',
      title: ownershipNotice.verified
        ? `Ownership Verified (${safeStr(ownershipNotice.method, 16)}): ${safeStr(ownershipNotice.domain, 64)}`
        : `Ownership Unverified: ${safeStr(ownershipNotice.domain, 64)}`,
      description: safeStr(ownershipNotice.instructions, 320),
    });
  }

  if (activeCrawlJob && activeCrawlJob.status === 'running') {
    const visitedLen = Array.isArray(activeCrawlJob.visited) ? activeCrawlJob.visited.length : 0;
    blocks.push({
      type: 'banner',
      variant: 'default',
      title: `Scanning... (${visitedLen}/8) -- ${safeStr(activeCrawlJob.targetHost, 64)}`,
      description: `Async Verified Crawl batched cleanly for Worker CPU budgets. Tech signals seen: ${(activeCrawlJob.techStack || []).join(', ') || 'probing'}`,
    });
    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'button',
          action_id: `continue_crawl_${safeStr(activeCrawlJob.scanId, 80)}`,
          label: `Refresh / Continue Crawl (${visitedLen}/8)`,
          style: 'primary',
        },
      ],
    });
  }

  if (scanError) {
    blocks.push({
      type: 'banner',
      variant: 'alert',
      title: 'Scan Blocked or Ownership Required',
      description: safeStr(scanError, 320),
    });
  }

  if (latestScan && typeof latestScan === 'object') {
    const verdict = safeStr(latestScan.verdict, 32) || 'Gaps Detected';
    const ratings = Array.isArray(latestScan.ratings) ? latestScan.ratings : [];
    const notChecked = Array.isArray(latestScan.notChecked) ? latestScan.notChecked : [];
    const hops = Array.isArray(latestScan.hops) ? latestScan.hops : [];
    const fixes = Array.isArray(latestScan.topFixes) ? latestScan.topFixes : [];
    const sealDocketUrl = `https://vantages.app/_emdash/admin/plugins/r_wrlaqngqttpwu6wv/seals?fromScan=${encodeURIComponent(safeStr(latestScan.scanId, 80))}&hash=${encodeURIComponent(safeStr(latestScan.observationHash, 64))}`;

    blocks.push({
      type: 'banner',
      variant: verdict === 'Governance-Ready' ? 'default' : 'alert',
      title: `${verdict}: ${safeStr(latestScan.targetHost, 64)} (${safeStr(latestScan.scanId, 40)})`,
      description: `RFC 8785 Receipt: ${safeStr(latestScan.observationHash, 32)}... | Hops: ${hops.length} | NOT_CHECKED: ${notChecked.length} | Privacy: metadata + headers only.`,
    });

    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'link',
          label: 'Open seal docket',
          appearance: 'primary',
          target: { kind: 'external', url: sealDocketUrl },
        },
      ],
    });

    const dual = computeDualScores(latestScan);
    blocks.push({
      type: 'stats',
      items: [
        { label: 'AI Visibility', value: `${dual.aiVisibilityScore}/100` },
        { label: 'Governance Readiness', value: `${dual.governanceReadinessScore}/100` },
        { label: 'Verdict', value: verdict },
        { label: 'Pages / Tech', value: `${Number(latestScan.pagesScanned ?? 1)} / ${(latestScan.techStack || []).length}` },
      ],
    });

    if (ratings.length > 0) {
      blocks.push({
        type: 'table',
        page_action_id: 'acta_radar_latest_ratings',
        columns: [
          { key: 'rating', label: 'Signal Category' },
          { key: 'value', label: 'Status', format: 'badge' },
          { key: 'evidence', label: 'Evidence / NOT_CHECKED Reason' },
        ],
        rows: ratings.slice(0, 10).map((r: any) => ({
          rating: safeStr(r?.label || r?.key, 48),
          value: safeStr(r?.value, 24),
          evidence: safeStr(
            Array.isArray(r?.evidence) && r.evidence.length > 0 ? r.evidence.join('; ') : r?.reason || 'NOT_CHECKED',
            120,
          ),
        })),
      });
    }

    const fixSummary =
      fixes.length > 0
        ? fixes.map((f: any, idx: number) => `${idx + 1}. [${safeStr(f.recipeSlug, 40)}] ${safeStr(f.summary, 140)}`).join(' | ')
        : 'All local probe checks passed.';
    blocks.push({ type: 'section', text: `Top Fixes: ${fixSummary}` });

    const receiptPayload = JSON.stringify(
      {
        schemaVersion: 'vos_radar_receipt.v1',
        scanId: latestScan.scanId,
        scanMode: latestScan.scanMode || 'quick_1_page',
        normalizedUrl: latestScan.normalizedUrl,
        visibility: latestScan.visibility,
        observationHash: latestScan.observationHash,
        hops,
        notChecked,
        createdAt: latestScan.createdAt,
        reportExpiresAt: latestScan.reportExpiresAt,
        receiptExpiresAt: latestScan.receiptExpiresAt,
      },
      null,
      2,
    );
    blocks.push({
      type: 'accordion',
      label: 'W1 Evidence Receipt (RFC 8785) & Markdown Report',
      default_open: false,
      blocks: [
        { type: 'code', language: 'jsonc', code: receiptPayload },
        { type: 'code', code: safeStr(latestScan.markdownReport || '', 4000) },
      ],
    });
  }

  blocks.push({ type: 'divider' });
  blocks.push({ type: 'header', text: `Verified Watchlist (${watchlistDomains.length}/10 domains)` });
  blocks.push({
    type: 'form',
    block_id: 'acta_radar_watchlist_form',
    fields: [
      { type: 'text_input', action_id: 'domain', label: 'Domain to verify & add to Watchlist', initial_value: '' },
    ],
    submit: { action_id: 'add_watchlist', label: 'Verify & Add Watchlist Domain' },
  });
  if (watchlistDomains.length > 0) {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_watchlist_table',
      columns: [
        { key: 'domain', label: 'Verified Domain' },
        { key: 'method', label: 'Proof Method', format: 'badge' },
        { key: 'remove', label: '', format: 'element' },
      ],
      rows: watchlistDomains.slice(0, 10).map((w: any) => ({
        domain: safeStr(w?.domain, 64),
        method: safeStr(w?.ownershipMethod || 'verified', 20),
        remove: { type: 'button', action_id: `remove_watchlist_${safeStr(w?.domain, 64)}`, label: 'Remove' },
      })),
    });
  }

  blocks.push({ type: 'divider' });
  blocks.push({ type: 'header', text: 'Recent Scans (Visibility-Filtered)' });
  blocks.push({
    type: 'actions',
    elements: [
      { type: 'button', action_id: 'filter_all', label: 'All', style: visFilter === 'all' ? 'primary' : undefined },
      { type: 'button', action_id: 'filter_private', label: 'Private', style: visFilter === 'private' ? 'primary' : undefined },
      { type: 'button', action_id: 'filter_unlisted', label: 'Unlisted', style: visFilter === 'unlisted' ? 'primary' : undefined },
      { type: 'button', action_id: 'filter_public', label: 'Public', style: visFilter === 'public' ? 'primary' : undefined },
    ],
  });

  const filtered =
    visFilter === 'all' ? reports : reports.filter((r) => String(r?.visibility || '').toLowerCase() === visFilter);
  const rows = filtered.slice(0, 15).map(buildRecentScanRow);
  if (rows.length === 0) {
    blocks.push({
      type: 'empty',
      title: 'No matching scan receipts',
      description: 'Run a Quick Scan or Verified Crawl above to generate a RFC 8785 evidence receipt with explicit NOT_CHECKED disclosure.',
      size: 'sm',
    });
  } else {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_investigate_table',
      columns: [
        { key: 'targetHost', label: 'Target Host' },
        { key: 'visibility', label: 'Visibility', format: 'badge' },
        { key: 'verdict', label: 'Verdict', format: 'badge' },
        { key: 'score', label: 'Score / Retention' },
        { key: 'created', label: 'Date' },
        { key: 'open', label: '', format: 'element' },
      ],
      rows,
    });
  }

  return blocks;
}
