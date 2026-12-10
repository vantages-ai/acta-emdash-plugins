# Features & Architecture -- Acta Calculators (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->
| Property | Verified Value |
| :--- | :--- |
| Package | `@vantages/acta-calculators` |
| Live D1 Version | `1.9.0` |
| Registry Plugin ID | `r_ent2fncidz5hik4m` |
| Publisher Identity | `did:web:vantages.app` (`https://vantages.app`) |
| License | `Apache-2.0` |
| Bundle SHA-256 | `1367228b5e977523cfeef58a2418ce36258c1543a3ca26a68412601ac045d435` |
| Manifest SHA-256 | `ffbff1916c5bf4e5dd2c97e12ca1648caac5880f84914adf30f6583eefbc4c19` |
| Backend SHA-256 | `b6c7eadde275f347da07b4b490f284a133195547832f52cb051bf87719be24b5` |
| Public Store Page | `https://vantages.app/plugins/acta-calculators` |
| Living Passport | `https://vantages.app/showcase/acta-calculators-sigil` |
| Public Source Repo | `https://github.com/vantages-ai/acta-emdash-plugins` |

## Execution Boundary & V8 Isolate Containment

@vantages/acta-calculators compiles to a single sandboxed V8 Isolate artifact (`backend.js`) with zero `node:*` built-in imports and zero direct `@vos/core` host imports. Host CMS mutations pass exclusively through EmDash sandboxed capabilities (`content:read`).

## Admin UI Surfaces & Storage Indexes

- **Admin Pages:** `/calculators`
- **Dashboard Widgets:** None
- **Saved-Entry Editor Panels:** None
- **Plugin-Scoped Storage Collections:**
  - `calculator_quotes` -- indexes: `["tenantId","quoteId","riskTier","createdAt"]`

## Hooks & Event Lifecycle

- **Registered Hooks:** None (route & MCP driven)

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Jurisdiction-specific national penalty implementation variations beyond published EU AI Act Art. 99 text remain `NOT_CHECKED` in the standalone plugin.
- `NOT_CHECKED`: Binding legal qualification of borderline Annex I / Annex III systems requires accredited legal counsel (`NOT_CHECKED` by automated formulas).
