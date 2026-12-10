# Features & Architecture -- Acta Seals (`v1.10.3`)

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-seals` |
| Live D1 Version | `1.10.3` |
| Registry Plugin ID | `r_wrlaqngqttpwu6wv` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `f3cfd02e4cacf09524a99ec2a9014effee5c4b133cff80d282f7f5c2534bb9ed` |
| Manifest SHA-256 | `be775dfec0118c2904f13393b8abf41923bd201cd8b489ac0320360956e62b63` |
| Backend SHA-256 | `8fe7ed835f0664f0077a2b17d3c5c27f0d4d7ca57640645247542fa32e74b1a2` |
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

## Hooks & Event Lifecycle

- **Registered Hooks:** `plugin:install`, `plugin:activate`, `plugin:deactivate`, `content:afterSave`, `content:beforePublish`, `content:beforeSchedule`, `content:afterPublish`, `content:afterUnpublish`, `content:afterDelete`, `cron`

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.
