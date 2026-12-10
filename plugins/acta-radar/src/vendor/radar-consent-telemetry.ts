/**
 * packages/vos-emdashcms-plugins/Acta-CMS/acta-radar/src/radar-consent-telemetry.ts
 * STAGE-SEN-601: Pure Web-API Clean-Room Consent-Aware Telemetry & Zaraz RUM Evaluator.
 * Zero page-body persistence, zero PII storage, pure 7-bit ASCII, <= 180 LOC.
 *
 * Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI
 */

export type ConsentTelemetryPosture =
  | 'CONSENT_GATED_OR_ZERO_TRACKERS'
  | 'UNGATED_TELEMETRY_OBSERVED'
  | 'NOT_CHECKED';

export interface ConsentTelemetryEvaluationV1 {
  readonly posture: ConsentTelemetryPosture;
  readonly detectedBeacons: readonly string[];
  readonly detectedConsentGates: readonly string[];
  readonly recipeSlug: string | null;
  readonly notCheckedNote: string;
}

export const CONSENT_AWARE_RUM_RECIPE_SLUG =
  'recipe-cloudflare-zaraz-consent-aware-rum-emdash-governance-cms' as const;

const STATIC_NOT_CHECKED_NOTE =
  'Static HTTP probe only: live EEA/UK/CH geo-IP modal rendering and post-opt-in beacon execution remain NOT_CHECKED without a browser session.';

const UNSAMPLED_NOT_CHECKED_NOTE =
  'HTML body not sampled; dynamic geo-IP browser telemetry firing in EEA/UK/CH is NOT_CHECKED in HTTP-only probes.';

function extractScriptTags(html: string): string[] {
  const tags: string[] = [];
  const re = /<script\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && tags.length < 120) {
    tags.push(m[0]);
  }
  return tags;
}

function isScriptTagHeldForConsent(tag: string): boolean {
  return /\btype=["']text\/plain["']/i.test(tag) || /\bdata-cc(?:-[a-z]+)?=/i.test(tag);
}

function readHeaderString(
  headers: Headers | Readonly<Record<string, string>> | null | undefined,
  name: string,
): string {
  if (!headers) return '';
  if (typeof (headers as Headers).get === 'function') {
    return String((headers as Headers).get(name) || '');
  }
  const lower = name.toLowerCase();
  const rec = headers as Record<string, string>;
  return String(rec[name] || rec[lower] || '');
}

export function evaluateConsentAwareTelemetryPosture(
  headers: Headers | Readonly<Record<string, string>> | null | undefined,
  htmlSnippet: string | null | undefined,
): ConsentTelemetryEvaluationV1 {
  const html = typeof htmlSnippet === 'string' ? htmlSnippet : '';
  if (!html.trim()) {
    return {
      posture: 'NOT_CHECKED',
      detectedBeacons: [],
      detectedConsentGates: [],
      recipeSlug: null,
      notCheckedNote: UNSAMPLED_NOT_CHECKED_NOTE,
    };
  }

  const beacons = new Set<string>();
  const gates = new Set<string>();
  const scriptTags = extractScriptTags(html);

  let hasLiveRumBeacon = false;
  let hasLiveGoogleAnalytics = false;
  let hasLiveNonGoogleAnalytics = false;

  for (const tag of scriptTags) {
    const held = isScriptTagHeldForConsent(tag);
    if (/static\.cloudflareinsights\.com\/beacon\.min\.js/i.test(tag)) {
      beacons.add('Cloudflare RUM');
      if (!held) hasLiveRumBeacon = true;
    }
    if (/googletagmanager\.com\/(?:gtm|gtag)|google-analytics\.com/i.test(tag)) {
      beacons.add('Google Analytics / GTM');
      if (!held) hasLiveGoogleAnalytics = true;
    }
    if (/clarity\.ms|hotjar\.com|cdn\.matomo\.cloud|mixpanel\.com|cdn\.segment\.com/i.test(tag)) {
      beacons.add('Third-Party Analytics');
      if (!held) hasLiveNonGoogleAnalytics = true;
    }
    if (/\/cdn-cgi\/zaraz\//i.test(tag)) {
      beacons.add('Cloudflare Zaraz');
      gates.add('Cloudflare Zaraz');
    }
  }

  if (/zaraz\.consent(?:\.set|\.get)?/i.test(html)) {
    gates.add('Cloudflare Zaraz');
  }
  if (/cookie-consent\.js|data-cc=|type=["']text\/plain["'][^>]*data-cc/i.test(html)) {
    gates.add('EmDash Cookie Consent');
  }
  if (/\b__tcfapi\b/i.test(html)) {
    gates.add('IAB TCF');
  }
  if (/gtag\(\s*['"]consent['"]/i.test(html)) {
    gates.add('Google Consent Mode');
  }

  const cfBeaconHeader = readHeaderString(headers, 'nel') + ' ' + readHeaderString(headers, 'report-to');
  if (/cloudflareinsights\.com/i.test(cfBeaconHeader) && !beacons.has('Cloudflare RUM')) {
    beacons.add('Cloudflare RUM');
  }

  const hasEmDashAutoBlocker = gates.has('EmDash Cookie Consent');
  const hasGoogleConsentMode = gates.has('Google Consent Mode');
  const hasZarazOrTcf = gates.has('Cloudflare Zaraz') || gates.has('IAB TCF');
  const hasUngatedLiveTelemetry =
    (hasLiveRumBeacon && !hasEmDashAutoBlocker) ||
    (hasLiveNonGoogleAnalytics && !hasEmDashAutoBlocker && !hasZarazOrTcf) ||
    (hasLiveGoogleAnalytics && !hasEmDashAutoBlocker && !hasGoogleConsentMode && !hasZarazOrTcf);

  if (hasUngatedLiveTelemetry) {
    return {
      posture: 'UNGATED_TELEMETRY_OBSERVED',
      detectedBeacons: Array.from(beacons).sort(),
      detectedConsentGates: Array.from(gates).sort(),
      recipeSlug: CONSENT_AWARE_RUM_RECIPE_SLUG,
      notCheckedNote: STATIC_NOT_CHECKED_NOTE,
    };
  }

  return {
    posture: 'CONSENT_GATED_OR_ZERO_TRACKERS',
    detectedBeacons: Array.from(beacons).sort(),
    detectedConsentGates: Array.from(gates).sort(),
    recipeSlug: null,
    notCheckedNote: STATIC_NOT_CHECKED_NOTE,
  };
}
