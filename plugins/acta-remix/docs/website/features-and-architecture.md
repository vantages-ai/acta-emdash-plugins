# Features & Architecture -- Acta Remix (`v1.9.0`)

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

## Execution Boundary & V8 Isolate Containment

@vantages/acta-remix compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`, `content:write`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/remix`
- **Dashboard Widgets:** None
- **Saved-Entry Editor Panels:** None
- **Plugin-Scoped Storage Collections:**
  - `remix_dockets` -- indexes: `["appId"]`
  - `remix_drafts` -- indexes: `["draftId","tenantId"]`
  - `remix_templates` -- indexes: `["tenantId","templateKey","version","stage"]`

## Hooks & Event Lifecycle

- **Registered Hooks:** None (route & MCP driven)

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Automatic external git PR generation (`vantages-ai/acta-remix` worker flow) is separate from local D1 CMS draft storage and remains `NOT_CHECKED` inside EmDash isolate runtime.
- `NOT_CHECKED`: Semantic legal accuracy of drafted policy prose requires Human Steward review (`NOT_CHECKED` automatically).
