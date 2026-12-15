/**
 * packages/vos-emdashcms-plugins/registry-bundles/acta-steward/src/steward-ask-index.ts
 * STAGE-SEN-605 (P1-S3): Portable Ask AI D1 storage indexing, rate limiting,
 * optional BYOK synthesis, and deterministic cited fallback for `@vantages/acta-steward`.
 * Pure 7-bit ASCII, zero node:* or @vos/core imports.
 */

import { canonicalJcs, sha256Hex, type StewardSettings } from './steward-crypto.js';

export interface StewardIndexedDoc {
  id: string;
  collection: string;
  slug: string;
  title: string;
  snippet: string;
  url: string;
  digestSha256: string;
  updatedAt: string;
}

export interface StewardAskResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  query: string;
  mode: 'byok_synthesized' | 'deterministic_cited_fallback';
  answer: string;
  citations: Array<{ title: string; collection: string; slug: string; url: string; digestSha256: string }>;
  rfc8785RetrievalDigest: string;
  disclaimer: string;
  creditsDebited: 0;
}

const ASK_DISCLAIMER =
  'Informational governance guidance only; not legal advice, not an audit determination, and not a guarantee of compliance.';

function getStorageCol(ctx: any, name: string): any {
  return ctx?.storage?.[name] || (typeof ctx?.storage?.collection === 'function' ? ctx.storage.collection(name) : null);
}

async function putIdx(col: any, key: string, val: unknown): Promise<void> {
  if (!col) return;
  if (typeof col.put === 'function') await col.put(key, val);
  else if (typeof col.set === 'function') await col.set(key, val);
}

function unwrap(item: any): any {
  if (!item || typeof item !== 'object') return null;
  return item.data !== undefined ? item.data : item.value !== undefined ? item.value : item;
}

function extractEntryText(entry: any): string {
  const data = entry?.data && typeof entry.data === 'object' ? entry.data : entry || {};
  const parts: string[] = [];
  for (const field of ['title', 'summary', 'description', 'excerpt', 'body', 'content', 'markdown']) {
    const val = data[field];
    if (typeof val === 'string' && val.trim()) parts.push(val.trim());
  }
  return parts
    .join(' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

export async function indexEntryForStewardAsk(
  ctx: any,
  collection: string,
  entry: any,
  siteOrigin = 'https://vantages.app',
): Promise<boolean> {
  const colName = String(collection || 'posts').trim().toLowerCase();
  const id = String(entry?.id || entry?.data?.id || entry?.slug || '').trim();
  const status = String(entry?.status || entry?.data?.status || '').trim().toLowerCase();
  if (!id) return false;
  if (status !== 'published') {
    await removeEntryFromStewardAsk(ctx, colName, id);
    return false;
  }
  const rawSlug = String(entry?.slug || entry?.data?.slug || id).trim();
  const slug =
    rawSlug
      .replace(/[^a-z0-9/_-]/gi, '-')
      .replace(/\/+/g, '/')
      .replace(/^\/+|\/+$/g, '') || id.replace(/[^a-z0-9_-]/gi, '-') || 'entry';
  const title = String(entry?.title || entry?.data?.title || slug).trim().slice(0, 140);
  const snippet = extractEntryText(entry) || title;
  const digestSha256 = await sha256Hex(canonicalJcs({ collection: colName, id, slug, title, snippet }));
  const baseOrigin = String(siteOrigin || 'https://vantages.app').replace(/\/+$/, '');
  const pathPrefix = colName === 'pages' ? '' : `/${colName}`;
  const doc: StewardIndexedDoc = {
    id: `${colName}:${id}`,
    collection: colName,
    slug,
    title,
    snippet,
    url: `${baseOrigin}${pathPrefix}/${slug}`.replace(/\/+/g, '/').replace('https:/', 'https://'),
    digestSha256,
    updatedAt: new Date().toISOString(),
  };
  await putIdx(getStorageCol(ctx, 'steward_search_index'), doc.id, doc);
  return true;
}

export async function removeEntryFromStewardAsk(ctx: any, collection: string, entryId: string): Promise<void> {
  const col = getStorageCol(ctx, 'steward_search_index');
  const key = `${String(collection || 'posts').toLowerCase()}:${String(entryId || '').trim()}`;
  if (col && typeof col.delete === 'function') await col.delete(key).catch(() => {});
}

export async function checkStewardAskRateLimit(
  ctx: any,
  actorKey: string,
  maxPerMinute = 20,
): Promise<{ allowed: boolean; count: number; limit: number }> {
  const cleanKey = String(actorKey || 'anonymous').trim().toLowerCase().slice(0, 80) || 'anonymous';
  const col = getStorageCol(ctx, 'steward_rate_limits');
  if (!col || typeof col.get !== 'function') return { allowed: true, count: 0, limit: maxPerMinute };
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const key = `rl:${(await sha256Hex(cleanKey)).slice(0, 24)}`;
  const cur = unwrap(await col.get(key).catch(() => null));
  const nextCount = cur?.minuteBucket === minuteBucket ? Number(cur.count || 0) + 1 : 1;
  await putIdx(col, key, { actorKey: cleanKey, minuteBucket, count: nextCount, updatedAt: new Date().toISOString() });
  return { allowed: nextCount <= maxPerMinute, count: nextCount, limit: maxPerMinute };
}

async function listIndexedDocs(ctx: any, siteOrigin: string): Promise<StewardIndexedDoc[]> {
  const col = getStorageCol(ctx, 'steward_search_index');
  let docs: StewardIndexedDoc[] = [];
  if (col && typeof col.query === 'function') {
    const res = await col.query({ limit: 50 }).catch(() => null);
    const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
    docs = items.map(unwrap).filter(Boolean);
  }
  if (docs.length === 0 && col && typeof col.list === 'function') {
    const res = await col.list({ limit: 50 }).catch(() => null);
    const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
    docs = items.map(unwrap).filter(Boolean);
  }
  if (docs.length === 0 && typeof ctx?.content?.list === 'function') {
    for (const c of ['docs', 'posts', 'pages', 'listings', 'atlas', 'sigils']) {
      const listed = await ctx.content.list(c, { where: { status: 'published' }, limit: 6 }).catch(() => null);
      const rows = Array.isArray(listed) ? listed : Array.isArray(listed?.items) ? listed.items : [];
      for (const row of rows) {
        const title = String(row?.title || row?.data?.title || row?.slug || 'Untitled');
        const slug = String(row?.slug || row?.data?.slug || row?.id || 'entry');
        const snippet = extractEntryText(row) || title;
        docs.push({
          id: `${c}:${String(row?.id || slug)}`,
          collection: c,
          slug,
          title,
          snippet,
          url: `${siteOrigin.replace(/\/+$/, '')}/${c === 'pages' ? slug : `${c}/${slug}`}`,
          digestSha256: await sha256Hex(canonicalJcs({ collection: c, slug, title })),
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }
  return docs;
}

export async function answerStewardGroundedQuery(
  ctx: any,
  rawQuery: string,
  settings: StewardSettings & { aiProvider?: string; aiModel?: string; siteOrigin?: string; publicAskEnabled?: boolean },
  aiApiKey?: string | null,
): Promise<StewardAskResult> {
  const query = String(rawQuery || '').replace(/[^\x20-\x7E]/g, ' ').trim().slice(0, 500);
  if (!query) {
    return {
      ok: false,
      statusCode: 400,
      error: 'QUERY_REQUIRED',
      query: '',
      mode: 'deterministic_cited_fallback',
      answer: 'Provide a governance or compliance question.',
      citations: [],
      rfc8785RetrievalDigest: await sha256Hex('empty'),
      disclaimer: ASK_DISCLAIMER,
      creditsDebited: 0,
    };
  }
  const siteOrigin = settings.siteOrigin || 'https://vantages.app';
  const docs = await listIndexedDocs(ctx, siteOrigin);
  const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  const scored = docs
    .map((d) => {
      const hay = `${d.title} ${d.snippet} ${d.slug}`.toLowerCase();
      const score = terms.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
      return { doc: d, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.doc);

  const citations = scored.map((d) => ({
    title: d.title,
    collection: d.collection,
    slug: d.slug,
    url: d.url,
    digestSha256: d.digestSha256,
  }));

  const retrievalDigest = await sha256Hex(canonicalJcs({ query, citations }));
  let mode: 'byok_synthesized' | 'deterministic_cited_fallback' = 'deterministic_cited_fallback';
  let answer =
    citations.length > 0
      ? `Grounded answer across ${citations.length} cited entries:\n` +
        scored.map((d, i) => `${i + 1}. ${d.title}: ${d.snippet.slice(0, 180)}`).join('\n')
      : 'No matching published entries indexed yet. Publish content in EmDash CMS or run Art. 4 verification at https://vantages.app/courses.';

  const provider = String(settings.aiProvider || 'deterministic_local');
  const cleanKey = typeof aiApiKey === 'string' ? aiApiKey.trim() : '';
  const rawModelOrUrl = String(settings.aiModel || '').trim();
  const isGatewayUrl = /^https:\/\/gateway\.ai\.cloudflare\.com\/.+/i.test(rawModelOrUrl);
  const canInvokeRemoteProvider =
    Boolean(cleanKey) &&
    provider !== 'deterministic_local' &&
    typeof ctx?.http?.fetch === 'function' &&
    (provider !== 'cloudflare_gateway' || isGatewayUrl);
  if (canInvokeRemoteProvider) {
    const contextText = scored.map((d) => `[${d.title}](${d.url}): ${d.snippet}`).join('\n');
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), 8000) : null;
    try {
      if (provider === 'openai' || provider === 'cloudflare_gateway') {
        const gwUrl =
          provider === 'cloudflare_gateway' ? rawModelOrUrl : 'https://api.openai.com/v1/chat/completions';
        const res = await ctx.http.fetch(gwUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cleanKey}` },
          ...(ac ? { signal: ac.signal } : {}),
          body: JSON.stringify({
            model: provider === 'cloudflare_gateway' ? 'openai/gpt-4.1-mini' : rawModelOrUrl || 'gpt-4.1-mini',
            messages: [
              { role: 'system', content: 'Answer strictly from the cited EmDash CMS sources provided.' },
              { role: 'user', content: `Question: ${query}\n\nSources:\n${contextText}` },
            ],
            max_tokens: 400,
          }),
        });
        if (res?.ok) {
          const data: any = await res.json();
          const txt = data?.choices?.[0]?.message?.content;
          if (typeof txt === 'string' && txt.trim()) {
            answer = txt.replace(/[^\x20-\x7E\n]/g, ' ').trim();
            mode = 'byok_synthesized';
          }
        }
      } else if (provider === 'anthropic') {
        const res = await ctx.http.fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cleanKey,
            'anthropic-version': '2023-06-01',
          },
          ...(ac ? { signal: ac.signal } : {}),
          body: JSON.stringify({
            model: settings.aiModel || 'claude-3-5-haiku-latest',
            max_tokens: 400,
            messages: [{ role: 'user', content: `Answer strictly from these sources.\nQuestion: ${query}\n\n${contextText}` }],
          }),
        });
        if (res?.ok) {
          const data: any = await res.json();
          const txt = data?.content?.[0]?.text;
          if (typeof txt === 'string' && txt.trim()) {
            answer = txt.replace(/[^\x20-\x7E\n]/g, ' ').trim();
            mode = 'byok_synthesized';
          }
        }
      }
    } catch {
      // Fail-open to deterministic cited fallback so public POST /ask never hangs
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    ok: true,
    statusCode: 200,
    query,
    mode,
    answer,
    citations,
    rfc8785RetrievalDigest: retrievalDigest,
    disclaimer: ASK_DISCLAIMER,
    creditsDebited: 0,
  };
}
