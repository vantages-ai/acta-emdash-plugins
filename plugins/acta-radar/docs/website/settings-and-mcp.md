# Settings, Routes & MCP Reference -- Acta Radar (`v1.9.2`)

<!-- SYNC:VERSION_HEADER slug=acta-radar version=1.9.2 id=r_sp75zncsdaea6rh5 -->

## Plugin Settings (`settingsSchema`)

- `cloudflareAccountId` (`string`, default: ``) -- Cloudflare Account ID (optional Engine 2 BYO)
- `cloudflareApiToken` (`secret`, default: `<encrypted-secret>`) -- Cloudflare URL Scanner v2 API Token (optional BYO)
- `allowPublicCfScans` (`boolean`, default: `false`) -- Allow Engine 2 Public scans (requires verified ownership)

## Registered Sandbox Routes (`7`)

- `admin`
- `health`
- `scan`
- `board`
- `mcp/scan`
- `mcp/reports`
- `mcp/problems`

## MCP Tool Contracts

- **`acta_radar_scan`** (`route: mcp/scan`, `permission: content:read`, `destructive: false`): Run a Quick 1-page AI governance scan or verified crawl batch and return an RFC 8785 receipt with NOT_CHECKED gaps.
- **`acta_radar_reports`** (`route: mcp/reports`, `permission: content:read`, `destructive: false`): List actor and tenant-scoped Acta Radar scan receipts filtered by visibility.
- **`acta_radar_problems`** (`route: mcp/problems`, `permission: content:read`, `destructive: false`): List tenant-scoped governance health problems (broken citations, RFC 9116 security.txt expiry, llms.txt voided exclusions, and Drift Sentinel alerts).

## Confirmed Facts vs Declared `NOT_CHECKED`

- `NOT_CHECKED`: Client-side runtime JavaScript firing after interactive consent clicks remains `NOT_CHECKED` by server-side HTTP header/HTML probes.
- `NOT_CHECKED`: External Cloudflare URL Scanner v2 quotas depend on customer-owned BYO API credentials and are `NOT_CHECKED` in offline tests.
- `NOT_CHECKED`: Standalone repository mirrors vendor the 7 pure Web-standard helper modules from `Acta-CMS/acta-radar/src/`; live host network latency is `NOT_CHECKED` offline.
