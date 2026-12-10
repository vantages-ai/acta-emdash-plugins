# Acta Radar (`@vantages/acta-radar`) -- Website Documentation

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-radar` |
| Live D1 Version | `1.9.2` |
| Registry Plugin ID | `r_sp75zncsdaea6rh5` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `b265044c30f123560d868bbe3a5f12cddf481b5e42c560e5c183cfcd26f8d431` |
| Manifest SHA-256 | `8dcc14c683a3eb5eb00571f190bf4dae4d4cae5afd244029d3d283d746704a2a` |
| Backend SHA-256 | `9bc58e281f8558c0ef11b30e10fb33f6ebf9273519f049decd01eaf92cda854b` |
| Public Store Page | `https://vantages.app/plugins/acta-radar` |
| Living Passport | `https://vantages.app/showcase/acta-radar-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

Executes sandboxed 1-page HTTP readiness scans (`mcp/scan`, max 5 redirect hops, per-hop private IP SSRF block, query/fragment URL stripping, zero HTML body persistence), verifies domain ownership (DNS-TXT, `.well-known`, or HTML meta), runs bounded 8-page crawls with `robots.txt` politeness, maintains 10-domain watchlists, runs cron Drift Sentinel sweeps (`VOIDED_ON_DRIFT`), and reports consent-aware telemetry posture cleanly.

## Table of Contents

1. [Getting Started](./getting-started.md)
2. [Features & Architecture](./features-and-architecture.md)
3. [Cross-Plugin Connections](./cross-plugin-connections.md)
4. [Settings & MCP Reference](./settings-and-mcp.md)
5. [Troubleshooting](./troubleshooting.md)

## Works Without / Optional / Requires

- **Works without:** Works without Cloudflare BYO credentials or paid tiers for local CMS readiness checks, Governance Inventory telemetry, Redirect Guard audits, and read-only public endpoint probing (1-page Engine 1).
- **Optional:** Optional BYO Cloudflare Account ID + URL Scanner v2 Token (encrypted via plugin `settingsSchema` secrets) for Engine 2 scans on verified domains, plus optional 48h Evidence Review (`850 EUR / 8,500 Cr` at `1 EUR = 10 Cr`) on `https://vantages.app`.
- **Requires:** Explicit domain-ownership proof (`verifyDomainOwnership`) before enabling bounded multi-page crawls or Cloudflare URL Scanner v2 public Engine 2 scans (`allowPublicCfScans`).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.

---
Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
