# Troubleshooting -- Acta Remix (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->

## Common Operational Diagnostics

### Idempotency conflict when staging a revised E2/E3 draft

- **Cause:** A prior candidate with the identical `(tenantId, draftId)` key already exists in `remix_drafts`.
- **Resolution:** Increment the candidate revision suffix or update the active draft rather than replaying the locked idempotency key.

### Draft appears ready in Remix but cannot become public on /docs or /blog

- **Cause:** By constitutional Role 20 containment, Acta Remix never invokes `content:publish`.
- **Resolution:** Open `Governance -> Acta Seals`, review Field Diff (`mcp/changes`), complete Steward approval, and publish with Role 50 Passkey.

## Frequently Asked Questions

**Can Acta Remix publish posts or pages directly via MCP or Contributor sessions?**

Never. `emdash-plugin.jsonc` declares only `content:read` and `content:write` (intentionally omitting `content:publish`), enforcing a cryptographic Role 20 `DRAFT_UNSEALED` clamp at runtime.

**How does Acta Remix prevent duplicate draft candidates during retries?**

Draft submission requires deterministic tenant-scoped idempotency/CAS keys recorded in `remix_drafts` and pinned against versioned RFC 8785 `remix_templates` hashes.

**What are stages E1 through E6 in Acta Remix?**

They mirror the Evidence Docket workflow: E1 System Inventory, E2 Gap Crosswalk, E3 Technical Pack & Provenance, E4 Human Oversight Sign-Off, E5 Cryptographic Seal, and E6 Drift Monitoring.

## Support & Evidence Boundaries

- Follow KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Zero-Meetings / Zero-Support self-serve path: run `https://vantages.app/scan` or request a scoped 48h Evidence Review at `https://vantages.app/pages/evidence-review-48h` (`850 EUR / 8,500 Cr`).

- `NOT_CHECKED`: Automatic external git PR generation (`vantages-ai/acta-remix` worker flow) is separate from local D1 CMS draft storage and remains `NOT_CHECKED` inside EmDash isolate runtime.
- `NOT_CHECKED`: Semantic legal accuracy of drafted policy prose requires Human Steward review (`NOT_CHECKED` automatically).
