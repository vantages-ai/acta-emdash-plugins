# Verify Reproducible Plugin Parity (`VERIFY.md`)

This verification workflow confirms that every plugin under `plugins/acta-*` validates against `@emdash-cms/plugin-cli@0.13.8`, contains zero forbidden runtime imports (`node:*`, `@vos/*`), matches its committed `PROVENANCE.json` SHA-256 digests, and compiles cleanly from TypeScript source.

## Quick Run (One Command)

```bash
npm ci
node scripts/verify-parity.mjs
npm run validate --workspaces
```

The script outputs a JSON report and updates `source-parity.json` with per-plugin results:

- **`EXACT_MATCH`**: Rebuilt `runtime/plugin.mjs` is byte-for-byte identical (`SHA-256`) to `backend.js`.
- **`STRUCTURAL_PARITY_VERIFIED`**: Fresh `@emdash-cms/plugin-cli@0.13.8` build + `bundlePlugin validateOnly` succeeded cleanly with identical plugin ID, version, declared capabilities, hooks, routes, MCP tool names, storage collections, and zero forbidden runtime imports (minor wrapper/sourcemap byte differences remain explicitly disclosed rather than hidden).
- **`NOT_CHECKED`**: Local compiler invocation was skipped (for example if `node_modules` has not been installed yet).

## Provenance Checks Performed

1. Checks live `manifest.json` and `backend.js` SHA-256 hashes and recomputes `bundleSha256` (`sha256("${manifestSha256}:${backendSha256}:${pluginId}")`) against `PROVENANCE.json`.
2. Validates every `emdash-plugin.jsonc` schema, Tier-1 section lengths (`< 2,000` graphemes), and image artifacts.
3. Scans all `.ts` files under `plugins/*/src/` for forbidden `node:*` or `@vos/*` imports.
4. Compiles each plugin from `src/plugin.ts` into a temporary directory using `@emdash-cms/plugin-cli@0.13.8` and verifies `< 256 KiB` bundle compliance.

Authority: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI.
