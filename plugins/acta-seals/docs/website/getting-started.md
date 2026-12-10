# Getting Started with Acta Seals (`@vantages/acta-seals`)

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->

## Prerequisites & Cost Posture (`1 EUR = 10 VOS Credits`)

- EmDash CMS (`emdash >= 1.4.0`, deployed host on `emdash@1.7.0`) running on Cloudflare Workers + D1.
- Human Steward (`Role.ADMIN = 50`) WebAuthn Passkey session in `https://vantages.app/_emdash/admin` (contributors under `Role.CONTRIBUTOR = 20` cannot enable plugins).
- Pricing anchor: Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Step-by-Step Setup

1. Activate `Acta Seals` (`r_wrlaqngqttpwu6wv`) inside `https://vantages.app/_emdash/admin/plugins` under Governance.
2. Open `Governance -> Acta Seals` or Plugin Settings and choose `gateMode` (`enforce` or `observe`), `watchedCollections`, and `holdAiMcpPublishes` (`true` by default).
3. Open any saved entry in `posts`, `pages`, `docs`, `atlas`, `listings`, or `sigils` and inspect the `Acta Seals & Approval` editor panel (`editor/seal`).
4. Record `Reviewed by` and a distinct four-eyes `Approved by` steward to lock `acta.content_digest.v1` before publishing.

## Verify Reproducibility Locally

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
```

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.
