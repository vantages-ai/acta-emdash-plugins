<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->
**Q: Why does Acta Radar declare `network:request:unrestricted` instead of fixed allowedHosts?**
Operators scan third-party and client domains via the Quick 1-Page Investigate tab (`scan` / `mcp/scan`). Every outbound request passes strict SSRF private-IP/link-local validation, 5-hop redirect checks, and zero response-body storage.

**Q: How long are scan findings and RFC 8785 observation receipts retained?**
Scan retention purges routine scan findings after 90 days via daily `purge-scans` cron while keeping immutable observation receipts indexed up to 13 months (`90d / 13mo` policy).

**Q: Does Acta Radar store full HTML from scanned websites in D1?**
No. Only bounded header flags, RFC 8785 canonical observation hashes, `NOT_CHECKED` arrays, and URL host/path metadata (queries and fragments stripped) are persisted.

Full FAQ: [KnowX FAQ](https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify)
