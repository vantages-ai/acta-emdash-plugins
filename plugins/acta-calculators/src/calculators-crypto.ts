/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-calculators/src/calculators-crypto.ts
 * STAGE-SEN-599: Pure Web Crypto RFC 8785 JCS + deterministic quote engine for
 * `@vantages/acta-calculators` (`r_ent2fncidz5hik4m`, v1.9.0).
 * Pure 7-bit ASCII, zero node:* or @vos/core imports, strictly 0 Cr zero-debit.
 */

export const CALC_PLUGIN_ID = 'r_ent2fncidz5hik4m';
export const CALC_VERSION = '1.9.0';
export const PARITY_EUR_TO_CREDITS = 10;

export type RiskTier = 'UNACCEPTABLE' | 'T1_MANDATORY' | 'T2_GOVERNED' | 'T3_LOW_RISK';

export interface CalculatorQuoteRecord {
  id: string;
  quoteId: string;
  tenantId: string;
  pluginId: string;
  pluginVersion: string;
  systemName: string;
  riskTier: RiskTier;
  penaltyBasis: string;
  penaltyPctTurnover: number;
  penaltyCapEur: number;
  penaltyCeilingEur: number;
  globalTurnoverEur: number;
  eurAmount: number;
  actaCredits: number;
  parityEurToCredits: number;
  quoteOnly: true;
  creditsDebited: 0;
  rfc8785Sha256: string;
  createdAt: string;
}

export const CALCULATOR_PRESETS = [
  { name: 'EU AI Act 4-Tier Risk Classifier', basis: 'Annex III / Art. 6', tier: 'T1_MANDATORY' },
  { name: 'Art. 99 Penalty Ceiling Estimator', basis: '7% / EUR 35M', tier: 'T1_MANDATORY' },
  { name: 'Actuarial Insurance Exposure Delta', basis: '-55% max bps', tier: 'T2_GOVERNED' },
  { name: 'Acta Credits Quote Simulator', basis: '10 Cr = 1 EUR', tier: 'T3_LOW_RISK' },
];

export function canonicalJcs(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? JSON.stringify(value) : 'null';
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJcs(item)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJcs(obj[k])).join(',') + '}';
  }
  return 'null';
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isTruthyFlag(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === 'true' || clean === '1';
  }
  return false;
}

export function classifyRiskTier(input: {
  prohibited?: unknown;
  annexIII?: unknown;
  limitedRisk?: unknown;
  minimalRisk?: unknown;
  riskProfile?: unknown;
}): RiskTier {
  const profile = String(input.riskProfile || '').trim().toUpperCase();
  if (isTruthyFlag(input.prohibited) || profile === 'UNACCEPTABLE' || profile === 'PROHIBITED') {
    return 'UNACCEPTABLE';
  }
  if (isTruthyFlag(input.annexIII) || profile === 'T1_MANDATORY' || profile === 'HIGH_RISK') {
    return 'T1_MANDATORY';
  }
  if (isTruthyFlag(input.minimalRisk) || profile === 'T3_LOW_RISK' || profile === 'MINIMAL') {
    return 'T3_LOW_RISK';
  }
  if (isTruthyFlag(input.limitedRisk) || profile === 'T2_GOVERNED' || profile === 'LIMITED') {
    return 'T2_GOVERNED';
  }
  return 'T2_GOVERNED';
}

export function getPenaltySpec(tier: RiskTier): {
  basis: string;
  pct: number;
  capEur: number;
} {
  if (tier === 'UNACCEPTABLE') {
    return { basis: 'Art. 99(3): 7% turnover or EUR 35M', pct: 0.07, capEur: 35_000_000 };
  }
  if (tier === 'T1_MANDATORY') {
    return { basis: 'Art. 99(4): 3% turnover or EUR 15M', pct: 0.03, capEur: 15_000_000 };
  }
  if (tier === 'T2_GOVERNED') {
    return { basis: 'Art. 99(5): 1.5% turnover or EUR 7.5M (proportional tier)', pct: 0.015, capEur: 7_500_000 };
  }
  return { basis: 'Art. 99(5): 1% turnover or EUR 1.5M (SME / minimal baseline)', pct: 0.01, capEur: 1_500_000 };
}

function readQueryBoolean(req: any, key: string): string | undefined {
  try {
    const u = req?.url ? new URL(req.url) : null;
    const v = u?.searchParams?.get(key);
    return v !== null && v !== undefined ? v : undefined;
  } catch {
    return undefined;
  }
}

export async function computeCalculatorQuote(
  input: Record<string, unknown>,
  tenantId: string,
  req?: any,
): Promise<CalculatorQuoteRecord> {
  const safeTenant = String(tenantId || 'default').trim() || 'default';
  const rawSystemName = input.systemName ?? readQueryBoolean(req, 'systemName') ?? 'governed-ai-system';
  const systemName = String(rawSystemName).trim().slice(0, 120) || 'governed-ai-system';
  const riskTier = classifyRiskTier({
    prohibited: input.prohibited ?? readQueryBoolean(req, 'prohibited'),
    annexIII: input.annexIII ?? readQueryBoolean(req, 'annexIII'),
    limitedRisk: input.limitedRisk ?? readQueryBoolean(req, 'limitedRisk'),
    minimalRisk: input.minimalRisk ?? readQueryBoolean(req, 'minimalRisk'),
    riskProfile: input.riskProfile ?? readQueryBoolean(req, 'riskProfile'),
  });
  const penaltySpec = getPenaltySpec(riskTier);
  const rawTurnoverInput = input.globalTurnoverEur ?? readQueryBoolean(req, 'globalTurnoverEur') ?? 0;
  const rawTurnover = Number(rawTurnoverInput);
  const globalTurnoverEur = Number.isFinite(rawTurnover) && rawTurnover > 0 ? Math.round(rawTurnover) : 0;
  const turnoverPenalty = Math.round(globalTurnoverEur * penaltySpec.pct);
  const penaltyCeilingEur = Math.max(penaltySpec.capEur, turnoverPenalty);
  const rawEurInput = input.eurAmount ?? readQueryBoolean(req, 'eurAmount');
  const rawEur = rawEurInput === undefined || rawEurInput === '' ? 850 : Number(rawEurInput);
  const eurAmount = Number.isFinite(rawEur) && rawEur >= 0 ? Math.round(rawEur * 100) / 100 : 850;
  const actaCredits = Math.round(eurAmount * PARITY_EUR_TO_CREDITS);

  const canonicalPayload = {
    pluginId: CALC_PLUGIN_ID,
    pluginVersion: CALC_VERSION,
    tenantId: safeTenant,
    systemName,
    riskTier,
    penaltyBasis: penaltySpec.basis,
    penaltyCeilingEur,
    globalTurnoverEur,
    eurAmount,
    actaCredits,
    parityEurToCredits: PARITY_EUR_TO_CREDITS,
    quoteOnly: true,
    creditsDebited: 0,
  };
  const rfc8785Sha256 = await sha256Hex(canonicalJcs(canonicalPayload));
  const quoteId = `qt_${rfc8785Sha256.slice(0, 16)}`;

  return {
    id: `${safeTenant}:${quoteId}`,
    quoteId,
    tenantId: safeTenant,
    pluginId: CALC_PLUGIN_ID,
    pluginVersion: CALC_VERSION,
    systemName,
    riskTier,
    penaltyBasis: penaltySpec.basis,
    penaltyPctTurnover: Math.round(penaltySpec.pct * 1000) / 10,
    penaltyCapEur: penaltySpec.capEur,
    penaltyCeilingEur,
    globalTurnoverEur,
    eurAmount,
    actaCredits,
    parityEurToCredits: PARITY_EUR_TO_CREDITS,
    quoteOnly: true,
    creditsDebited: 0,
    rfc8785Sha256,
    createdAt: new Date().toISOString(),
  };
}
