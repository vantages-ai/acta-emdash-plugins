# Features & Architecture -- Acta Steward (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-steward` |
| Live D1 Version | `1.9.0` |
| Registry Plugin ID | `r_ieznhgeueemaotfd` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `bc24f5a08ce78ca4d48d4607af717358be6eaacefc650c370cb826b8d80b9e1d` |
| Manifest SHA-256 | `4ab0a16c3fc469f96ef9ed3c4f1ebdb4c9b97cf26dfd95eba6edecf395a1f10a` |
| Backend SHA-256 | `a681949edeb85d5795fa593094f1ac27c81d4f00b605799560852bb4f1ce9fdc` |
| Public Store Page | `https://vantages.app/plugins/acta-steward` |
| Living Passport | `https://vantages.app/showcase/acta-steward-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Execution Boundary & V8 Isolate Containment

@vantages/acta-steward compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`, `schema:read`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/steward`
- **Dashboard Widgets:** `steward-progress`
- **Saved-Entry Editor Panels:** None
- **Plugin-Scoped Storage Collections:**
  - `steward_art4` -- indexes: `[]`
  - `steward_templates` -- indexes: `["tenantId","kind","active"]`
  - `steward_envelopes` -- indexes: `["tenantId","subjectHash","templateId","status","expiresAt"]`
  - `steward_audit_events` -- indexes: `["tenantId","envelopeId","eventType","createdAt"]`

## Hooks & Event Lifecycle

- **Registered Hooks:** None (route & MCP driven)

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
