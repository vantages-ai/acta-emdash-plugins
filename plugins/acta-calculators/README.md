# Acta Calculators (`@vantages/acta-calculators`)

> **Suite:** VOS Acta 5-Pillar EmDash Governance Suite -- Pillar 0 -- Zero-Debit Regulatory Tiering, Art. 99 Ceiling & Quote Simulator
> **Promise:** *"A license to run AI that revokes itself."*

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-calculators` |
| Live D1 Version | `1.9.0` |
| Registry Plugin ID | `r_ent2fncidz5hik4m` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `1367228b5e977523cfeef58a2418ce36258c1543a3ca26a68412601ac045d435` |
| Manifest SHA-256 | `ffbff1916c5bf4e5dd2c97e12ca1648caac5880f84914adf30f6583eefbc4c19` |
| Backend SHA-256 | `b6c7eadde275f347da07b4b490f284a133195547832f52cb051bf87719be24b5` |
| Public Store Page | `https://vantages.app/plugins/acta-calculators` |
| Living Passport | `https://vantages.app/showcase/acta-calculators-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Overview

Evaluates EU AI Act 4-tier classifications (Prohibited Art. 5, High-Risk Annex III / Art. 6, Transparency Art. 50, Minimal Risk), computes statutory Art. 99 penalty ceilings, and persists quote-only `1 EUR = 10 VOS Credits` tier simulations (`Starter 0 EUR`, `Room 850 EUR`, `Chamber 2,485 EUR`, `Enterprise 4,985 EUR/yr`) with deterministic RFC 8785 quote hashes (`calculator_quotes`), minimal `content:read` capability, and strictly zero credits debited (`0 Cr`).

## Works Without / Optional / Requires

- **Works without:** Operates 100% offline in zero-debit Starter mode (`0 EUR`, `allowedHosts: []`, zero external HTTP calls, zero payment/wallet mutation).
- **Optional:** Optionally pairs calculated intake complexity with `Acta Radar` scans, `48h Evidence Review` (`850 EUR / 8,500 Cr`), or `https://vantages.app/calculators` full public calculator workbench.
- **Requires:** No paid license or wallet signature required to run simulations; external invoicing or billing upgrades occur strictly outside the quote simulator via authenticated operator checkout (`https://vantages.app/pages/evidence-review-48h`).

## Capabilities, Surfaces & MCP Tools

- **Declared Capabilities:** `content:read`
- **Allowed Hosts:** `[]` (none)
- **Storage Collections:** `calculator_quotes`
- **Admin Surfaces:** `/_emdash/admin -> Governance -> Acta Calculators` (Pages: `/calculators`, Widgets: none, Editor Panels: none)
- **MCP Tools (`1`):** `acta_calculators_simulate` (`content:read`)
- **HTTP / Block Routes (`6`):** `admin`, `health`, `evaluate`, `quote`, `quotes`, `mcp_simulate`

## Documentation Suite (`docs/website/`)

- [Getting Started](./docs/website/getting-started.md)
- [Features & Architecture](./docs/website/features-and-architecture.md)
- [Cross-Plugin Connections (Scan-to-Seal Living Loop)](./docs/website/cross-plugin-connections.md)
- [Settings, Storage & MCP Reference](./docs/website/settings-and-mcp.md)
- [Troubleshooting](./docs/website/troubleshooting.md)
- [Umbrella KnowX Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite)

## Connected Ecosystem Plugins

- **acta-radar (Intake Scoping):** Quote tier and Annex III classification establish initial scan depth (`1-page` vs `watchlist`) inside Acta Radar.
- **acta-remix (Template Preset Selection):** Tier outputs map directly onto relevant E1..E4 documentation templates inside Acta Remix.
- **acta-seals (Review Frequency Baseline):** Higher-risk Annex III tiers inform shorter Steward review cadence (`reviewIntervalDays`) inside Acta Seals.
- **Living Passports (Public Proof):** Bundle digests anchor cleanly to `https://vantages.app/showcase/acta-calculators-sigil` (`app_id: acta-calculators`).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Jurisdiction-specific national penalty implementation variations beyond published EU AI Act Art. 99 text remain `NOT_CHECKED` in the standalone plugin.
- `NOT_CHECKED`: Binding legal qualification of borderline Annex I / Annex III systems requires accredited legal counsel (`NOT_CHECKED` by automated formulas).

## Disclaimer

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
