# Troubleshooting -- Acta Radar (`v1.9.2`)

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->

## Common Operational Diagnostics

### Scan rejected with SSRF or non-HTTPS target validation error

- **Cause:** Input targeted localhost, RFC 1918 private networks, metadata IPs, or non-HTTPS protocols.
- **Resolution:** Supply a publicly routable HTTPS URL (`https://...`); private LAN targets are blocked by design in the sandboxed worker.

### Engine 2 Cloudflare URL Scanner option stays inactive

- **Cause:** `cloudflareAccountId` or `cloudflareApiToken` is unset, or domain ownership is not verified (`allowPublicCfScans` disabled).
- **Resolution:** Complete domain verification via DNS-TXT or `/.well-known/` first, then optionally supply encrypted Cloudflare BYO credentials in settings.

## Frequently Asked Questions

**Why does Acta Radar declare `network:request:unrestricted` instead of fixed allowedHosts?**

Operators scan third-party and client domains via the Quick 1-Page Investigate tab (`scan` / `mcp/scan`). Every outbound request passes strict SSRF private-IP/link-local validation, 5-hop redirect checks, and zero response-body storage.

**How long are scan findings and RFC 8785 observation receipts retained?**

Scan retention purges routine scan findings after 90 days via daily `purge-scans` cron while keeping immutable observation receipts indexed up to 13 months (`90d / 13mo` policy).

**Does Acta Radar store full HTML from scanned websites in D1?**

No. Only bounded header flags, RFC 8785 canonical observation hashes, `NOT_CHECKED` arrays, and URL host/path metadata (queries and fragments stripped) are persisted.

## Support & Evidence Boundaries

- Follow KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Zero-Meetings / Zero-Support self-serve path: run `https://vantages.app/scan` or request a scoped 48h Evidence Review at `https://vantages.app/pages/evidence-review-48h` (`850 EUR / 8,500 Cr`).

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.
