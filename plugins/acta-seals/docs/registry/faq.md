<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->
**Q: What happens when a Role 20 Contributor or AI edits an already sealed entry?**
Draft edits create `DRAFT_AHEAD` privately without mutating or breaking the live approved state until a Steward re-reviews the Field-Level Diff (`mcp/changes`) and re-approves or flags `VOIDED_ON_DRIFT`.

**Q: Does Acta Seals send CMS body text outside my Cloudflare Worker in Starter mode?**
No. When `roomLicenseKey` is unset and `clearinghouseEndpoint` is set to `local`, zero outbound HTTP requests occur. Paid Notarial Seal dispatches transmit only RFC 8785 digests, entry identifiers, and reviewer metadata.

**Q: Why can an AI contributor not publish through MCP tools directly?**
When `holdAiMcpPublishes` is enabled (default), `content:beforePublish` intercepts `mcp` and `api` origins unless a distinct Human Steward four-eyes approval matches the exact draft revision digest.

Full FAQ: [KnowX FAQ](https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify)
