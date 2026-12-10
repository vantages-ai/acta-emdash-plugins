# The Scan-to-Seal Living Loop Across VOS Acta Plugins

This shared architecture document maps how the five first-party EmDash Governance CMS plugins interact cleanly across `Role.CONTRIBUTOR = 20` authoring and `Role.ADMIN >= 40/50` Steward enforcement.

## Pipeline Stages

| Stage | Responsible Plugin | Key Inputs / Outputs | Boundary Guarantee |
| :--- | :--- | :--- | :--- |
| 0. Intake Sizing | `@vantages/acta-calculators` (`1.9.0`) | 4-tier EU AI Act risk tier + Art. 99 ceiling + RFC 8785 `calculator_quotes` | Strictly quote-only (`0 Cr`, `allowedHosts: []`) |
| 1. Readiness & Drift | `@vantages/acta-radar` (`1.9.2`) | 5-Tab Investigate, domain ownership verification, `90d/13mo` receipts, Drift Sentinel | Per-hop SSRF validation, zero HTML body stored |
| 2. Draft Authoring | `@vantages/acta-remix` (`1.9.0`) | E1..E6 versioned RFC 8785 `remix_templates` + CAS idempotent `remix_drafts` | Clamped to `DRAFT_UNSEALED` (`no content:publish`) |
| 3. Steward Attestation | `@vantages/acta-steward` (`1.9.0`) | Art. 4 / Art. 14 training & oversight envelopes (`steward_envelopes`) | Zero-PII `attestation-status`, non-eIDAS disclosure |
| 4. Publish Interlock & Seal | `@vantages/acta-seals` (`1.10.3`) | Four-eyes approval, Field-Level Diff (`mcp/changes`), HLP gate, FIPS 204 trigger | Auto-revokes on drift (`VOIDED_ON_DRIFT`) |

## Proof-of-Source Living Passports (`RULE-SHOWCASE-ONTOLOGY`)

Each plugin release pairs with a Living Passport at `https://vantages.app/showcase/<slug>-sigil` (`app_id: <slug>`). If source parity or deployed manifest hashes diverge, `VOIDED_ON_DRIFT` marks the passport revoked until a Human Steward (`Role = 50`) completes re-review.

## Confirmed Facts vs Declared `NOT_CHECKED`

- All cross-plugin workflows preserve strict 4-Ring EmDash containment (`zero Ring 0 edits`).
- Runtime D1 records in production client tenants remain `NOT_CHECKED` by static source mirrors.
