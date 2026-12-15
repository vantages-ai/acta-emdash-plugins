# Acta Steward (`@vantages/acta-steward`) -- Website Documentation

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.1 id=r_ieznhgeueemaotfd -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-steward` |
| Live D1 Version | `1.9.1` |
| Registry Plugin ID | `r_ieznhgeueemaotfd` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `b9dbb9b5c0f4840f395ab66211954914c46f461adf343008cc24d8f73f1249fd` |
| Manifest SHA-256 | `f239262bc65d3d2f490bda46bbf185323a3db33cc2b547c4b9f3634ecf585212` |
| Backend SHA-256 | `fb2f9c1406c89b09f32dcfbd13d76063b33b7e247c1507c0f310e7ecec1b31b7` |
| Public Store Page | `https://vantages.app/plugins/acta-steward` |
| Living Passport | `https://vantages.app/showcase/acta-steward-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

Manages structured EU AI Act Article 4 AI Literacy and Article 14 human-oversight governance attestation envelopes (`steward_envelopes`, `steward_templates`, `steward_audit_events`), computes RFC 8785 subject hashes cleanly inside V8 isolates (`zero node:*`), exposes a zero-PII public `attestation-status` endpoint, and links teams directly to canonical curriculum at `https://vantages.app/courses`.

## Table of Contents

1. [Getting Started](./getting-started.md)
2. [Features & Architecture](./features-and-architecture.md)
3. [Cross-Plugin Connections](./cross-plugin-connections.md)
4. [Settings & MCP Reference](./settings-and-mcp.md)
5. [Troubleshooting](./troubleshooting.md)

## Works Without / Optional / Requires

- **Works without:** Starter mode operates 100% locally (`0 EUR / 100 Cr`, zero outbound network calls, `allowedHosts: []`, zero credits debited) for internal Art. 4 training tracking and Role 20 boundary docs.
- **Optional:** Optional `Acta CMS Chamber` (`2,485 EUR / 90d` / `24,850 Cr` at `1 EUR = 10 Cr`) includes `3x` `CERT-2` Steward Academy seats (`https://vantages.app/courses`) for Role 40 accredited partner chambers.
- **Requires:** Human Steward (`Role >= 40`) review to issue or revoke formal oversight templates; internal governance attestation records explicitly remain non-eIDAS and never replace legal advice.

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.

---
Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
