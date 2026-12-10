# Settings, Routes & MCP Reference -- Acta Remix (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-remix version=1.9.0 id=r_7l2mfthp4fus7pnx -->

## Plugin Settings (`settingsSchema`)

- No external settings required (`settingsSchema: {}`).

## Registered Sandbox Routes (`6`)

- `admin`
- `health`
- `board`
- `draft`
- `templates`
- `mcp_templates`

## MCP Tool Contracts

- **`acta_remix_templates`** (`route: mcp_templates`, `permission: content:edit_own_drafts`, `destructive: false`): List, inspect, or create versioned RFC 8785 hash-locked draft remix_templates (strictly clamped to DRAFT_UNSEALED for Role 20 contributors, 0 Cr debited).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Automatic external git PR generation (`vantages-ai/acta-remix` worker flow) is separate from local D1 CMS draft storage and remains `NOT_CHECKED` inside EmDash isolate runtime.
- `NOT_CHECKED`: Semantic legal accuracy of drafted policy prose requires Human Steward review (`NOT_CHECKED` automatically).
