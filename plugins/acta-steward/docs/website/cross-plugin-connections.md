# Cross-Plugin Connections -- Acta Steward in the Scan-to-Seal Living Loop

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->

The five VOS Acta EmDash plugins share clean data contracts without runtime tight coupling or Ring 0 core forks:

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.3\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.0\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## Integration Edges for Acta Steward

### acta-seals (Oversight Precondition)

Provides Art. 4 / Art. 14 Steward competency and oversight status signals ahead of four-eyes Acta Seals publication gates.

### acta-remix (Contributor Boundary)

Defines the Role 20 training modules and non-publishing boundary rules mirrored by Acta Remix `DRAFT_UNSEALED` workflows.

### emdash-docs MCP (Knowledge Sync)

Surfaces read-only docs helper routing (`search-docs`) aligned with `https://vantages.app/docs` and `https://vantages.app/courses`.

### Living Passports (Public Attestation)

Artifact parity seals trace cleanly through `https://vantages.app/showcase/acta-steward-sigil` (`app_id: acta-steward`).

## Canonical Portal Links (`https://vantages.app`)

- Store Page: https://vantages.app/plugins/acta-steward
- Living Passport: https://vantages.app/showcase/acta-steward-sigil
- KnowX Umbrella Guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- Launch Blog Dispatch: https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
