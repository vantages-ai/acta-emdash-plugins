<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->
**Q: Can Acta Remix publish posts or pages directly via MCP or Contributor sessions?**
Never. `emdash-plugin.jsonc` declares only `content:read` and `content:write` (intentionally omitting `content:publish`), enforcing a cryptographic Role 20 `DRAFT_UNSEALED` clamp at runtime.

**Q: How does Acta Remix prevent duplicate draft candidates during retries?**
Draft submission requires deterministic tenant-scoped idempotency/CAS keys recorded in `remix_drafts` and pinned against versioned RFC 8785 `remix_templates` hashes.

**Q: What are stages E1 through E6 in Acta Remix?**
They mirror the Evidence Docket workflow: E1 System Inventory, E2 Gap Crosswalk, E3 Technical Pack & Provenance, E4 Human Oversight Sign-Off, E5 Cryptographic Seal, and E6 Drift Monitoring.

Full FAQ: [KnowX FAQ](https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify)
