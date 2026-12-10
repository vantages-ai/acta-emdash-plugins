/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-calculators/src/calculators-blocks.ts
 * STAGE-SEN-599: Block Kit UI builders for `@vantages/acta-calculators` v1.9.0
 * (Simulator | Quotes | Presets tabs + deterministic RFC 8785 quote table).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import {
  CALC_PLUGIN_ID,
  CALC_VERSION,
  CALCULATOR_PRESETS,
  type CalculatorQuoteRecord,
} from './calculators-crypto.js';

export type CalcAdminTab = 'simulator' | 'quotes' | 'presets';

const MAX_ROWS = 12;

function buildTabNavBlock(activeTab: CalcAdminTab): any {
  return {
    type: 'actions',
    elements: [
      {
        type: 'button',
        action_id: 'tab_simulator',
        label: 'Simulator',
        appearance: activeTab === 'simulator' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_quotes',
        label: 'Saved Quotes',
        appearance: activeTab === 'quotes' ? 'primary' : 'secondary',
      },
      {
        type: 'button',
        action_id: 'tab_presets',
        label: 'Statutory Presets',
        appearance: activeTab === 'presets' ? 'primary' : 'secondary',
      },
      {
        type: 'link',
        label: 'Open /calculators',
        target: { kind: 'external', url: 'https://vantages.app/calculators' },
        appearance: 'secondary',
      },
    ],
  };
}

export function buildCalculatorsAdminBlocks(params: {
  activeTab: CalcAdminTab;
  quotes: CalculatorQuoteRecord[];
  latestQuote: CalculatorQuoteRecord | null;
  corpusCount: number;
}): any[] {
  const { activeTab, quotes, latestQuote, corpusCount } = params;
  const blocks: any[] = [
    { type: 'header', text: 'AI Act Calculators & RFC 8785 Quote Simulator' },
    {
      type: 'context',
      text: `@vantages/acta-calculators (${CALC_PLUGIN_ID} v${CALC_VERSION}) | 0 Cr zero-debit preflight (1 EUR = 10 Cr). Corpus sample: ${corpusCount}. Stored quotes: ${quotes.length}.`,
    },
    buildTabNavBlock(activeTab),
  ];

  if (activeTab === 'simulator') {
    blocks.push({
      type: 'stats',
      items: [
        { label: 'Saved Quotes', value: quotes.length },
        { label: 'Parity Rate', value: '10 Cr / EUR' },
        { label: 'Credits Debited', value: 0 },
      ],
    });
    if (latestQuote) {
      blocks.push({
        type: 'banner',
        variant: 'default',
        title: `Quote ${latestQuote.quoteId} (${latestQuote.riskTier})`,
        description: `EUR ${latestQuote.eurAmount} = ${latestQuote.actaCredits} Cr | Ceiling EUR ${latestQuote.penaltyCeilingEur.toLocaleString('en-US')} | RFC 8785 SHA-256: ${latestQuote.rfc8785Sha256}`,
      });
    }
    blocks.push({
      type: 'form',
      block_id: 'calc_simulate_quote_form',
      fields: [
        {
          type: 'text_input',
          action_id: 'system_name',
          label: 'AI System Identifier',
          placeholder: 'underwriting-copilot-eu',
        },
        {
          type: 'select',
          action_id: 'risk_profile',
          label: 'EU AI Act Risk Tier Profile',
          initial_value: 'T1_MANDATORY',
          options: [
            { label: 'T1_MANDATORY (Annex III High-Risk)', value: 'T1_MANDATORY' },
            { label: 'T2_GOVERNED (Transparency / Art. 50)', value: 'T2_GOVERNED' },
            { label: 'T3_LOW_RISK (Minimal / Advisory)', value: 'T3_LOW_RISK' },
            { label: 'UNACCEPTABLE (Art. 5 Prohibited)', value: 'UNACCEPTABLE' },
          ],
        },
        {
          type: 'number_input',
          action_id: 'global_turnover_eur',
          label: 'Annual Global Turnover (EUR)',
          initial_value: 10000000,
        },
        {
          type: 'number_input',
          action_id: 'eur_amount',
          label: 'Quote Package Amount (EUR)',
          initial_value: 850,
        },
      ],
      submit: { action_id: 'simulate_quote', label: 'Compute RFC 8785 Quote (0 Cr)' },
    });
    return blocks;
  }

  if (activeTab === 'quotes') {
    if (quotes.length === 0) {
      blocks.push({
        type: 'section',
        text: 'No calculator_quotes persisted yet for this tenant. Run Simulator to generate a deterministic RFC 8785 quote.',
      });
      return blocks;
    }
    blocks.push({
      type: 'table',
      page_action_id: 'acta_calculators_quotes_table',
      columns: [
        { key: 'quoteId', label: 'Quote ID' },
        { key: 'systemName', label: 'System' },
        { key: 'riskTier', label: 'Risk Tier', format: 'badge' },
        { key: 'credits', label: 'Acta Credits' },
        { key: 'digest', label: 'RFC 8785 Prefix' },
      ],
      rows: quotes.slice(0, MAX_ROWS).map((q) => ({
        quoteId: q.quoteId,
        systemName: q.systemName,
        riskTier: q.riskTier,
        credits: `${q.actaCredits} Cr`,
        digest: q.rfc8785Sha256.slice(0, 16),
      })),
    });
    return blocks;
  }

  blocks.push({
    type: 'table',
    page_action_id: 'acta_calculators_page',
    columns: [
      { key: 'calculator', label: 'Simulator' },
      { key: 'basis', label: 'Statutory / Parity Basis' },
      { key: 'tier', label: 'Default Tier', format: 'badge' },
    ],
    rows: CALCULATOR_PRESETS.slice(0, MAX_ROWS).map((c) => ({
      calculator: c.name,
      basis: c.basis,
      tier: c.tier,
    })),
  });
  return blocks;
}
