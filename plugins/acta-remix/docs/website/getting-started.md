# Getting Started with Acta Remix (`@vantages/acta-remix`)

<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->

## Prerequisites & Cost Posture (`1 EUR = 10 VOS Credits`)

- EmDash CMS (`emdash >= 1.4.0`, deployed host on `emdash@1.7.0`) running on Cloudflare Workers + D1.
- Human Steward (`Role.ADMIN = 50`) WebAuthn Passkey session in `https://vantages.app/_emdash/admin` (contributors under `Role.CONTRIBUTOR = 20` cannot enable plugins).
- Pricing anchor: Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Step-by-Step Setup

1. Activate `Acta Remix` (`r_7l2mfthp4fus7pnx`) in `https://vantages.app/_emdash/admin/plugins`.
2. Open `Governance -> Acta Remix` (`board` / `admin` tabs) to browse versioned E1..E6 governance templates (`remix_templates`).
3. Stage a candidate draft via UI or MCP `acta_remix_templates` with an idempotency key; verify status remains strictly `draft` / `DRAFT_UNSEALED`.
4. Hand off completed E1..E4 draft candidates to `Governance -> Acta Seals` for Role >= 40 four-eyes inspection and sealing.

## Verify Reproducibility Locally

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
```

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Automatic external git PR generation (`vantages-ai/acta-remix` worker flow) is separate from local D1 CMS draft storage and remains `NOT_CHECKED` inside EmDash isolate runtime.
- `NOT_CHECKED`: Semantic legal accuracy of drafted policy prose requires Human Steward review (`NOT_CHECKED` automatically).
