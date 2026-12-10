# Cross-Plugin Connections -- Acta Remix in the Scan-to-Seal Living Loop

<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->

The five VOS Acta EmDash plugins share clean data contracts without runtime tight coupling or Ring 0 core forks:

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.3\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.0\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## Integration Edges for Acta Remix

### acta-radar (Gap Intake)

Converts `acta-radar` readiness gaps and `/bot` findings into structured E1..E3 candidate draft scaffolds.

### acta-steward (Role 20 Scope)

Shares Role 20 boundary discipline and Art. 4 oversight readiness metadata with Acta Steward.

### acta-seals (Mandatory Gate)

All `DRAFT_UNSEALED` candidates generated in Acta Remix pass through `acta-seals` before reaching public routes.

### Living Passports (Public Proof)

Source parity anchors cleanly to `https://vantages.app/showcase/acta-remix-sigil` (`app_id: acta-remix`).

## Canonical Portal Links (`https://vantages.app`)

- Store Page: https://vantages.app/plugins/acta-remix
- Living Passport: https://vantages.app/showcase/acta-remix-sigil
- KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Launch Blog Dispatch: https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
