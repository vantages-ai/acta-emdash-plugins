/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-submissions-ui.ts
 * STAGE-SEN-592: Native Block Kit UI builders (`Submissions` & `Push Settings`)
 * for `@vantages/acta-seals` v1.9.0.
 *
 * Pure Web Standards, zero `node:*` imports, pure 7-bit ASCII, <= 700 LOC.
 */

import { MAX_ROWS, PLUGIN_ID, isStewardActor } from './seals-helpers.js';
import {
  DEFAULT_CLEARINGHOUSE_PING_ENDPOINT,
  FALLBACK_COLLECTIONS,
  type GovernancePushSettings,
  getSubmissionsStore,
  handleResubmitAllGoverned,
  readPushSettings,
  savePushSettings,
} from './seals-submissions.js';

export function buildSubmissionsTabBlocks(
  submissions: any[],
  navActions: any,
  nowIso: string,
) {
  const cutoffMs = (Date.parse(nowIso) || Date.now()) - 7 * 86_400_000;
  let success7d = 0;
  let failed7d = 0;
  for (const s of submissions) {
    const t = Date.parse(String(s?.submittedAt || '')) || 0;
    if (t < cutoffMs) continue;
    if (s?.status === 'FAILED') failed7d += 1;
    else success7d += 1;
  }

  const blocks: any[] = [
    { type: 'header', text: 'Submissions' },
    navActions,
    {
      type: 'stats',
      items: [
        { label: 'Successful, 7 days', value: success7d },
        { label: 'Failed, 7 days', value: failed7d },
      ],
    },
    {
      type: 'actions',
      elements: [
        { type: 'button', action_id: 'resubmit_all_governed', label: 'Resubmit all governed URLs', style: 'primary' },
        { type: 'button', action_id: 'tab_push_settings', label: 'Settings' },
      ],
    },
  ];

  const rows = submissions.slice(0, MAX_ROWS).map((s) => ({
    url: String(s?.url || `${s?.collection || 'posts'}:${s?.entryId || 'entry'}`),
    event: String(s?.eventType || 'UPSERT_GUARDED'),
    digest: String(s?.contentDigestSha256 || '').slice(0, 12) || '-',
    status: s?.httpStatus ? `${s.status} (${s.httpStatus})` : String(s?.status || 'LOCAL_ONLY'),
    time: String(s?.submittedAt || '-').slice(0, 19).replace('T', ' '),
  }));

  if (rows.length === 0) {
    blocks.push({
      type: 'empty',
      title: 'Nothing submitted yet.',
      description: 'Published, unpublished, deleted, and drifted governance receipts appear here automatically.',
      size: 'base',
    });
  } else {
    blocks.push({
      type: 'table',
      page_action_id: 'acta_seals_submissions',
      columns: [
        { key: 'url', label: 'URL' },
        { key: 'event', label: 'Event', format: 'badge' },
        { key: 'digest', label: 'Digest', format: 'code' },
        { key: 'status', label: 'Receipt', format: 'badge' },
        { key: 'time', label: 'Time' },
      ],
      rows,
    });
  }
  return blocks;
}

export async function buildPushSettingsTabBlocks(
  ctx: any,
  pushSettings: GovernancePushSettings,
  navActions: any,
) {
  let rawCols: any[] = [];
  try {
    if (typeof ctx?.schema?.listCollections === 'function') {
      const listed = await ctx.schema.listCollections();
      if (Array.isArray(listed) && listed.length > 0) rawCols = listed;
    }
  } catch {
    rawCols = [];
  }
  const sourceCols = rawCols.length > 0 ? rawCols : FALLBACK_COLLECTIONS;
  const colOptions = sourceCols
    .map((c: any) => {
      const slug = String(c?.slug || c?.name || '').trim().toLowerCase();
      if (!slug) return null;
      const labelName = String(c?.label || c?.name || slug).trim();
      return { label: `${labelName} (${slug})`, value: slug };
    })
    .filter(Boolean)
    .slice(0, 24) as Array<{ label: string; value: string }>;

  const validValues = new Set(colOptions.map((o) => o.value));
  const initialCols = pushSettings.pushCollections.filter((c) => validValues.has(c));

  return [
    { type: 'header', text: 'Governance Push Settings' },
    navActions,
    {
      type: 'banner',
      variant: pushSettings.submitGovernancePings ? 'default' : 'alert',
      title: pushSettings.submitGovernancePings ? 'Submitting active' : 'Not submitting',
      description: pushSettings.submitGovernancePings
        ? 'Instant RFC 8785 state transitions push to https://vantages.app.'
        : 'Governance push is turned off (Starter Local Zero-Egress mode).',
    },
    {
      type: 'form',
      block_id: 'push_settings',
      fields: [
        {
          type: 'toggle',
          action_id: 'submitGovernancePings',
          label: 'Submit governed URLs & digests',
          initial_value: pushSettings.submitGovernancePings,
        },
        {
          type: 'text_input',
          action_id: 'domainVerificationKey',
          label: 'Key',
          initial_value: pushSettings.domainVerificationKey,
        },
        {
          type: 'select',
          action_id: 'clearinghouseEndpoint',
          label: 'Endpoint',
          initial_value: pushSettings.clearinghouseEndpoint,
          options: [
            { label: 'vantages.app Clearinghouse (RFC 8785 + Sigil + AI Search)', value: DEFAULT_CLEARINGHOUSE_PING_ENDPOINT },
            { label: 'Local Zero-Egress Ledger Only', value: 'local' },
          ],
        },
        {
          type: 'checkbox',
          action_id: 'pushCollections',
          label: 'Collections (none checked = all)',
          options: colOptions,
          initial_value: initialCols,
        },
        {
          type: 'text_input',
          action_id: 'siteUrl',
          label: 'Site URL',
          initial_value: pushSettings.siteUrl,
          placeholder: 'https://vantages.app',
        },
        {
          type: 'text_input',
          action_id: 'governanceUrlRules',
          label: 'URL rules (advanced)',
          multiline: true,
          initial_value: pushSettings.governanceUrlRules,
        },
      ],
      submit: { action_id: 'save_push_settings', label: 'Save' },
    },
    {
      type: 'context',
      text: 'One rule per line: <collection> <locale|*> <pattern|-> [conditions]. Placeholders {slug}, {id}, {locale}; - = exclude. Conditions: field=value, field!=value, field, !field.',
    },
    {
      type: 'fields',
      fields: [
        { label: 'Key file must return the key at', value: `${pushSettings.siteUrl}/${pushSettings.domainVerificationKey}.txt` },
        { label: 'Plugin intake route', value: `${pushSettings.siteUrl}/_emdash/api/plugins/${PLUGIN_ID}/ping-intake` },
      ],
    },
    {
      type: 'actions',
      elements: [{ type: 'button', action_id: 'tab_submissions', label: 'Submissions' }],
    },
  ];
}

export async function handleSubmissionsAdminAction(params: {
  ctx: any;
  input: any;
  user: any;
  pagePath: string;
  navActions: any;
  nowIso: string;
}): Promise<{ blocks: any[]; toast?: { type: 'success' | 'error' | 'info'; message: string } } | null> {
  const { ctx, input, user, pagePath, navActions, nowIso } = params;
  const act = String(input?.action_id || '').trim();

  if (input?.type === 'form_submit' && act === 'save_push_settings') {
    if (!isStewardActor(user)) {
      const ps = await readPushSettings(ctx);
      return {
        blocks: await buildPushSettingsTabBlocks(ctx, ps, navActions),
        toast: { type: 'error', message: 'Role 50 Steward required to modify Governance Push settings.' },
      };
    }
    const saved = await savePushSettings(ctx, input?.values || {});
    return {
      blocks: await buildPushSettingsTabBlocks(ctx, saved, navActions),
      toast: { type: 'success', message: 'Governance push settings saved.' },
    };
  }

  if (act === 'resubmit_all_governed') {
    const res = await handleResubmitAllGoverned(ctx, user);
    const submissions = await getSubmissionsStore(ctx).listAll(100);
    return {
      blocks: buildSubmissionsTabBlocks(submissions, navActions, nowIso),
      toast: { type: res.ok ? 'success' : 'error', message: res.message },
    };
  }

  if (pagePath === '/submissions') {
    const submissions = await getSubmissionsStore(ctx).listAll(100);
    return { blocks: buildSubmissionsTabBlocks(submissions, navActions, nowIso) };
  }

  if (pagePath === '/push-settings') {
    const ps = await readPushSettings(ctx);
    return { blocks: await buildPushSettingsTabBlocks(ctx, ps, navActions) };
  }

  return null;
}
