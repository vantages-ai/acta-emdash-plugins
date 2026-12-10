# Cross-Plugin Connections -- Acta Radar in the Scan-to-Seal Living Loop

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->

The five VOS Acta EmDash plugins share clean data contracts without runtime tight coupling or Ring 0 core forks:

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.3\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.0\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## Integration Edges for Acta Radar

### acta-calculators (Upstream Sizing)

Acta Calculators estimates EU AI Act tier and quote headroom (`0 Cr`) before launching domain-wide Radar readiness scans.

### acta-remix (Downstream Triage)

Radar findings (`radar_findings`) feed gap candidates and `/bot` triage lanes into Acta Remix E1..E6 drafts.

### acta-seals (Drift Escalation)

Radar Drift Sentinel detects header or manifest drift and pre-fills revocation or re-audit alerts in Acta Seals (`VOIDED_ON_DRIFT`).

### Living Passports (Downstream Proof)

Reproducible public bundle builds anchor to `https://vantages.app/showcase/acta-radar-sigil` (`app_id: acta-radar`).

## Canonical Portal Links (`https://vantages.app`)

- Store Page: https://vantages.app/plugins/acta-radar
- Living Passport: https://vantages.app/showcase/acta-radar-sigil
- KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Launch Blog Dispatch: https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
