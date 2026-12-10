# Features & Architecture -- Acta Radar (`v1.9.2`)

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-radar` |
| Live D1 Version | `1.9.2` |
| Registry Plugin ID | `r_sp75zncsdaea6rh5` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `b265044c30f123560d868bbe3a5f12cddf481b5e42c560e5c183cfcd26f8d431` |
| Manifest SHA-256 | `8dcc14c683a3eb5eb00571f190bf4dae4d4cae5afd244029d3d283d746704a2a` |
| Backend SHA-256 | `9bc58e281f8558c0ef11b30e10fb33f6ebf9273519f049decd01eaf92cda854b` |
| Public Store Page | `https://vantages.app/plugins/acta-radar` |
| Living Passport | `https://vantages.app/showcase/acta-radar-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Execution Boundary & V8 Isolate Containment

@vantages/acta-radar compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`, `schema:read`, `network:request:unrestricted`, `network:request`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/radar`
- **Dashboard Widgets:** `radar-summary`
- **Saved-Entry Editor Panels:** None
- **Plugin-Scoped Storage Collections:**
  - `radar_findings` -- indexes: `["tenantId","visibility",["tenantId","createdAt"],["visibility","createdAt"]]`
  - `radar_watchlist_alerts` -- indexes: `["tenantId",["tenantId","status"]]`
  - `radar_watchlists` -- indexes: `["tenantId",["tenantId","domain"]]`

## Hooks & Event Lifecycle

- **Registered Hooks:** `plugin:activate`, `cron`, `plugin:deactivate`

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.
