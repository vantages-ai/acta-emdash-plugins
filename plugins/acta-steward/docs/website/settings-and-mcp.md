# Settings, Routes & MCP Reference -- Acta Steward (`v1.9.1`)

<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.1 id=r_ieznhgeueemaotfd -->

## Plugin Settings (`settingsSchema`)

- `consentVersion` (`string`, default: `2026.1`) -- Attestation Consent Version
- `consentWording` (`string`, default: `I confirm that I have reviewed this governance attestation record under EU AI Act Art. 4 and Art. 14 oversight rules. This is an internal governance attestation record, not an eIDAS electronic signature.`) -- Attestation Consent Wording (non-eIDAS governance record)
- `expiryDays` (`number`, default: `365`) -- Attestation Validity Period (days)
- `retentionSignedRecordsYears` (`number`, default: `5`) -- Attestation Record Retention (years)
- `aiProvider` (`select`, default: `deterministic_local`) -- Assistant AI Provider (BYOK or Deterministic Zero-LLM)
- `aiApiKey` (`secret`, default: `<encrypted-secret>`) -- BYOK LLM API Key (Encrypted)
- `aiModel` (`string`, default: `gpt-4.1-mini`) -- BYOK Model Identifier
- `authorityMode` (`select`, default: `propose_with_approval`) -- Editor Panel Authority Mode
- `publicAskEnabled` (`boolean`, default: `true`) -- Enable Public Cited POST /ask Route
- `siteOrigin` (`string`, default: `https://vantages.app`) -- Canonical Site Origin (for Triple-MCP Connect)

## Registered Sandbox Routes (`12`)

- `admin`
- `editor/assistant`
- `ask`
- `widget-config`
- `mcp/ask`
- `mcp/playbooks`
- `mcp/connect-guide`
- `health`
- `attestation-status`
- `mcp/attestations`
- `guide`
- `search-docs`

## MCP Tool Contracts

- **`acta_steward_attestations`** (`route: mcp/attestations`, `permission: content:read`, `destructive: false`): Query EU AI Act Art. 4, Art. 14, and Role 20 governance attestation records and templates for the current tenant (read-only, 0 Cr).
- **`steward_ask_docs`** (`route: mcp/ask`, `permission: content:read`, `destructive: false`): Query the indexed EmDash governance corpus with citations and an RFC 8785 retrieval digest (0 Cr).
- **`steward_list_playbooks`** (`route: mcp/playbooks`, `permission: content:read`, `destructive: false`): List 1-click governance playbooks mapped to the 10 canonical A0..A5 Acta AI actions (0 Cr).
- **`steward_mcp_connect_config`** (`route: mcp/connect-guide`, `permission: content:read`, `destructive: false`): Generate ready-to-copy Triple-MCP Connect configs for Claude, ChatGPT, VS Code, Cursor, Goose, and Antigravity (0 Cr).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Completion of offline classroom or third-party HR LMS trainings outside EmDash remains `NOT_CHECKED` unless logged in `steward_envelopes`.
- `NOT_CHECKED`: Qualified eIDAS identity validation is out of scope and `NOT_CHECKED` by this plugin.
- `NOT_CHECKED`: Regulatory adequacy of organization-wide AI literacy programs remains subject to human DPO/legal review.
