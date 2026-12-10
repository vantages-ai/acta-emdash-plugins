# Troubleshooting -- Acta Steward (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->

## Common Operational Diagnostics

### Steward envelope expired before annual renewal window

- **Cause:** Configured `expiryDays` (default `365`) elapsed since attestation capture.
- **Resolution:** Open `Governance -> Acta Steward`, review updated Art. 4 curriculum (`https://vantages.app/courses`), and record a renewed envelope (`steward_envelopes`).

### Role 20 Contributor cannot invoke admin template mutation

- **Cause:** Ring 3 governance clamps Contributor (`Role = 20`) accounts to read-only inspection and draft workflows.
- **Resolution:** Request an authenticated `Role >= 40` Steward to register or update `steward_templates`.

## Frequently Asked Questions

**Are Acta Steward attestations legally equivalent to eIDAS electronic signatures?**

No. Default consent wording explicitly clarifies that these are internal EU AI Act Art. 4 / Art. 14 governance attestation records hashed with RFC 8785, not eIDAS electronic signatures.

**Does the public attestation-status route expose employee names or email addresses?**

No. The `attestation-status` route returns only envelope status, anonymized SHA-256 subject hashes, consent version, and expiry state with zero PII.

**Why does Acta Steward request only content:read and schema:read?**

Following least-privilege 4-Ring containment, Acta Steward stores attestations in isolated plugin-scoped `ctx.storage` collections (`steward_*`) without requiring `content:write` or outbound `network:request`.

## Support & Evidence Boundaries

- Follow KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Zero-Meetings / Zero-Support self-serve path: run `https://vantages.app/scan` or request a scoped 48h Evidence Review at `https://vantages.app/pages/evidence-review-48h` (`850 EUR / 8,500 Cr`).

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
