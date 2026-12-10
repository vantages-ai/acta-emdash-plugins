# Acta Seals (`@vantages/acta-seals`) -- Website Documentation

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-seals` |
| Live D1 Version | `1.10.3` |
| Registry Plugin ID | `r_wrlaqngqttpwu6wv` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `f3cfd02e4cacf09524a99ec2a9014effee5c4b133cff80d282f7f5c2534bb9ed` |
| Manifest SHA-256 | `be775dfec0118c2904f13393b8abf41923bd201cd8b489ac0320360956e62b63` |
| Backend SHA-256 | `8fe7ed835f0664f0077a2b17d3c5c27f0d4d7ca57640645247542fa32e74b1a2` |
| Public Store Page | `https://vantages.app/plugins/acta-seals` |
| Living Passport | `https://vantages.app/showcase/acta-seals-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

Runs pre-publish content policy enforcement (enforce vs observe), compares saved-entry draft revisions against approved snapshots (`acta.content_digest.v1`), holds AI/MCP publishes when `holdAiMcpPublishes` is enabled, schedules periodic review freshness (`reviewIntervalDays`, default `90`), expires overdue content cleanly via cron, and dispatches RFC 8785 digests to the vantages.app Clearinghouse only when `roomLicenseKey` (`emsk_*`) is explicitly configured by a Human Steward.

## Table of Contents

1. [Getting Started](./getting-started.md)
2. [Features & Architecture](./features-and-architecture.md)
3. [Cross-Plugin Connections](./cross-plugin-connections.md)
4. [Settings & MCP Reference](./settings-and-mcp.md)
5. [Troubleshooting](./troubleshooting.md)

## Works Without / Optional / Requires

- **Works without:** 100% local zero-egress Starter mode (`0 EUR / 100 Cr`): works without external API keys, paid licenses, credit debits, or outbound HTTP requests when `roomLicenseKey` is unset.
- **Optional:** Optional Room (`850 EUR / 8,500 Cr`, 48h Partner/Managing Partner Evidence Review), Chamber (`2,485 EUR / 24,850 Cr`, Role 40 partner chambers), or Enterprise (`4,985 EUR/yr / 49,850 Cr`) clearinghouse PQC dual counter-seals via `https://vantages.app` (`1 EUR = 10 VOS Credits`).
- **Requires:** Human Steward (`Role.ADMIN = 50` via WebAuthn Passkey, or `Role.EDITOR = 40` for tenant triage) sign-off to approve revisions, promote `DRAFT_UNSEALED` candidates, resolve `VOIDED_ON_DRIFT`, or submit Chamber 00 seal requests.

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.

---
Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
