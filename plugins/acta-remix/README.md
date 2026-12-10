# Acta Remix (`@vantages/acta-remix`)

> **Suite:** VOS Acta 5-Pillar EmDash Governance Suite -- Pillar 4 -- E1..E6 Draft Candidate Studio & Idempotent Template Staging
> **Promise:** *"A license to run AI that revokes itself."*

<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-remix` |
| Live D1 Version | `1.9.0` |
| Registry Plugin ID | `r_7l2mfthp4fus7pnx` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `e6ed06defbe31a115acc38e54c1072c33d6059e7a9377984303ab7c97b30e15a` |
| Manifest SHA-256 | `ee16e559ea992797f82bfb3f8129f1dd5da82259f2ed2da1b26cc06cff3791d8` |
| Backend SHA-256 | `8139c70331ee84f8f79923a2f75c93200673222ef48136a210d8476cce19fcae` |
| Public Store Page | `https://vantages.app/plugins/acta-remix` |
| Living Passport | `https://vantages.app/showcase/acta-remix-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Overview

Standardizes evidence authoring across stages E1 through E6 inside EmDash Admin (`Templates`, `Drafts`, `Dockets` tabs) using versioned RFC 8785 hash-locked templates (`remix_templates`), CAS idempotency locks (`remix_drafts`), strict `DRAFT_UNSEALED` clamping (`content:write` without `content:publish`), and MCP `acta_remix_templates` so agents and contributors never bypass Steward review.

## Works Without / Optional / Requires

- **Works without:** Operates 100% locally at `0 EUR / 100 Cr` (`allowedHosts: []`, zero outbound requests, zero credit debits) inside any EmDash D1 instance.
- **Optional:** Pairs optionally with `acta-seals` for four-eyes approval promotion and with 48h Partner/Managing Partner Evidence Review (`850 EUR / 8,500 Cr` at `1 EUR = 10 Cr`) on `https://vantages.app/pages/evidence-review-48h`.
- **Requires:** Human Steward (`Role >= 40`) intervention in `Acta Seals` or native EmDash Admin to transition any `DRAFT_UNSEALED` candidate created by `acta-remix` to `published`.

## Capabilities, Surfaces & MCP Tools

- **Declared Capabilities:** `content:read`, `content:write`
- **Allowed Hosts:** `[]` (none)
- **Storage Collections:** `remix_dockets`, `remix_drafts`, `remix_templates`
- **Admin Surfaces:** `/_emdash/admin -> Governance -> Acta Remix` (Pages: `/remix`, Widgets: none, Editor Panels: none)
- **MCP Tools (`1`):** `acta_remix_templates` (`content:edit_own_drafts`)
- **HTTP / Block Routes (`6`):** `admin`, `health`, `board`, `draft`, `templates`, `mcp_templates`

## Documentation Suite (`docs/website/`)

- [Getting Started](./docs/website/getting-started.md)
- [Features & Architecture](./docs/website/features-and-architecture.md)
- [Cross-Plugin Connections (Scan-to-Seal Living Loop)](./docs/website/cross-plugin-connections.md)
- [Settings, Storage & MCP Reference](./docs/website/settings-and-mcp.md)
- [Troubleshooting](./docs/website/troubleshooting.md)
- [Umbrella KnowX Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite)

## Connected Ecosystem Plugins

- **acta-radar (Gap Intake):** Converts `acta-radar` readiness gaps and `/bot` findings into structured E1..E3 candidate draft scaffolds.
- **acta-steward (Role 20 Scope):** Shares Role 20 boundary discipline and Art. 4 oversight readiness metadata with Acta Steward.
- **acta-seals (Mandatory Gate):** All `DRAFT_UNSEALED` candidates generated in Acta Remix pass through `acta-seals` before reaching public routes.
- **Living Passports (Public Proof):** Source parity anchors cleanly to `https://vantages.app/showcase/acta-remix-sigil` (`app_id: acta-remix`).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Automatic external git PR generation (`vantages-ai/acta-remix` worker flow) is separate from local D1 CMS draft storage and remains `NOT_CHECKED` inside EmDash isolate runtime.
- `NOT_CHECKED`: Semantic legal accuracy of drafted policy prose requires Human Steward review (`NOT_CHECKED` automatically).

## Disclaimer

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED. Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
