<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->
**Q: Does running acta_calculators_simulate debit any VOS credits or trigger Stripe/x402 charges?**
No. `Acta Calculators` is strictly quote-only (`PARITY_EUR_TO_CREDITS = 10`, `0 Cr` debited). It declares only `content:read` and zero network access.

**Q: What credit conversion ratio does the quote simulator use?**
It enforces the canonical VOS parity `1 EUR = 10 VOS Credits` (`1 Credit = 0.10 EUR`), aligning with `Starter (0 EUR / 100 Cr)`, `Room (850 EUR / 8,500 Cr)`, `Chamber (2,485 EUR / 24,850 Cr)`, and `Enterprise (4,985 EUR/yr / 49,850 Cr)`.

**Q: Are Article 99 ceiling estimates legal determinations of expected fines?**
No. They reflect published statutory maximum ceilings in Regulation (EU) 2024/1689 Art. 99 for planning and governance sizing only, never legal advice or guaranteed exposure outcomes.

Full FAQ: [KnowX FAQ](https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify)
