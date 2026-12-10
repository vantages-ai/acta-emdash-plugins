/**
 * HTTP Snapshot Fetch, Redirect Guard & Capability Extraction Helpers
 * Extracted from `./endpoint-radar-scanner.js` (< 700 LOC Ring 1).
 */

import type { ProbeFetchSnapshot } from './readiness-report-builder.js';

export function collectSelectedHeaders(headers: Headers): Record<string, string> {
  const keys = [
    'content-type',
    'content-length',
    'strict-transport-security',
    'content-security-policy',
    'x-content-type-options',
    'link',
    'content-signal',
    'content-signals',
    'x-content-signals',
    'x-llms-generator',
    'x-ai-generated',
    'x-vos-transparency',
    'vary',
    'cf-ray',
    'cache-control',
  ];
  const out: Record<string, string> = {};
  for (const k of keys) {
    const val = headers.get(k);
    if (val) out[k] = val.slice(0, 400);
  }
  return out;
}

export async function readBoundedText(response: Response, maxBytes = 32768): Promise<string> {
  if (!response.body || typeof response.body.getReader !== 'function') {
    try {
      const txt = await response.text();
      return txt.length > maxBytes ? txt.slice(0, maxBytes) : txt;
    } catch {
      return '';
    }
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let output = '';
  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - totalBytes;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      output += decoder.decode(slice, { stream: true });
      totalBytes += slice.byteLength;
      if (totalBytes >= maxBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
    output += decoder.decode();
    return output;
  } catch {
    await reader.cancel().catch(() => {});
    return output;
  }
}

export function tryParseJson(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export function emptySnapshot(pathLabel: string, userAgent: string, error: string | null): ProbeFetchSnapshot {
  return {
    path: pathLabel,
    httpStatus: 0,
    latencyMs: 0,
    error,
    requestHeaders: {
      accept: 'application/json, text/plain;q=0.9, text/html;q=0.8',
      'user-agent': userAgent,
    },
    responseHeaders: {},
    bodyText: '',
    jsonBody: null,
  };
}

function pushCapEntry(caps: string[], item: unknown): void {
  if (typeof item === 'string' && item.trim()) {
    caps.push(item.trim());
    return;
  }
  if (item && typeof item === 'object') {
    const rec = item as Record<string, unknown>;
    const idVal = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const nameVal = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : '';
    if (idVal) caps.push(idVal);
    else if (nameVal) caps.push(nameVal);
  }
}

export function extractCapabilitiesFromJson(doc: unknown): {
  capabilities: string[];
  version: string | null;
  role: string | null;
} {
  if (!doc || typeof doc !== 'object') {
    return { capabilities: [], version: null, role: null };
  }
  const obj = doc as Record<string, unknown>;
  const caps: string[] = [];
  if (Array.isArray(obj.capabilities)) {
    for (const item of obj.capabilities) {
      pushCapEntry(caps, item);
    }
  } else if (obj.capabilities && typeof obj.capabilities === 'object') {
    for (const [k, v] of Object.entries(obj.capabilities as Record<string, unknown>)) {
      if (v === true && k.trim()) caps.push(k.trim());
    }
  }
  for (const extraKey of ['skills', 'tools'] as const) {
    const extra = obj[extraKey];
    if (Array.isArray(extra)) {
      for (const item of extra) pushCapEntry(caps, item);
    }
  }
  const version =
    typeof obj.protocol_version === 'string'
      ? obj.protocol_version
      : typeof obj.version === 'string'
        ? obj.version
        : typeof obj.protocolVersion === 'string'
          ? obj.protocolVersion
          : typeof obj.poppyVersion === 'string'
            ? obj.poppyVersion
            : null;
  let role: string | null = null;
  if (obj.identity && typeof obj.identity === 'object') {
    const idObj = obj.identity as Record<string, unknown>;
    if (typeof idObj.role === 'string') {
      role = idObj.role;
    } else if (typeof idObj.name === 'string') {
      role = idObj.name;
    }
  }
  if (!role && obj.organization && typeof obj.organization === 'object') {
    const orgObj = obj.organization as Record<string, unknown>;
    if (typeof orgObj.name === 'string') {
      role = orgObj.name;
    }
  }
  if (!role && typeof obj.role === 'string') {
    role = obj.role;
  } else if (!role && typeof obj.name === 'string') {
    role = obj.name;
  }
  return { capabilities: caps, version, role };
}
