/**
 * Field-Level Diff Engine for `@vantages/acta-seals` v1.10.0
 * Adapted from EmDash `approvals` (`mcp/changes` field diff pattern) using
 * native `ctx.content.getRevision` against persisted `approvedRevisionId`.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 220 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

export const MAX_DIFF_FIELDS = 40;
export const MAX_DIFF_VALUE_LEN = 160;

export type FieldDiffChangeType = 'modified' | 'added' | 'removed';

export interface FieldDiffRow {
  readonly field: string;
  readonly changeType: FieldDiffChangeType;
  readonly before: string;
  readonly after: string;
}

export interface FieldDiffResult {
  readonly status: 'DIFF_READY' | 'NO_CHANGES' | 'UNAVAILABLE_LEGACY';
  readonly reason?: string;
  readonly rows: readonly FieldDiffRow[];
}

function canonicalCompareValue(val: unknown): string {
  if (val === undefined) return '__UNDEF__';
  if (val === null) return 'null';
  if (typeof val === 'string') return val.replace(/\s+/g, ' ').trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return '[complex]';
  }
}

function formatDiffValue(val: unknown): string {
  if (val === undefined) return '(none)';
  if (val === null) return 'null';
  if (typeof val === 'string') {
    const clean = val.replace(/\s+/g, ' ').trim();
    return clean.length > MAX_DIFF_VALUE_LEN ? `${clean.slice(0, MAX_DIFF_VALUE_LEN - 3)}...` : clean;
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  try {
    const json = JSON.stringify(val);
    return json.length > MAX_DIFF_VALUE_LEN ? `${json.slice(0, MAX_DIFF_VALUE_LEN - 3)}...` : json;
  } catch {
    return '[complex]';
  }
}

function formatWindowedPair(rawL: string, rawR: string): { before: string; after: string } {
  if (rawL.length <= MAX_DIFF_VALUE_LEN && rawR.length <= MAX_DIFF_VALUE_LEN) {
    return { before: rawL, after: rawR };
  }
  let diffIdx = 0;
  const minLen = Math.min(rawL.length, rawR.length);
  while (diffIdx < minLen && rawL[diffIdx] === rawR[diffIdx]) diffIdx++;
  if (diffIdx < MAX_DIFF_VALUE_LEN - 20) {
    return {
      before: rawL.length > MAX_DIFF_VALUE_LEN ? `${rawL.slice(0, MAX_DIFF_VALUE_LEN - 3)}...` : rawL,
      after: rawR.length > MAX_DIFF_VALUE_LEN ? `${rawR.slice(0, MAX_DIFF_VALUE_LEN - 3)}...` : rawR,
    };
  }
  const start = Math.max(0, diffIdx - 40);
  const sliceWin = (s: string) => {
    const seg = s.slice(start, start + MAX_DIFF_VALUE_LEN - 8);
    return `${start > 0 ? '...' : ''}${seg}${start + seg.length < s.length ? '...' : ''}`;
  };
  return { before: sliceWin(rawL), after: sliceWin(rawR) };
}

function flattenEntryFields(entryOrData: any): Record<string, unknown> {
  if (!entryOrData || typeof entryOrData !== 'object') return {};
  const source =
    entryOrData.data && typeof entryOrData.data === 'object'
      ? {
          ...(entryOrData.title !== undefined ? { title: entryOrData.title } : {}),
          ...(entryOrData.slug !== undefined ? { slug: entryOrData.slug } : {}),
          ...(entryOrData.status !== undefined ? { status: entryOrData.status } : {}),
          ...entryOrData.data,
        }
      : { ...entryOrData };

  const out: Record<string, unknown> = {};
  const visit = (obj: Record<string, unknown>, prefix: string, depth: number) => {
    for (const key of Object.keys(obj).sort()) {
      if (Object.keys(out).length >= MAX_DIFF_FIELDS) break;
      const val = obj[key];
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (val && typeof val === 'object' && !Array.isArray(val) && depth < 2) {
        const innerKeys = Object.keys(val as Record<string, unknown>);
        if (innerKeys.length > 0 && innerKeys.length <= 12) {
          visit(val as Record<string, unknown>, fullKey, depth + 1);
          continue;
        }
      }
      out[fullKey] = val;
    }
  };
  visit(source, '', 0);
  return out;
}

export function computeFieldLevelDiff(
  approvedData: any,
  currentData: any,
  options?: { approvedRevisionId?: string | null },
): FieldDiffResult {
  if (options && !options.approvedRevisionId) {
    return {
      status: 'UNAVAILABLE_LEGACY',
      reason: 'Diff unavailable (approved before v1.10.0)',
      rows: [],
    };
  }
  if (!approvedData || typeof approvedData !== 'object') {
    return {
      status: 'UNAVAILABLE_LEGACY',
      reason: 'Diff unavailable (approved revision payload not readable)',
      rows: [],
    };
  }
  const left = flattenEntryFields(approvedData);
  const right = flattenEntryFields(currentData || {});
  const allKeys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort();
  const rows: FieldDiffRow[] = [];

  for (const key of allKeys) {
    if (rows.length >= MAX_DIFF_FIELDS) break;
    const hasL = Object.prototype.hasOwnProperty.call(left, key) && left[key] !== undefined;
    const hasR = Object.prototype.hasOwnProperty.call(right, key) && right[key] !== undefined;
    const rawL = canonicalCompareValue(left[key]);
    const rawR = canonicalCompareValue(right[key]);
    if (hasL && !hasR) {
      rows.push({ field: key, changeType: 'removed', before: formatDiffValue(left[key]), after: '(removed)' });
    } else if (!hasL && hasR) {
      rows.push({ field: key, changeType: 'added', before: '(added)', after: formatDiffValue(right[key]) });
    } else if (rawL !== rawR) {
      const win = formatWindowedPair(rawL, rawR);
      rows.push({ field: key, changeType: 'modified', before: win.before, after: win.after });
    }
  }

  if (rows.length === 0) {
    return { status: 'NO_CHANGES', rows: [] };
  }
  return { status: 'DIFF_READY', rows };
}

export function buildFieldDiffBlocks(diffResult: FieldDiffResult): any[] {
  if (diffResult.status === 'UNAVAILABLE_LEGACY') {
    return [
      {
        type: 'context',
        text: diffResult.reason || 'Diff unavailable (approved before v1.10.0)',
      },
    ];
  }
  if (diffResult.status === 'NO_CHANGES') {
    return [
      {
        type: 'context',
        text: 'Field-Level Diff: Draft matches the approved revision (0 modified fields).',
      },
    ];
  }
  return [
    {
      type: 'accordion',
      label: `Field-Level Diff vs Approved Revision (${diffResult.rows.length} changed)`,
      default_open: true,
      blocks: [
        {
          type: 'table',
          page_action_id: 'acta_seals_field_diff_table',
          columns: [
            { key: 'field', label: 'Field' },
            { key: 'changeType', label: 'Change', format: 'badge' },
            { key: 'before', label: 'Approved' },
            { key: 'after', label: 'Current Draft' },
          ],
          rows: diffResult.rows.map((r) => ({
            field: r.field,
            changeType: r.changeType,
            before: r.before,
            after: r.after,
          })),
        },
      ],
    },
  ];
}

export async function resolveEditorFieldDiffBlocks(
  ctx: any,
  entryRef: { collection: string; id: string },
  currentEntry: any,
  record: any,
): Promise<any[]> {
  if (!record?.approvedDigest) return [];
  if (!record.approvedRevisionId) {
    return buildFieldDiffBlocks(
      computeFieldLevelDiff(null, currentEntry, { approvedRevisionId: null }),
    );
  }
  const approvedRev = ctx?.content?.getRevision
    ? await ctx.content.getRevision(entryRef.collection, entryRef.id, record.approvedRevisionId).catch(() => null)
    : null;
  const diffResult = computeFieldLevelDiff(approvedRev, currentEntry, {
    approvedRevisionId: record.approvedRevisionId,
  });
  return buildFieldDiffBlocks(diffResult);
}

export async function enrichApprovalsWithDiffSummary(
  ctx: any,
  pagePath: string,
  records: any[],
  blocks: any[],
): Promise<any[]> {
  if (pagePath !== '/approvals' || !Array.isArray(records) || records.length === 0) {
    return blocks;
  }
  const drifted = records.filter((r) => Boolean(r?.approvedDigest && r?.draftAhead)).slice(0, 5);
  if (drifted.length === 0) return blocks;
  const summaryParts: string[] = [];
  for (const r of drifted) {
    const col = String(r.collection || 'posts');
    const id = String(r.entryId || '');
    if (!id) continue;
    if (!r.approvedRevisionId) {
      summaryParts.push(`${col}:${id} -> Diff unavailable (approved before v1.10.0)`);
      continue;
    }
    const [liveEntry, approvedRev] = await Promise.all([
      ctx?.content?.get ? ctx.content.get(col, id).catch(() => null) : Promise.resolve(null),
      ctx?.content?.getRevision ? ctx.content.getRevision(col, id, r.approvedRevisionId).catch(() => null) : Promise.resolve(null),
    ]);
    let currentEntry = liveEntry;
    if (liveEntry?.draftRevisionId && ctx?.content?.getRevision) {
      const draftRev = await ctx.content.getRevision(col, id, liveEntry.draftRevisionId).catch(() => null);
      if (draftRev) currentEntry = draftRev;
    }
    const diff = computeFieldLevelDiff(approvedRev, currentEntry, { approvedRevisionId: r.approvedRevisionId });
    summaryParts.push(
      diff.status === 'DIFF_READY'
        ? `${col}:${id} (${diff.rows.length} fields changed: ${diff.rows.slice(0, 3).map((x) => x.field).join(', ')})`
        : `${col}:${id} (${diff.reason || diff.status})`,
    );
  }
  if (summaryParts.length > 0) {
    blocks.splice(Math.max(1, blocks.length - 1), 0, {
      type: 'context',
      text: `Pending Drift Diffs: ${summaryParts.join(' | ')}`,
    });
  }
  return blocks;
}
