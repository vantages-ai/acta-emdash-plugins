# Getting Started with Acta Radar (`@vantages/acta-radar`)

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->

## Prerequisites & Cost Posture (`1 EUR = 10 VOS Credits`)

- EmDash CMS (`emdash >= 1.4.0`, deployed host on `emdash@1.7.0`) running on Cloudflare Workers + D1.
- Human Steward (`Role.ADMIN = 50`) WebAuthn Passkey session in `https://vantages.app/_emdash/admin` (contributors under `Role.CONTRIBUTOR = 20` cannot enable plugins).
- Pricing anchor: Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Step-by-Step Setup

1. Activate `Acta Radar` (`r_sp75zncsdaea6rh5`) in `https://vantages.app/_emdash/admin/plugins`.
2. Open `Governance -> Acta Radar` to switch across all 5 operational tabs: Overview & Readiness, Investigate, Compliance Evidence (`10 GOV-*`), Governance Inventory, and Redirect Guard.
3. Submit a target HTTPS origin in the `Investigate` tab (`scan` route) to inspect WebMCP, `/llms.txt`, consent-aware telemetry, PQC posture, and explicit `NOT_CHECKED` scope bounds.
4. Add verified domains to the watchlist (`10` max) so scheduled Drift Sentinel cron sweeps detect manifest or header regressions before sealing.

## Verify Reproducibility Locally

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
```

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.
