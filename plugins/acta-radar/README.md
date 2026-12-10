# Acta Radar (`@vantages/acta-radar`)

> **Suite:** VOS Acta 5-Pillar EmDash Governance Suite -- Pillar 1 -- Reconnaissance, Watchlist & Drift Sentinel
> **Promise:** *"A license to run AI that revokes itself."*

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

## Overview

Executes sandboxed 1-page HTTP readiness scans (`mcp/scan`, max 5 redirect hops, per-hop private IP SSRF block, query/fragment URL stripping, zero HTML body persistence), verifies domain ownership (DNS-TXT, `.well-known`, or HTML meta), runs bounded 8-page crawls with `robots.txt` politeness, maintains 10-domain watchlists, runs cron Drift Sentinel sweeps (`VOIDED_ON_DRIFT`), and reports consent-aware telemetry posture cleanly.

## Works Without / Optional / Requires

- **Works without:** Works without Cloudflare BYO credentials or paid tiers for local CMS readiness checks, Governance Inventory telemetry, Redirect Guard audits, and read-only public endpoint probing (1-page Engine 1).
- **Optional:** Optional BYO Cloudflare Account ID + URL Scanner v2 Token (encrypted via plugin `settingsSchema` secrets) for Engine 2 scans on verified domains, plus optional 48h Evidence Review (`850 EUR / 8,500 Cr` at `1 EUR = 10 Cr`) on `https://vantages.app`.
- **Requires:** Explicit domain-ownership proof (`verifyDomainOwnership`) before enabling bounded multi-page crawls or Cloudflare URL Scanner v2 public Engine 2 scans (`allowPublicCfScans`).

## Capabilities, Surfaces & MCP Tools

- **Declared Capabilities:** `content:read`, `schema:read`, `network:request:unrestricted`, `network:request`
- **Allowed Hosts:** `[]` (none)
- **Storage Collections:** `radar_findings`, `radar_watchlist_alerts`, `radar_watchlists`
- **Admin Surfaces:** `/_emdash/admin -> Governance -> Acta Radar` (Pages: `/radar`, Widgets: `radar-summary`, Editor Panels: none)
- **MCP Tools (`3`):** `acta_radar_scan` (`content:read`), `acta_radar_reports` (`content:read`), `acta_radar_problems` (`content:read`)
- **HTTP / Block Routes (`7`):** `admin`, `health`, `scan`, `board`, `mcp/scan`, `mcp/reports`, `mcp/problems`

## Documentation Suite (`docs/website/`)

- [Getting Started](./docs/website/getting-started.md)
- [Features & Architecture](./docs/website/features-and-architecture.md)
- [Cross-Plugin Connections (Scan-to-Seal Living Loop)](./docs/website/cross-plugin-connections.md)
- [Settings, Storage & MCP Reference](./docs/website/settings-and-mcp.md)
- [Troubleshooting](./docs/website/troubleshooting.md)
- [Umbrella KnowX Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite)

## Connected Ecosystem Plugins

- **acta-calculators (Upstream Sizing):** Acta Calculators estimates EU AI Act tier and quote headroom (`0 Cr`) before launching domain-wide Radar readiness scans.
- **acta-remix (Downstream Triage):** Radar findings (`radar_findings`) feed gap candidates and `/bot` triage lanes into Acta Remix E1..E6 drafts.
- **acta-seals (Drift Escalation):** Radar Drift Sentinel detects header or manifest drift and pre-fills revocation or re-audit alerts in Acta Seals (`VOIDED_ON_DRIFT`).
- **Living Passports (Downstream Proof):** Reproducible public bundle builds anchor to `https://vantages.app/showcase/acta-radar-sigil` (`app_id: acta-radar`).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.

## Disclaimer

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
