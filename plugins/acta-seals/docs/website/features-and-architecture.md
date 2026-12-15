# Features & Architecture -- Acta Seals (`v1.10.4`)

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.4 id=r_wrlaqngqttpwu6wv -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-seals` |
| Live D1 Version | `1.10.4` |
| Registry Plugin ID | `r_wrlaqngqttpwu6wv` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `7ec6002bd5814904fc8aeef22f34546aea684ae1d6abfbc79082142ca07bb880` |
| Manifest SHA-256 | `2dc322626dc654866dc88550eca4a7e4bc263cd1d478fbbf7c9db78866ebbe5e` |
| Backend SHA-256 | `d2b9b60121d46988039ba6b6b07bd94b8ac4167368c5252bf7a29f76e0c40b10` |
| Public Store Page | `https://vantages.app/plugins/acta-seals` |
| Living Passport | `https://vantages.app/showcase/acta-seals-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Execution Boundary & V8 Isolate Containment

@vantages/acta-seals compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`, `content:revisions:read`, `content:publish`, `schema:read`, `hooks.content-policy:register`, `network:request`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/seals`
- **Dashboard Widgets:** `esl-summary`
- **Saved-Entry Editor Panels:** `seal`
- **Plugin-Scoped Storage Collections:**
  - `seals` -- indexes: `["state","collection","due","active","expiresAt",["active","expiresAt"]]`
  - `seals_settings` -- indexes: `["tenantId"]`
  - `seal_submissions` -- indexes: `["status","collection","submittedAt"]`
  - `handoff_verified` -- indexes: `[]`

## Hooks & Event Lifecycle

- **Registered Hooks:** `plugin:install`, `plugin:activate`, `plugin:deactivate`, `content:afterSave`, `content:beforePublish`, `content:beforeSchedule`, `content:afterPublish`, `content:afterUnpublish`, `content:afterDelete`, `cron`

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.
