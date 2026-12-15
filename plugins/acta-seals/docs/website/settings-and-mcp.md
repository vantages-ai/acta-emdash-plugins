# Settings, Routes & MCP Reference -- Acta Seals (`v1.10.4`)

<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.4 id=r_wrlaqngqttpwu6wv -->

## Plugin Settings (`settingsSchema`)

- `gateMode` (`select`, default: `enforce`) -- Publishing Gate Mode
- `watchedCollections` (`string`, default: ``) -- Watched Collections (blank = auto via schema:read)
- `reviewIntervalDays` (`number`, default: `90`) -- Default Review Freshness Interval (days)
- `autoExpireToDraft` (`boolean`, default: `false`) -- Auto-unpublish expired entries via cron
- `roomLicenseKey` (`secret`, default: `<encrypted-secret>`) -- Room, Chamber, or Enterprise License Key (emsk_*)
- `submitGovernancePings` (`boolean`, default: `false`) -- Submit governed URLs & digests to Clearinghouse
- `domainVerificationKey` (`string`, default: ``) -- Domain Attestation Key (16-64 hex)
- `clearinghouseEndpoint` (`select`, default: `https://vantages.app/_emdash/api/plugins/r_wrlaqngqttpwu6wv/ping-intake`) -- Governance Push Endpoint
- `siteUrl` (`string`, default: `https://vantages.app`) -- Site URL
- `governanceUrlRules` (`string`, default: ``) -- URL rules (advanced)
- `checklistMode` (`select`, default: `observe`) -- Pre-Publish Checklist Mode (F7)
- `holdAiMcpPublishes` (`boolean`, default: `true`) -- Hold AI / MCP automated publishes for Role >= 40 human approval
- `clientAttestationMode` (`select`, default: `advisory`) -- Role 30 Client Attestation Policy
- `retentionDays` (`number`, default: `365`) -- Audit History Retention Window (days)

## Registered Sandbox Routes (`13`)

- `admin`
- `editor/seal`
- `mcp/docket`
- `mcp/submit-approval`
- `mcp/request-seal`
- `mcp/changes`
- `mcp/send-back`
- `mcp/queue`
- `settings`
- `health`
- `counter-sign`
- `hydrate-corpus`
- `ping-intake`

## MCP Tool Contracts

- **`acta_seals_docket_overview`** (`route: mcp/docket`, `permission: content:read`, `destructive: false`): Inspect pending editorial approvals, review freshness schedule, expiring content, and Hash-Locked seal posture.
- **`acta_submit_for_editorial_approval`** (`route: mcp/submit-approval`, `permission: content:edit_own_drafts`, `destructive: false`): Record a contributor editorial approval handover and RFC 8785 digest request without bypassing Role 50 gates.
- **`acta_request_notarial_seal`** (`route: mcp/request-seal`, `permission: content:edit_any`, `destructive: true`): Submit a four-eyes Chamber 00 / Own Chamber notarial seal request after explicit human steward confirmation.
- **`acta_seals_field_changes`** (`route: mcp/changes`, `permission: content:read`, `destructive: false`): Compute field-level diff between the approved revision and the current draft of a governed entry.
- **`acta_seals_send_back`** (`route: mcp/send-back`, `permission: content:edit_any`, `destructive: false`): Send a submitted entry back to draft revisions (CHANGES_REQUESTED) with a mandatory editorial reason.
- **`acta_seals_approval_queue`** (`route: mcp/queue`, `permission: content:read`, `destructive: false`): List pending approval, changes-requested, and draft-ahead entries awaiting human review.

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Live Cloudflare Worker tenant configuration and encrypted settings held inside customer D1 remain `NOT_CHECKED` from public source alone.
- `NOT_CHECKED`: External `@emdash-cms/plugin-registry` ATProto publication status is `NOT_CHECKED` until `STAGE-SEN-603` when `vantages.app` XRPC PDS routing is provisioned.
- `NOT_CHECKED`: Post-publication legal sufficiency of human oversight records remains the accountability of the Human Steward and legal counsel.
