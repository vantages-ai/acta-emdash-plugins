# Acta Seals (`@vantages/acta-seals`)

> **Suite:** VOS Acta 5-Pillar EmDash Governance Suite -- Pillar 3 -- Publish Interlock & Cryptographic Evidence Seals
> **Promise:** *"A license to run AI that revokes itself."*

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.4 id=r_wrlaqngqttpwu6wv -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-seals` |
| Live D1 Version | `1.10.4` |
| Registry Plugin ID | `r_wrlaqngqttpwu6wv` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `7ec6002bd5814904fc8aeef22f34546aea684ae1d6abfbc79082142ca07bb880` |
| Manifest SHA-256 | `2dc322626dc654866dc88550eca4a7e4bc263cd1d478fbbf7c9db78866ebbe5e` |
| Backend SHA-256 | `d2b9b60121d46988039ba6b6b07bd94b8ac4167368c5252bf7a29f76e0c40b10` |
| Public Store Page | `https://vantages.app/plugins/acta-seals` |
| Living Passport | `https://vantages.app/showcase/acta-seals-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Overview

Runs pre-publish content policy enforcement (enforce vs observe), compares saved-entry draft revisions against approved snapshots (`acta.content_digest.v1`), holds AI/MCP publishes when `holdAiMcpPublishes` is enabled, schedules periodic review freshness (`reviewIntervalDays`, default `90`), expires overdue content cleanly via cron, and dispatches RFC 8785 digests to the vantages.app Clearinghouse only when `roomLicenseKey` (`emsk_*`) is explicitly configured by a Human Steward.

## Works Without / Optional / Requires

- **Works without:** 100% local zero-egress Starter mode (`0 EUR / 100 Cr`): works without external API keys, paid licenses, credit debits, or outbound HTTP requests when `roomLicenseKey` is unset.
- **Optional:** Optional Room (`850 EUR / 8,500 Cr`, 48h Partner/Managing Partner Evidence Review), Chamber (`2,485 EUR / 24,850 Cr`, Role 40 partner chambers), or Enterprise (`4,985 EUR/yr / 49,850 Cr`) clearinghouse PQC dual counter-seals via `https://vantages.app` (`1 EUR = 10 VOS Credits`).
- **Requires:** Human Steward (`Role.ADMIN = 50` via WebAuthn Passkey, or `Role.EDITOR = 40` for tenant triage) sign-off to approve revisions, promote `DRAFT_UNSEALED` candidates, resolve `VOIDED_ON_DRIFT`, or submit Chamber 00 seal requests.

## Capabilities, Surfaces & MCP Tools

- **Declared Capabilities:** `content:read`, `content:revisions:read`, `content:publish`, `schema:read`, `hooks.content-policy:register`, `network:request`
- **Allowed Hosts:** `vantages.app`
- **Storage Collections:** `seals`, `seals_settings`, `seal_submissions`, `handoff_verified`
- **Admin Surfaces:** `/_emdash/admin -> Governance -> Acta Seals` (Pages: `/seals`, Widgets: `esl-summary`, Editor Panels: `seal`)
- **MCP Tools (`6`):** `acta_seals_docket_overview` (`content:read`), `acta_submit_for_editorial_approval` (`content:edit_own_drafts`), `acta_request_notarial_seal` (`content:edit_any`), `acta_seals_field_changes` (`content:read`), `acta_seals_send_back` (`content:edit_any`), `acta_seals_approval_queue` (`content:read`)
- **HTTP / Block Routes (`13`):** `admin`, `editor/seal`, `mcp/docket`, `mcp/submit-approval`, `mcp/request-seal`, `mcp/changes`, `mcp/send-back`, `mcp/queue`, `settings`, `health`, `counter-sign`, `hydrate-corpus`, `ping-intake`

## Documentation Suite (`docs/website/`)

- [Getting Started](./docs/website/getting-started.md)
- [Features & Architecture](./docs/website/features-and-architecture.md)
- [Cross-Plugin Connections (Scan-to-Seal Living Loop)](./docs/website/cross-plugin-connections.md)
- [Settings, Storage & MCP Reference](./docs/website/settings-and-mcp.md)
- [Troubleshooting](./docs/website/troubleshooting.md)
- [Umbrella KnowX Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite)

## Connected Ecosystem Plugins

- **acta-radar (Upstream / Drift Signal):** Acta Radar monitors public surfaces and detects telemetry or manifest drift, pre-filling void or remediation triage into Acta Seals.
- **acta-remix (Upstream Draft Supply):** Acta Remix stages contributor-clamped `DRAFT_UNSEALED` candidates across E1..E6 that require Acta Seals review before publishing.
- **acta-steward (Art. 4 / Art. 14 Context):** Acta Steward records zero-PII Art. 4 / Art. 14 training and oversight attestations (`attestation-status`) consulted prior to publication gates.
- **Living Passports (Downstream Public Proof):** Every sealed release pairs 1:1 with `https://vantages.app/showcase/acta-seals-sigil` (`app_id: acta-seals`) and `VOIDED_ON_DRIFT` edge revocation.

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.

## Disclaimer

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
