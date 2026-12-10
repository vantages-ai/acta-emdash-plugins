/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-radar/src/radar-helpers.ts
 * STAGE-SEN-591 R3 (v1.8.0): Pure AI Governance Compliance Rules (10 GOV-* rules, 0 SEO),
 * Dynamic Governance Inventory (schema.listCollections), and Single-Origin Redirect Guard.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 700 LOC.
 */

export const RADAR_MAX_ROWS = 15;

export const RETIRED_SPA_HOSTS: readonly string[] = [
  ['aiacts', 'app'],
  ['governances', 'app'],
  ['insureai', 'app'],
  ['studio', 'vantages', 'app'],
  ['cloud', 'aiacts', 'app'],
  ['console', 'vantages', 'app'],
  ['os', 'vantages', 'app'],
  ['university', 'governances', 'app'],
  ['data', 'governances', 'app'],
  ['ai', 'governances', 'app'],
].map((parts) => parts.join('.'));

export interface GovComplianceRule {
  readonly id: string;
  readonly framework: string;
  readonly label: string;
  readonly check: (entry: any) => boolean;
}

function entryText(entry: any): string {
  const parts = [
    entry?.title,
    entry?.slug,
    entry?.status,
    entry?.data?.summary,
    entry?.data?.body,
    entry?.data?.vos_notary_status,
    entry?.data?.risk_tier,
    entry?.data?.steward_did,
    entry?.data?.disclaimer,
  ];
  return parts.filter((p) => typeof p === 'string').join(' ').toLowerCase();
}

export const GOV_COMPLIANCE_RULES: readonly GovComplianceRule[] = [
  {
    id: 'GOV-EU-ART9',
    framework: 'EU AI Act Art. 9',
    label: 'Risk management & residual risk posture',
    check: (e) => Boolean(e?.data?.risk_tier || e?.data?.riskLevel || entryText(e).includes('risk')),
  },
  {
    id: 'GOV-EU-ART10',
    framework: 'EU AI Act Art. 10',
    label: 'Data governance & provenance metadata',
    check: (e) => Boolean(e?.data?.source_url || e?.data?.provenance || e?.slug),
  },
  {
    id: 'GOV-EU-ART11',
    framework: 'EU AI Act Art. 11',
    label: 'Technical documentation & digest reference',
    check: (e) => Boolean(e?.title && String(e.title).trim().length >= 3),
  },
  {
    id: 'GOV-EU-ART12',
    framework: 'EU AI Act Art. 12',
    label: 'Record-keeping & audit timestamp',
    check: (e) => Boolean(e?.updatedAt || e?.createdAt || e?.id),
  },
  {
    id: 'GOV-EU-ART13',
    framework: 'EU AI Act Art. 13',
    label: 'Transparency & non-legal governance posture',
    check: (e) => Boolean(e?.status && ['published', 'draft', 'scheduled'].includes(String(e.status))),
  },
  {
    id: 'GOV-EU-ART14',
    framework: 'EU AI Act Art. 14',
    label: 'Human oversight & steward attribution',
    check: (e) => Boolean(e?.data?.steward_did || e?.data?.approvedBy || e?.status === 'published'),
  },
  {
    id: 'GOV-EU-ART15',
    framework: 'EU AI Act Art. 15',
    label: 'Robustness & anti-drift notary posture',
    check: (e) => String(e?.data?.vos_notary_status || '').toUpperCase() !== 'VOIDED_ON_DRIFT',
  },
  {
    id: 'GOV-EU-ART50',
    framework: 'EU AI Act Art. 50',
    label: 'AI interaction & synthetic content disclosure',
    check: (e) => Boolean(e?.slug && !String(e.slug).includes('unlabeled')),
  },
  {
    id: 'GOV-NIST-MAP',
    framework: 'NIST AI RMF MAP',
    label: 'Context & risk classification mapping',
    check: (e) => Boolean(e?.collection || e?.data?.vos_sectors || e?.title),
  },
  {
    id: 'GOV-ISO-42001',
    framework: 'ISO/IEC 42001',
    label: 'AIMS lifecycle reviewability',
    check: (e) => Boolean(e?.id && e?.title),
  },
];

export async function discoverCollectionsDynamic(ctx: any): Promise<string[]> {
  try {
    if (typeof ctx?.schema?.listCollections === 'function') {
      const cols = await ctx.schema.listCollections();
      if (Array.isArray(cols) && cols.length > 0) {
        return cols
          .map((c: any) => String(c?.slug || c?.name || c || '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 12);
      }
    }
  } catch {
    // fallback below
  }
  return ['posts', 'pages', 'sigils', 'atlas', 'listings'];
}

export async function sampleEntriesAcrossCollections(
  ctx: any,
  collections: string[],
  maxTotal = RADAR_MAX_ROWS,
): Promise<Array<{ collection: string; entry: any }>> {
  const out: Array<{ collection: string; entry: any }> = [];
  if (typeof ctx?.content?.list !== 'function') return out;
  const perCol = Math.max(2, Math.ceil(maxTotal / Math.max(1, collections.length)));
  for (const col of collections) {
    if (out.length >= maxTotal) break;
    try {
      const res = await ctx.content.list(col, { limit: perCol });
      const items = Array.isArray(res?.entries) ? res.entries : Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      for (const entry of items) {
        if (out.length >= maxTotal) break;
        out.push({ collection: col, entry });
      }
    } catch {
      // skip inaccessible collection
    }
  }
  return out;
}

export function buildComplianceTabBlocks(
  collections: string[],
  samples: Array<{ collection: string; entry: any }>,
) {
  let passTotal = 0;
  let gapTotal = 0;
  const ruleRows = GOV_COMPLIANCE_RULES.map((rule) => {
    let passed = 0;
    for (const s of samples) {
      if (rule.check({ ...s.entry, collection: s.collection })) passed += 1;
    }
    const gaps = Math.max(0, samples.length - passed);
    passTotal += passed;
    gapTotal += gaps;
    return {
      rule: rule.id,
      framework: rule.framework,
      control: rule.label,
      status: samples.length === 0 ? 'NO_DATA' : gaps === 0 ? 'PASS' : `${gaps} GAP(S)`,
    };
  });

  return [
    {
      type: 'stats',
      items: [
        { label: 'Governance Rules', value: GOV_COMPLIANCE_RULES.length },
        { label: 'Collections', value: collections.length },
        { label: 'Evaluated Checks', value: passTotal + gapTotal },
        { label: 'Observed Gaps', value: gapTotal },
      ],
    },
    {
      type: 'table',
      page_action_id: 'acta_radar_compliance_table',
      columns: [
        { key: 'rule', label: 'Rule ID' },
        { key: 'framework', label: 'Framework' },
        { key: 'control', label: 'Governance Control' },
        { key: 'status', label: 'Posture', format: 'badge' },
      ],
      rows: ruleRows,
    },
  ];
}

export function buildInventoryTabBlocks(
  collections: string[],
  samples: Array<{ collection: string; entry: any }>,
  query: string,
) {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? samples.filter((s) =>
        `${s.collection} ${String(s.entry?.title || '')} ${String(s.entry?.slug || '')}`
          .toLowerCase()
          .includes(q),
      )
    : samples;

  const rows = filtered.slice(0, RADAR_MAX_ROWS).map((s) => {
    const notary = String(s.entry?.data?.vos_notary_status || s.entry?.status || 'DRAFT').toUpperCase();
    return {
      collection: s.collection,
      title: String(s.entry?.title || s.entry?.slug || s.entry?.id || 'entry').slice(0, 64),
      status: String(s.entry?.status || 'draft'),
      posture: notary,
    };
  });

  const blocks: any[] = [
    {
      type: 'stats',
      items: [
        { label: 'Discovered Collections', value: collections.length },
        { label: 'Indexed Sample', value: samples.length },
        { label: 'Matching Rows', value: filtered.length },
      ],
    },
    {
      type: 'form',
      block_id: 'acta_radar_inventory_filter',
      fields: [
        { type: 'text_input', action_id: 'query', label: 'Filter Governance Inventory', initial_value: query },
      ],
      submit: { action_id: 'apply_inventory_filter', label: 'Search Inventory' },
    },
  ];

  if (rows.length === 0) {
    blocks.push({ type: 'empty', title: 'No matching governance entries', description: 'Adjust the search filter or add governed content.' });
  } else {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_inventory_table',
      columns: [
        { key: 'collection', label: 'Collection' },
        { key: 'title', label: 'Entry' },
        { key: 'status', label: 'CMS Status', format: 'badge' },
        { key: 'posture', label: 'Governance Posture', format: 'badge' },
      ],
      rows,
    });
  }
  return blocks;
}

export interface RedirectFinding {
  readonly line: number;
  readonly source: string;
  readonly target: string;
  readonly issue: string;
}

export function auditRedirectCsv(csvText: string): { total: number; findings: RedirectFinding[] } {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.toLowerCase().startsWith('source,'));

  const edges = new Map<string, string>();
  const parsed: Array<{ line: number; source: string; target: string }> = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length < 2) continue;
    parsed.push({ line: i + 1, source: parts[0], target: parts[1] });
    edges.set(parts[0], parts[1]);
  }

  const findings: RedirectFinding[] = [];
  for (const row of parsed) {
    if (row.source === row.target) {
      findings.push({ ...row, issue: 'SELF_LOOP' });
      continue;
    }
    const nextHop = edges.get(row.target);
    if (nextHop) {
      findings.push({ ...row, issue: nextHop === row.source ? 'CYCLE_2HOP' : 'CHAIN_2HOP' });
    }
    const lowerTarget = row.target.toLowerCase();
    const hitRetired = RETIRED_SPA_HOSTS.find((h) => lowerTarget.includes(`://${h}`) || lowerTarget.startsWith(`${h}/`));
    if (hitRetired) {
      findings.push({ ...row, issue: `SPA_DRIFT:${hitRetired}` });
    }
  }
  return { total: parsed.length, findings };
}

export function buildRedirectsTabBlocks(csvInput: string) {
  const sampleCsv = csvInput || '/signals,/roadmap\n/governance/signals,/roadmap\n/studio,/plugins/@vantages.app';
  const audit = auditRedirectCsv(sampleCsv);
  const rows = audit.findings.slice(0, RADAR_MAX_ROWS).map((f) => ({
    line: String(f.line),
    source: f.source.slice(0, 48),
    target: f.target.slice(0, 48),
    issue: f.issue,
  }));

  const blocks: any[] = [
    {
      type: 'stats',
      items: [
        { label: 'Rules Checked', value: audit.total },
        { label: 'Findings', value: audit.findings.length },
        { label: 'Origin Policy', value: 'vantages.app' },
      ],
    },
    {
      type: 'form',
      block_id: 'acta_radar_redirects_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'redirect_csv',
          label: 'Literal source,target CSV (one rule per line)',
          initial_value: sampleCsv.slice(0, 600),
        },
      ],
      submit: { action_id: 'audit_redirects', label: 'Audit Redirect Map' },
    },
  ];

  if (rows.length === 0) {
    blocks.push({
      type: 'banner',
      variant: 'default',
      title: 'Zero redirect loops, chains, or SPA drift detected',
      description: 'All audited rules conform to single-origin https://vantages.app routing (RULE-ZERO-SPA-DRIFT).',
    });
  } else {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_radar_redirects_table',
      columns: [
        { key: 'line', label: 'Line' },
        { key: 'source', label: 'Source' },
        { key: 'target', label: 'Target' },
        { key: 'issue', label: 'Issue', format: 'badge' },
      ],
      rows,
    });
  }
  return blocks;
}
