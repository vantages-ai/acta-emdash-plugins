<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->
**Q: Are Acta Steward attestations legally equivalent to eIDAS electronic signatures?**
No. Default consent wording explicitly clarifies that these are internal EU AI Act Art. 4 / Art. 14 governance attestation records hashed with RFC 8785, not eIDAS electronic signatures.

**Q: Does the public attestation-status route expose employee names or email addresses?**
No. The `attestation-status` route returns only envelope status, anonymized SHA-256 subject hashes, consent version, and expiry state with zero PII.

**Q: Why does Acta Steward request only content:read and schema:read?**
Following least-privilege 4-Ring containment, Acta Steward stores attestations in isolated plugin-scoped `ctx.storage` collections (`steward_*`) without requiring `content:write` or outbound `network:request`.

Full FAQ: [KnowX FAQ](https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify)
