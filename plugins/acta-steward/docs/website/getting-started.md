# Getting Started with Acta Steward (`@vantages/acta-steward`)

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->

## Prerequisites & Cost Posture (`1 EUR = 10 VOS Credits`)

- EmDash CMS (`emdash >= 1.4.0`, deployed host on `emdash@1.7.0`) running on Cloudflare Workers + D1.
- Human Steward (`Role.ADMIN = 50`) WebAuthn Passkey session in `https://vantages.app/_emdash/admin` (contributors under `Role.CONTRIBUTOR = 20` cannot enable plugins).
- Pricing anchor: Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Step-by-Step Setup

1. Activate `Acta Steward` (`r_ieznhgeueemaotfd`) in `https://vantages.app/_emdash/admin/plugins`.
2. Open `Governance -> Acta Steward` to inspect Role 20 Contributor onboarding modules, configured consent wording (`2026.1`), and Art. 4 progress widget.
3. Create or select a steward envelope and record timestamped governance attestations with RFC 8785 canonical subject digests (`steward_audit_events`).
4. Verify zero-PII public verification via `attestation-status` or complete `CERT-2` training modules at `https://vantages.app/courses`.

## Verify Reproducibility Locally

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
```

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
