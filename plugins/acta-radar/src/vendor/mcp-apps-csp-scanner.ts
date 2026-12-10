/**
 * SEP-1865 MCP Apps Security, _meta.ui.csp & Visibility Scanner (`Acta-CMS/acta-radar`)
 *
 * Pure Web Crypto (`crypto.subtle`) static/manifest scanner. Zero `node:*` imports,
 * zero `@vos/core` imports, pure 7-bit ASCII. Pairs violations with EU AI Act Annex III
 * / Art. 14 / Art. 15 Cookbook Recipe (`recipe-art14-mcp-shell-filesystem-execution-guard`).
 *
 * SSoT: packages/vos-emdashcms-plugins/Acta-CMS/acta-radar/src/mcp-apps-csp-scanner.ts
 * Authority: Managing Partner / Vantages Applied AI
 */

export const MCP_APP_PROFILE_MIME = 'text/html;profile=mcp-app' as const;
export const MCP_APP_MAX_SINGLEFILE_BYTES = 10_485_760 as const; // 10 MiB
export const MCP_APP_REMEDIATION_RECIPE_SLUG =
  'recipe-art14-mcp-shell-filesystem-execution-guard' as const;

export type McpAppGapCode =
  | 'MCP_APP_INVALID_MIME_PROFILE'
  | 'MCP_APP_OVERSIZED_BUNDLE'
  | 'MCP_APP_MISSING_CSP'
  | 'MCP_APP_CSP_WILDCARD'
  | 'MCP_APP_UNSCOPED_TOOL_VISIBILITY';

export interface McpAppCspFinding {
  readonly targetId: string;
  readonly code: McpAppGapCode;
  readonly severity: 'high' | 'medium';
  readonly message: string;
  readonly cookbookRecipeSlug: typeof MCP_APP_REMEDIATION_RECIPE_SLUG;
}

export interface McpAppsCspAuditReportV1 {
  readonly schemaVersion: 'vos_mcp_apps_csp_audit.v1';
  readonly mcpAppsDetected: boolean;
  readonly status: 'pass' | 'fail' | 'not_applicable';
  readonly resourceCount: number;
  readonly appOnlyToolsChecked: number;
  readonly detectedGaps: readonly McpAppGapCode[];
  readonly findings: readonly McpAppCspFinding[];
  readonly cookbookRecipeSlug: typeof MCP_APP_REMEDIATION_RECIPE_SLUG;
  readonly rfc8785AuditHash: string;
}

function canonicalizeSimpleJcs(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeSimpleJcs(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs: string[] = [];
  for (const k of keys) {
    if (obj[k] !== undefined) {
      pairs.push(`${JSON.stringify(k)}:${canonicalizeSimpleJcs(obj[k])}`);
    }
  }
  return `{${pairs.join(',')}}`;
}

async function computeSha256Hex(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalizeSimpleJcs(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isPrivateOrLoopbackHostname(hostnameRaw: string): boolean {
  const host = hostnameRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const m172 = host.match(/^172\.(\d{1,3})\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  return false;
}

function isUnsafeCspEntry(raw: unknown): string | null {
  if (typeof raw !== 'string') return 'NON_STRING_CSP_DOMAIN';
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 'EMPTY_CSP_DOMAIN';
  if (/[\s;,'"`\\]/.test(trimmed)) {
    return 'INVALID_CSP_CHARACTER';
  }
  if (trimmed === '*' || trimmed === 'http://*' || trimmed === 'https://*' || trimmed.includes('*')) {
    return 'WILDCARD_ORIGIN';
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.includes('unsafe-eval')
  ) {
    return 'UNSAFE_SCHEME_OR_EVAL';
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'MALFORMED_ORIGIN_URL';
  }
  if (parsed.protocol !== 'https:') {
    return 'NON_HTTPS_ORIGIN';
  }
  if (parsed.origin.toLowerCase() !== trimmed) {
    return 'NON_CANONICAL_ORIGIN_WITH_PATH_OR_CREDS';
  }
  if (isPrivateOrLoopbackHostname(parsed.hostname)) {
    return 'SSRF_PRIVATE_OR_LOOPBACK_HOST';
  }
  return null;
}

function extractResourceList(manifestInput: unknown): Array<Record<string, unknown>> {
  if (!manifestInput || typeof manifestInput !== 'object') return [];
  const rec = manifestInput as Record<string, unknown>;
  const candidates: unknown[] = [];
  for (const key of ['resources', 'mcpApps', 'uiResources']) {
    if (Array.isArray(rec[key])) {
      candidates.push(...(rec[key] as unknown[]));
    }
  }
  if (rec.capabilities && typeof rec.capabilities === 'object') {
    const caps = rec.capabilities as Record<string, unknown>;
    for (const key of ['resources', 'mcpApps', 'uiResources']) {
      if (Array.isArray(caps[key])) {
        candidates.push(...(caps[key] as unknown[]));
      }
    }
  }
  return candidates.filter((item): item is Record<string, unknown> => {
    if (!item || typeof item !== 'object') return false;
    const r = item as Record<string, unknown>;
    const uri = typeof r.uri === 'string' ? r.uri : '';
    const mime = typeof r.mimeType === 'string' ? r.mimeType : '';
    const hasUiMeta = Boolean((r._meta as Record<string, unknown> | undefined)?.ui);
    return uri.startsWith('ui://') || mime.includes('mcp-app') || hasUiMeta;
  });
}

function extractToolsList(manifestInput: unknown): Array<Record<string, unknown>> {
  if (!manifestInput || typeof manifestInput !== 'object') return [];
  const rec = manifestInput as Record<string, unknown>;
  const rawTools: unknown[] = [];
  for (const key of ['tools', 'modelTools', 'appOnlyTools']) {
    if (Array.isArray(rec[key])) {
      rawTools.push(...(rec[key] as unknown[]));
    }
  }
  if (rec.capabilities && typeof rec.capabilities === 'object') {
    const caps = rec.capabilities as Record<string, unknown>;
    for (const key of ['tools', 'modelTools', 'appOnlyTools']) {
      if (Array.isArray(caps[key])) {
        rawTools.push(...(caps[key] as unknown[]));
      }
    }
  }
  return rawTools.filter((item): item is Record<string, unknown> =>
    Boolean(item && typeof item === 'object')
  );
}

export async function evaluateMcpAppsCspAndVisibility(
  manifestInput: unknown,
  options?: { readonly targetOrigin?: string }
): Promise<McpAppsCspAuditReportV1> {
  const resources = extractResourceList(manifestInput);
  const tools = extractToolsList(manifestInput);
  const findings: McpAppCspFinding[] = [];
  let appOnlyToolsChecked = 0;

  for (const res of resources) {
    const targetId = String(res.uri || res.name || 'ui://unknown');
    const mime = typeof res.mimeType === 'string' ? res.mimeType.trim() : '';
    if (mime !== MCP_APP_PROFILE_MIME) {
      findings.push({
        targetId,
        code: 'MCP_APP_INVALID_MIME_PROFILE',
        severity: 'high',
        message: `Expected mimeType "${MCP_APP_PROFILE_MIME}", observed "${mime || 'missing'}".`,
        cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
      });
    }

    const declaredBytes =
      typeof res.byteLength === 'number'
        ? res.byteLength
        : typeof res.sizeBytes === 'number'
          ? res.sizeBytes
          : typeof res.html === 'string'
            ? res.html.length
            : 0;
    if (declaredBytes > MCP_APP_MAX_SINGLEFILE_BYTES) {
      findings.push({
        targetId,
        code: 'MCP_APP_OVERSIZED_BUNDLE',
        severity: 'medium',
        message: `Singlefile HTML bundle size ${declaredBytes} exceeds ${MCP_APP_MAX_SINGLEFILE_BYTES} bytes.`,
        cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
      });
    }

    const meta = res._meta && typeof res._meta === 'object' ? (res._meta as Record<string, unknown>) : null;
    const uiMeta = meta?.ui && typeof meta.ui === 'object' ? (meta.ui as Record<string, unknown>) : null;
    const csp =
      uiMeta?.csp && typeof uiMeta.csp === 'object' && !Array.isArray(uiMeta.csp)
        ? (uiMeta.csp as Record<string, unknown>)
        : null;

    if (!csp || !Array.isArray(csp.connectDomains) || !Array.isArray(csp.resourceDomains)) {
      findings.push({
        targetId,
        code: 'MCP_APP_MISSING_CSP',
        severity: 'high',
        message: 'Missing _meta.ui.csp (connectDomains + resourceDomains arrays) sandbox allowlist metadata on ui:// resource.',
        cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
      });
    }
    if (csp) {
      for (const bucket of ['connectDomains', 'resourceDomains', 'frameDomains'] as const) {
        const list = csp[bucket];
        if (list === undefined) continue;
        if (!Array.isArray(list)) {
          findings.push({
            targetId,
            code: 'MCP_APP_CSP_WILDCARD',
            severity: 'high',
            message: `CSP bucket ${bucket} must be an array of exact HTTPS origins.`,
            cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
          });
          continue;
        }
        for (const entry of list) {
          const reason = isUnsafeCspEntry(entry);
          if (reason) {
            findings.push({
              targetId,
              code: 'MCP_APP_CSP_WILDCARD',
              severity: 'high',
              message: `Disallowed CSP ${bucket} entry "${String(entry)}" (${reason}).`,
              cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
            });
          }
        }
      }
    }
  }

  for (const tool of tools) {
    const toolName = String(tool.name || '');
    const meta = tool._meta && typeof tool._meta === 'object' ? (tool._meta as Record<string, unknown>) : null;
    const uiMeta = meta?.ui && typeof meta.ui === 'object' ? (meta.ui as Record<string, unknown>) : null;
    const rawVis = Array.isArray(tool.visibility)
      ? tool.visibility
      : Array.isArray(uiMeta?.visibility)
        ? (uiMeta?.visibility as unknown[])
        : null;
    const isAppTool =
      tool.appOnly === true ||
      uiMeta?.appOnly === true ||
      toolName.startsWith('app_');

    if (isAppTool) {
      appOnlyToolsChecked++;
      const normalized = Array.isArray(rawVis) ? rawVis.map((v) => String(v).trim().toLowerCase()) : [];
      const validAppOnly = normalized.length === 1 && normalized[0] === 'app';
      if (!validAppOnly) {
        findings.push({
          targetId: toolName || 'app_unknown',
          code: 'MCP_APP_UNSCOPED_TOOL_VISIBILITY',
          severity: 'high',
          message: `App-only tool "${toolName}" must declare visibility: ["app"] strictly isolated from model calls.`,
          cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
        });
      }
    }
  }

  const mcpAppsDetected = resources.length > 0 || appOnlyToolsChecked > 0;
  const detectedGaps = Array.from(new Set(findings.map((f) => f.code)));
  const status: McpAppsCspAuditReportV1['status'] = !mcpAppsDetected
    ? 'not_applicable'
    : detectedGaps.length === 0
      ? 'pass'
      : 'fail';

  const rfc8785AuditHash = await computeSha256Hex({
    schemaVersion: 'vos_mcp_apps_csp_audit.v1',
    targetOrigin: options?.targetOrigin || null,
    mcpAppsDetected,
    status,
    resourceCount: resources.length,
    appOnlyToolsChecked,
    detectedGaps,
  });

  return {
    schemaVersion: 'vos_mcp_apps_csp_audit.v1',
    mcpAppsDetected,
    status,
    resourceCount: resources.length,
    appOnlyToolsChecked,
    detectedGaps,
    findings,
    cookbookRecipeSlug: MCP_APP_REMEDIATION_RECIPE_SLUG,
    rfc8785AuditHash,
  };
}
