# Cross-Plugin Connections -- Acta Calculators in the Scan-to-Seal Living Loop

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->

The five VOS Acta EmDash plugins share clean data contracts without runtime tight coupling or Ring 0 core forks:

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.3\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.0\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## Integration Edges for Acta Calculators

### acta-radar (Intake Scoping)

Quote tier and Annex III classification establish initial scan depth (`1-page` vs `watchlist`) inside Acta Radar.

### acta-remix (Template Preset Selection)

Tier outputs map directly onto relevant E1..E4 documentation templates inside Acta Remix.

### acta-seals (Review Frequency Baseline)

Higher-risk Annex III tiers inform shorter Steward review cadence (`reviewIntervalDays`) inside Acta Seals.

### Living Passports (Public Proof)

Bundle digests anchor cleanly to `https://vantages.app/showcase/acta-calculators-sigil` (`app_id: acta-calculators`).

## Canonical Portal Links (`https://vantages.app`)

- Store Page: https://vantages.app/plugins/acta-calculators
- Living Passport: https://vantages.app/showcase/acta-calculators-sigil
- KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Launch Blog Dispatch: https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
