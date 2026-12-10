# Getting Started with Acta Calculators (`@vantages/acta-calculators`)

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->

## Prerequisites & Cost Posture (`1 EUR = 10 VOS Credits`)

- EmDash CMS (`emdash >= 1.4.0`, deployed host on `emdash@1.7.0`) running on Cloudflare Workers + D1.
- Human Steward (`Role.ADMIN = 50`) WebAuthn Passkey session in `https://vantages.app/_emdash/admin` (contributors under `Role.CONTRIBUTOR = 20` cannot enable plugins).
- Pricing anchor: Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Step-by-Step Setup

1. Activate `Acta Calculators` (`r_ent2fncidz5hik4m`) in `https://vantages.app/_emdash/admin/plugins`.
2. Open `Governance -> Acta Calculators` (`Simulator | Quotes | Presets` Block Kit views).
3. Select AI use case parameters or invoke MCP `acta_calculators_simulate` to receive a 4-tier classification, Art. 99 ceiling estimate, and RFC 8785 `quoteId`.
4. Carry the saved `quoteId` directly into `Acta Radar` scoping or `https://vantages.app/calculators` for public interactive modeling.

## Verify Reproducibility Locally

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
```

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Jurisdiction-specific national penalty implementation variations beyond published EU AI Act Art. 99 text remain `NOT_CHECKED` in the standalone plugin.
- `NOT_CHECKED`: Binding legal qualification of borderline Annex I / Annex III systems requires accredited legal counsel (`NOT_CHECKED` by automated formulas).
