# Features & Architecture -- Acta Steward (`v1.9.1`)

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

## Execution Boundary & V8 Isolate Containment

@vantages/acta-steward compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`, `schema:read`, `admin.editor-draft:read`, `admin.editor-draft:patch`, `network:request`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/steward`
- **Dashboard Widgets:** `steward-progress`
- **Saved-Entry Editor Panels:** `steward-editor-assistant`
- **Plugin-Scoped Storage Collections:**
  - `steward_art4` -- indexes: `[]`
  - `steward_templates` -- indexes: `["tenantId","kind","active"]`
  - `steward_envelopes` -- indexes: `["tenantId","subjectHash","templateId","status","expiresAt"]`
  - `steward_audit_events` -- indexes: `["tenantId","envelopeId","eventType","createdAt"]`
  - `steward_search_index` -- indexes: `["collection","slug"]`
  - `steward_rate_limits` -- indexes: `["actorKey"]`

## Hooks & Event Lifecycle

- **Registered Hooks:** `content:afterSave`, `content:afterPublish`, `content:afterUnpublish`, `content:afterDelete`

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
