/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-seals/src/safe-run.ts
 * STAGE-SEN-591 (R1 / P0-02): Fail-closed runtime envelope so content:beforePublish
 * and Block Kit admin/editor routes never surface opaque unhandled exceptions.
 *
 * Pure Web Standards, zero node:* or @vos/* imports, pure 7-bit ASCII.
 */

function clampSafeReason(raw: string): string {
  const ascii = String(raw || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = ascii || 'Acta Gate: publish blocked pending human review.';
  return safe.length > 500 ? safe.slice(0, 500) : safe;
}

function logSafeError(ctx: any, code: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err || 'unknown_error');
  try {
    ctx?.log?.error?.(`[acta-seals] ${code}: ${msg}`);
  } catch {
    // Non-blocking logger failure
  }
}

export async function safeRunPolicyHook<T>(
  code: string,
  fn: () => Promise<T>,
  ctx?: any,
): Promise<T | { cancel: true; reason: string }> {
  try {
    return await fn();
  } catch (err) {
    logSafeError(ctx, code, err);
    return {
      cancel: true,
      reason: clampSafeReason(`Acta Gate internal error ${code}; Steward may retry.`),
    };
  }
}

export async function safeRunBlockRoute<T>(
  code: string,
  fn: () => Promise<T>,
  ctx?: any,
): Promise<
  | T
  | {
      blocks: Array<Record<string, unknown>>;
      toast: { type: 'error'; message: string };
    }
> {
  try {
    return await fn();
  } catch (err) {
    logSafeError(ctx, code, err);
    return {
      blocks: [
        {
          type: 'banner',
          variant: 'alert',
          title: 'ACTA_INTERNAL_ERROR',
          description: `Internal error ${code}. Retry or contact your Steward.`,
        },
      ],
      toast: {
        type: 'error',
        message: `Internal error ${code}`,
      },
    };
  }
}

export async function safeRunNonBlockingHook(
  code: string,
  fn: () => Promise<void>,
  ctx?: any,
): Promise<void> {
  try {
    await fn();
  } catch (err) {
    logSafeError(ctx, code, err);
  }
}

export async function safeRunJsonRoute<T>(
  code: string,
  fn: () => Promise<T>,
  ctx?: any,
): Promise<T | { ok: false; statusCode: 500; error: string }> {
  try {
    return await fn();
  } catch (err) {
    logSafeError(ctx, code, err);
    return {
      ok: false,
      statusCode: 500,
      error: code,
    };
  }
}
