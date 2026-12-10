# Settings, Routes & MCP Reference -- Acta Steward (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.0 id=r_ieznhgeueemaotfd -->

## Plugin Settings (`settingsSchema`)

- `consentVersion` (`string`, default: `2026.1`) -- Attestation Consent Version
- `consentWording` (`string`, default: `I confirm that I have reviewed this governance attestation record under EU AI Act Art. 4 and Art. 14 oversight rules. This is an internal governance attestation record, not an eIDAS electronic signature.`) -- Attestation Consent Wording (non-eIDAS governance record)
- `expiryDays` (`number`, default: `365`) -- Attestation Validity Period (days)
- `retentionSignedRecordsYears` (`number`, default: `5`) -- Attestation Record Retention (years)

## Registered Sandbox Routes (`6`)

- `admin`
- `health`
- `attestation-status`
- `mcp/attestations`
- `guide`
- `search-docs`

## MCP Tool Contracts

- **`acta_steward_attestations`** (`route: mcp/attestations`, `permission: content:read`, `destructive: false`): Query EU AI Act Art. 4, Art. 14, and Role 20 governance attestation records and templates for the current tenant (read-only, 0 Cr).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
