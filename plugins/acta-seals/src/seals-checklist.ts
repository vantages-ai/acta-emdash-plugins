/**
 * Configurable Pre-Publish Checklist & AI/MCP Publish Gate for `@vantages/acta-seals` v1.10.1 (F7)
 * Adapted cleanly for EmDash 1.7.0 collections without excerpt false positives or negation bugs.
 * Pure Web API, zero node:* imports, pure 7-bit ASCII, < 180 LOC.
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

export type ChecklistGateMode = 'observe' | 'enforce';

export interface ChecklistEvaluationResult {
  readonly ok: boolean;
  readonly mode: ChecklistGateMode;
  readonly passed: string[];
  readonly warnings: string[];
  readonly blockingReasons: string[];
}

const BANNED_COMPLIANCE_CLAIMS = [
  'eu ai act certified',
  '100% compliant',
  'guaranteed compliant',
  'legally certified by eu',
  'official eu compliance certificate',
] as const;

const NEGATION_PREFIX_RE = /\b(?:not|never|no|without|neither|nor|cannot|can't|does not|doesn't|isn't|is not|non|avoid|prohibited|ban|banned)\b/i;

function extractFieldText(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (val && typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return '';
    }
  }
  return '';
}

export function findUnnegatedBannedClaims(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const phrase of BANNED_COMPLIANCE_CLAIMS) {
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      const idx = lower.indexOf(phrase, searchFrom);
      if (idx === -1) break;
      const prefixWindow = lower.slice(Math.max(0, idx - 32), idx);
      if (!NEGATION_PREFIX_RE.test(prefixWindow)) {
        hits.push(phrase);
        break;
      }
      searchFrom = idx + phrase.length;
    }
  }
  return hits;
}

export async function readChecklistAndMcpSettings(ctx: any): Promise<{
  checklistMode: ChecklistGateMode;
  holdAiMcpPublishes: boolean;
}> {
  const modeRaw = String((await ctx?.settings?.get?.('checklistMode').catch(() => 'observe')) || 'observe')
    .trim()
    .toLowerCase();
  const checklistMode: ChecklistGateMode = modeRaw === 'enforce' ? 'enforce' : 'observe';
  const holdRaw = await ctx?.settings?.get?.('holdAiMcpPublishes').catch(() => undefined);
  const holdAiMcpPublishes = holdRaw === undefined ? true : Boolean(holdRaw);
  return { checklistMode, holdAiMcpPublishes };
}

export function evaluatePrePublishChecklist(
  entryOrContent: any,
  options?: { checklistMode?: ChecklistGateMode; collection?: string },
): ChecklistEvaluationResult {
  const mode: ChecklistGateMode = options?.checklistMode === 'enforce' ? 'enforce' : 'observe';
  const obj = entryOrContent && typeof entryOrContent === 'object' ? entryOrContent : {};
  const data = obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data) ? obj.data : obj;

  const passed: string[] = [];
  const warnings: string[] = [];

  const title = extractFieldText(obj.title ?? data.title);
  if (title.length >= 3) {
    passed.push('title_present');
  } else {
    warnings.push('Checklist: missing or too-short title (>= 3 chars recommended).');
  }

  // Auto-detect optional fields so collections without `excerpt` never trigger false blocks (F7)
  if (Object.prototype.hasOwnProperty.call(data, 'excerpt') || Object.prototype.hasOwnProperty.call(obj, 'excerpt')) {
    const excerpt = extractFieldText(data.excerpt ?? obj.excerpt);
    if (excerpt.length >= 12) {
      passed.push('excerpt_present');
    } else {
      warnings.push('Checklist: excerpt field is present on schema but shorter than 12 chars.');
    }
  }

  const combinedText = [
    title,
    extractFieldText(data.summary),
    extractFieldText(data.excerpt),
    extractFieldText(data.body),
    extractFieldText(data.content),
    extractFieldText(data.description),
  ]
    .filter(Boolean)
    .join(' ');

  const bannedHits = findUnnegatedBannedClaims(combinedText);
  if (bannedHits.length === 0) {
    passed.push('no_unnegated_banned_claims');
  } else {
    warnings.push(`Checklist: banned compliance over-claim detected (${bannedHits.join(', ')}).`);
  }

  const blockingReasons = mode === 'enforce' ? [...warnings] : [];
  return {
    ok: blockingReasons.length === 0,
    mode,
    passed,
    warnings,
    blockingReasons,
  };
}

export function isAutomatedAiMcpPublish(event: any): boolean {
  const originSource = String(event?.origin?.source || event?.origin || '').trim().toLowerCase();
  if (originSource === 'mcp' || originSource === 'ai' || originSource === 'agent') return true;
  const actor = event?.actor || {};
  if (actor.isAiAgent === true || actor.isAgent === true) return true;
  const rawRole = String(actor?.role ?? '').trim().toLowerCase();
  const roleNum = typeof actor?.role === 'number' ? actor.role : /^\d+$/.test(rawRole) ? Number(rawRole) : null;
  const roleLevel = Number(actor?.roleLevel ?? roleNum ?? (rawRole === 'contributor' ? 20 : 0));
  return roleLevel > 0 && roleLevel < 40;
}
