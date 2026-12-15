# Acta Steward (`@vantages/acta-steward`)

> **Suite:** VOS Acta 5-Pillar EmDash Governance Suite -- Pillar 2 -- EU AI Act Art. 4 AI Literacy & Art. 14 Oversight Records
> **Promise:** *"A license to run AI that revokes itself."*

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

## Overview

Manages structured EU AI Act Article 4 AI Literacy and Article 14 human-oversight governance attestation envelopes (`steward_envelopes`, `steward_templates`, `steward_audit_events`), computes RFC 8785 subject hashes cleanly inside V8 isolates (`zero node:*`), exposes a zero-PII public `attestation-status` endpoint, and links teams directly to canonical curriculum at `https://vantages.app/courses`.

## Works Without / Optional / Requires

- **Works without:** Starter mode operates 100% locally (`0 EUR / 100 Cr`, zero outbound network calls, `allowedHosts: []`, zero credits debited) for internal Art. 4 training tracking and Role 20 boundary docs.
- **Optional:** Optional `Acta CMS Chamber` (`2,485 EUR / 90d` / `24,850 Cr` at `1 EUR = 10 Cr`) includes `3x` `CERT-2` Steward Academy seats (`https://vantages.app/courses`) for Role 40 accredited partner chambers.
- **Requires:** Human Steward (`Role >= 40`) review to issue or revoke formal oversight templates; internal governance attestation records explicitly remain non-eIDAS and never replace legal advice.

## Capabilities, Surfaces & MCP Tools

- **Declared Capabilities:** `content:read`, `schema:read`, `admin.editor-draft:read`, `admin.editor-draft:patch`, `network:request`
- **Allowed Hosts:** `api.openai.com`, `api.anthropic.com`, `api.cloudflare.com`, `gateway.ai.cloudflare.com`
- **Storage Collections:** `steward_art4`, `steward_templates`, `steward_envelopes`, `steward_audit_events`, `steward_search_index`, `steward_rate_limits`
- **Admin Surfaces:** `/_emdash/admin -> Governance -> Acta Steward` (Pages: `/steward`, Widgets: `steward-progress`, Editor Panels: `steward-editor-assistant`)
- **MCP Tools (`4`):** `acta_steward_attestations` (`content:read`), `steward_ask_docs` (`content:read`), `steward_list_playbooks` (`content:read`), `steward_mcp_connect_config` (`content:read`)
- **HTTP / Block Routes (`12`):** `admin`, `editor/assistant`, `ask`, `widget-config`, `mcp/ask`, `mcp/playbooks`, `mcp/connect-guide`, `health`, `attestation-status`, `mcp/attestations`, `guide`, `search-docs`

## Documentation Suite (`docs/website/`)

- [Getting Started](./docs/website/getting-started.md)
- [Features & Architecture](./docs/website/features-and-architecture.md)
- [Cross-Plugin Connections (Scan-to-Seal Living Loop)](./docs/website/cross-plugin-connections.md)
- [Settings, Storage & MCP Reference](./docs/website/settings-and-mcp.md)
- [Troubleshooting](./docs/website/troubleshooting.md)
- [Umbrella KnowX Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite)

## Connected Ecosystem Plugins

- **acta-seals (Oversight Precondition):** Provides Art. 4 / Art. 14 Steward competency and oversight status signals ahead of four-eyes Acta Seals publication gates.
- **acta-remix (Contributor Boundary):** Defines the Role 20 training modules and non-publishing boundary rules mirrored by Acta Remix `DRAFT_UNSEALED` workflows.
- **emdash-docs MCP (Knowledge Sync):** Surfaces read-only docs helper routing (`search-docs`) aligned with `https://vantages.app/docs` and `https://vantages.app/courses`.
- **Living Passports (Public Attestation):** Artifact parity seals trace cleanly through `https://vantages.app/showcase/acta-steward-sigil` (`app_id: acta-steward`).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.

## Disclaimer

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
