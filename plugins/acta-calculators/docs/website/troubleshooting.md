# Troubleshooting -- Acta Calculators (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->

## Common Operational Diagnostics

### Saved quote lookup returns not found for a cross-tenant quoteId

- **Cause:** Quotes in `calculator_quotes` are strictly isolated by `tenantId` (`resolveCalcTenantId`).
- **Resolution:** Query `quotes` under the owning tenant session or re-run `evaluate` inside the active tenant workspace.

### Calculator simulator output shows NOT_CHECKED on sector-specific overlays

- **Cause:** Minimal simulator presets evaluate core EU AI Act tiers; deep actuarial or sectoral overlays run in the full public workbench.
- **Resolution:** Open `https://vantages.app/calculators` for multi-jurisdiction and sector-specific interactive calculators.

## Frequently Asked Questions

**Does running acta_calculators_simulate debit any VOS credits or trigger Stripe/x402 charges?**

No. `Acta Calculators` is strictly quote-only (`PARITY_EUR_TO_CREDITS = 10`, `0 Cr` debited). It declares only `content:read` and zero network access.

**What credit conversion ratio does the quote simulator use?**

It enforces the canonical VOS parity `1 EUR = 10 VOS Credits` (`1 Credit = 0.10 EUR`), aligning with `Starter (0 EUR / 100 Cr)`, `Room (850 EUR / 8,500 Cr)`, `Chamber (2,485 EUR / 24,850 Cr)`, and `Enterprise (4,985 EUR/yr / 49,850 Cr)`.

**Are Article 99 ceiling estimates legal determinations of expected fines?**

No. They reflect published statutory maximum ceilings in Regulation (EU) 2024/1689 Art. 99 for planning and governance sizing only, never legal advice or guaranteed exposure outcomes.

## Support & Evidence Boundaries

- Follow KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Zero-Meetings / Zero-Support self-serve path: run `https://vantages.app/scan` or request a scoped 48h Evidence Review at `https://vantages.app/pages/evidence-review-48h` (`850 EUR / 8,500 Cr`).

- `NOT_CHECKED`: Jurisdiction-specific national penalty implementation variations beyond published EU AI Act Art. 99 text remain `NOT_CHECKED` in the standalone plugin.
- `NOT_CHECKED`: Binding legal qualification of borderline Annex I / Annex III systems requires accredited legal counsel (`NOT_CHECKED` by automated formulas).
