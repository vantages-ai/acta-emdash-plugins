# Cross-Plugin Connections -- Acta Seals in the Scan-to-Seal Living Loop

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->

The five VOS Acta EmDash plugins share clean data contracts without runtime tight coupling or Ring 0 core forks:

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.3\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.0\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## Integration Edges for Acta Seals

### acta-radar (Upstream / Drift Signal)

Acta Radar monitors public surfaces and detects telemetry or manifest drift, pre-filling void or remediation triage into Acta Seals.

### acta-remix (Upstream Draft Supply)

Acta Remix stages contributor-clamped `DRAFT_UNSEALED` candidates across E1..E6 that require Acta Seals review before publishing.

### acta-steward (Art. 4 / Art. 14 Context)

Acta Steward records zero-PII Art. 4 / Art. 14 training and oversight attestations (`attestation-status`) consulted prior to publication gates.

### Living Passports (Downstream Public Proof)

Every sealed release pairs 1:1 with `https://vantages.app/showcase/acta-seals-sigil` (`app_id: acta-seals`) and `VOIDED_ON_DRIFT` edge revocation.

## Canonical Portal Links (`https://vantages.app`)

- Store Page: https://vantages.app/plugins/acta-seals
- Living Passport: https://vantages.app/showcase/acta-seals-sigil
- KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Launch Blog Dispatch: https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
