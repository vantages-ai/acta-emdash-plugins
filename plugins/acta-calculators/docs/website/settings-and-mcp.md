# Settings, Routes & MCP Reference -- Acta Calculators (`v1.9.0`)

<!-- SYNC:VERSION_HEADER slug=acta-calculators version=1.9.0 id=r_ent2fncidz5hik4m -->

## Plugin Settings (`settingsSchema`)

- No external settings required (`settingsSchema: {}`).

## Registered Sandbox Routes (`6`)

- `admin`
- `health`
- `evaluate`
- `quote`
- `quotes`
- `mcp_simulate`

## MCP Tool Contracts

- **`acta_calculators_simulate`** (`route: mcp_simulate`, `permission: content:read`, `destructive: false`): Simulate a deterministic EU AI Act 4-tier risk classification, Art. 99 penalty ceiling, and EUR-to-Acta Credits quote (1 EUR = 10 Cr) with RFC 8785 digest (0 Cr debited).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Jurisdiction-specific national penalty implementation variations beyond published EU AI Act Art. 99 text remain `NOT_CHECKED` in the standalone plugin.
- `NOT_CHECKED`: Binding legal qualification of borderline Annex I / Annex III systems requires accredited legal counsel (`NOT_CHECKED` by automated formulas).
