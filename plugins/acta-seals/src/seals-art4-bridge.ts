/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/seals-art4-bridge.ts
 * STAGE-SEN-598 (Etapa 2 P2 / F8): Minimal cross-plugin Art. 4 attestation status
 * lookup against `@vantages/acta-steward` public `attestation-status` route
 * (`https://vantages.app/_emdash/api/plugins/r_ieznhgeueemaotfd/attestation-status`).
 * Fail-safe: always degrades to `Art. 4: NOT_CHECKED` on network/timeout/error.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import { sha256HexWebCrypto } from './seals-helpers.js';

export type Art4ApproverStatus = 'ACTIVE' | 'EXPIRED' | 'NOT_CHECKED';

export interface ApproverArt4CheckResult {
  status: Art4ApproverStatus;
  expiresAt: string | null;
  subjectHash: string;
}

const STEWARD_STATUS_BASE =
  'https://vantages.app/_emdash/api/plugins/r_ieznhgeueemaotfd/attestation-status';
const BRIDGE_TIMEOUT_MS = 2500;

export async function fetchApproverArt4Status(
  ctx: any,
  approverIdentity: string,
): Promise<ApproverArt4CheckResult> {
  const normalized = String(approverIdentity || '').trim().toLowerCase();
  if (!normalized) {
    return { status: 'NOT_CHECKED', expiresAt: null, subjectHash: '' };
  }
  const subjectHash = await sha256HexWebCrypto(normalized);
  const fetchFn = ctx?.http?.fetch;
  if (typeof fetchFn !== 'function') {
    return { status: 'NOT_CHECKED', expiresAt: null, subjectHash };
  }
  const url = `${STEWARD_STATUS_BASE}?subject=${encodeURIComponent(subjectHash)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const fetchPromise = fetchFn(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
    void Promise.resolve(fetchPromise).catch(() => {});
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        try {
          controller?.abort();
        } catch {
          // ignore abort errors
        }
        reject(new Error('ART4_STATUS_TIMEOUT'));
      }, BRIDGE_TIMEOUT_MS);
    });
    const res: any = await Promise.race([fetchPromise, timeoutPromise]);
    if (!res || !res.ok) {
      return { status: 'NOT_CHECKED', expiresAt: null, subjectHash };
    }
    const body = typeof res.json === 'function' ? await res.json().catch(() => null) : null;
    if (!body || typeof body !== 'object') {
      return { status: 'NOT_CHECKED', expiresAt: null, subjectHash };
    }
    const expiresAt = typeof body.expiresAt === 'string' && body.expiresAt ? body.expiresAt : null;
    if (body.active === true || body.status === 'ACTIVE') {
      return { status: 'ACTIVE', expiresAt, subjectHash };
    }
    if (body.status === 'EXPIRED') {
      return { status: 'EXPIRED', expiresAt, subjectHash };
    }
    return { status: 'NOT_CHECKED', expiresAt, subjectHash };
  } catch {
    return { status: 'NOT_CHECKED', expiresAt: null, subjectHash };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function resolveApproverArt4Blocks(
  ctx: any,
  approverIdentity: string,
): Promise<any[]> {
  const check = await fetchApproverArt4Status(ctx, approverIdentity);
  const expSuffix = check.expiresAt ? ` (expires ${check.expiresAt.slice(0, 10)})` : '';
  return [
    {
      type: 'context',
      text: `Art. 4: ${check.status}${expSuffix} | Approver attestation check via Acta Steward (non-eIDAS governance record).`,
    },
  ];
}
