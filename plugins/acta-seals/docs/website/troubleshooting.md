# Troubleshooting -- Acta Seals (`v1.10.3`)

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->

## Common Operational Diagnostics

### Publish blocked with missing four-eyes approval or digest mismatch

- **Cause:** Current draft digest changed after approval (`DRAFT_AHEAD`), or reviewer and approver share the same actor identity.
- **Resolution:** Open the `Acta Seals & Approval` sidebar panel, inspect `mcp/changes`, and record a fresh distinct Human Steward (`Role >= 40`) approval.

### Clearinghouse seal request returns missing license key error

- **Cause:** `roomLicenseKey` (`emsk_*`) is blank or `clearinghouseEndpoint` points to `local`.
- **Resolution:** Keep Starter local seals at 0 Cr, or obtain an authenticated key via `https://vantages.app/pages/evidence-review-48h` (Room `850 EUR`) and store it encrypted in plugin settings.

## Frequently Asked Questions

**What happens when a Role 20 Contributor or AI edits an already sealed entry?**

Draft edits create `DRAFT_AHEAD` privately without mutating or breaking the live approved state until a Steward re-reviews the Field-Level Diff (`mcp/changes`) and re-approves or flags `VOIDED_ON_DRIFT`.

**Does Acta Seals send CMS body text outside my Cloudflare Worker in Starter mode?**

No. When `roomLicenseKey` is unset and `clearinghouseEndpoint` is set to `local`, zero outbound HTTP requests occur. Paid Notarial Seal dispatches transmit only RFC 8785 digests, entry identifiers, and reviewer metadata.

**Why can an AI contributor not publish through MCP tools directly?**

When `holdAiMcpPublishes` is enabled (default), `content:beforePublish` intercepts `mcp` and `api` origins unless a distinct Human Steward four-eyes approval matches the exact draft revision digest.

## Support & Evidence Boundaries

- Follow KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Zero-Meetings / Zero-Support self-serve path: run `https://vantages.app/scan` or request a scoped 48h Evidence Review at `https://vantages.app/pages/evidence-review-48h` (`850 EUR / 8,500 Cr`).

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.
