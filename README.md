# Acta EmDash Governance Plugins (`vantages-ai/acta-emdash-plugins`)

> **Official First-Party Open-Source Source Suite for EmDash CMS (`emdash@1.7.1` / `@emdash-cms/plugin-cli@0.13.8`)**
> *"A license to run AI that revokes itself."* -- *"Your AI can write. Only a human can publish."*

This repository hosts the complete sandboxed TypeScript source, two-tier documentation (`docs/registry/` and `docs/website/`), deterministic visual assets, provenance digests (`PROVENANCE.json`), and one-command reproducible build verification for all five VOS Acta Governance CMS plugins.

## Suite Inventory (Synced with Live Production D1)

| Plugin | Live Version | Registry ID | Declared Capabilities | Public Surfaces (`vantages.app`) |
| :--- | :--- | :--- | :--- | :--- |
| [`@vantages/acta-seals`](./plugins/acta-seals/README.md) | `1.10.4` | `r_wrlaqngqttpwu6wv` | `content:read`, `content:revisions:read`, `content:publish`, `schema:read`, `hooks.content-policy:register`, `network:request` | [Store](https://vantages.app/plugins/acta-seals) / [Passport](https://vantages.app/showcase/acta-seals-sigil) |
| [`@vantages/acta-radar`](./plugins/acta-radar/README.md) | `1.9.2` | `r_sp75zncsdaea6rh5` | `content:read`, `schema:read`, `network:request:unrestricted`, `network:request` | [Store](https://vantages.app/plugins/acta-radar) / [Passport](https://vantages.app/showcase/acta-radar-sigil) |
| [`@vantages/acta-steward`](./plugins/acta-steward/README.md) | `1.9.1` | `r_ieznhgeueemaotfd` | `content:read`, `schema:read`, `admin.editor-draft:read`, `admin.editor-draft:patch`, `network:request` | [Store](https://vantages.app/plugins/acta-steward) / [Passport](https://vantages.app/showcase/acta-steward-sigil) |
| [`@vantages/acta-remix`](./plugins/acta-remix/README.md) | `1.9.0` | `r_7l2mfthp4fus7pnx` | `content:read`, `content:write` | [Store](https://vantages.app/plugins/acta-remix) / [Passport](https://vantages.app/showcase/acta-remix-sigil) |
| [`@vantages/acta-calculators`](./plugins/acta-calculators/README.md) | `1.9.0` | `r_ent2fncidz5hik4m` | `content:read` | [Store](https://vantages.app/plugins/acta-calculators) / [Passport](https://vantages.app/showcase/acta-calculators-sigil) |

## Scan-to-Seal Living Loop Architecture

See full architectural breakdown in [`docs/SCAN-TO-SEAL-LIVING-LOOP.md`](./docs/SCAN-TO-SEAL-LIVING-LOOP.md) and the live documentation guide: https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite

```mermaid
flowchart LR
  CALC["acta-calculators 1.9.0\nquote-only, 0 Cr"] -->|"intake sizing"| RADAR["acta-radar 1.9.2\nInvestigate, ownership, crawl,\nDrift Sentinel"]
  REMIX["acta-remix 1.9.0\nRole 20 drafts, CAS lock"] -->|"gated publish"| SEALS["acta-seals 1.10.4\nHLP gate, Field Diff, Art. 14,\nExpress Approve"]
  STEWARD["acta-steward 1.9.1\nArt. 4 / Art. 14 attestations"] -->|"zero-PII attestation-status"| SEALS
  RADAR -->|"Drift or void triage"| SEALS
  SEALS -->|"RFC 8785 / PQC seal"| PASSPORT["Living Passports\n/showcase/acta-*-sigil"]
```

## One-Command Parity Verification

```bash
git clone https://github.com/vantages-ai/acta-emdash-plugins.git
cd acta-emdash-plugins
npm ci
node scripts/verify-parity.mjs
npm run validate --workspaces
```

See [`VERIFY.md`](./VERIFY.md) for full details on SHA-256 provenance verification and `source-parity.json`.

## Related Repositories & Canonical Surfaces

- **Site-Kit & Evidence Verifier:** https://github.com/vantages-ai/governance-evidence
- **Live Demo Portals (One Repo, Three Doors):** https://vantages.app/demos
- **Canonical Plugin Directory:** https://vantages.app/plugins
- **Living Passports Showcase:** https://vantages.app/showcase
- **Governance Stack Guide:** https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite
- **Global FAQ:** https://vantages.app/docs/faq#how-do-acta-5-emdash-governance-plugins-connect-and-verify
- **Launch Dispatch:** https://vantages.app/blog/acta-5-pillar-emdash-governance-plugins-reproducible-passports
- **Pricing Anchor (`1 EUR = 10 VOS Credits`):** Starter `0 EUR / 100 Cr` -> Room `850 EUR / 8,500 Cr` (48h Evidence Review at `https://vantages.app/pages/evidence-review-48h`) -> Chamber `2,485 EUR / 24,850 Cr` -> Enterprise `4,985 EUR/yr / 49,850 Cr`.

## Confirmed Facts vs Declared `NOT_CHECKED`

- **Confirmed:** Source builds cleanly inside V8 isolate sandbox limits (`0 node:*` imports, `< 256 KiB` bundle size), `PROVENANCE.json` digests match the committed `manifest.json` and `backend.js` artifacts, and Tier-1 section files remain under `1,800` characters.
- **`NOT_CHECKED`:** Customer production D1 runtime states, encrypted Cloudflare BYO secrets, and external `@emdash-cms/plugin-registry` ATProto federation remain `NOT_CHECKED` in offline repository checks.

## License & Attribution

Licensed under [Apache-2.0](./LICENSE). Author: Ioan Ciprian Popa | Managing Partner / Vantages Applied AI SRL (Brussels, Belgium).

Acta Governance CMS plugins support technical governance, audit-readiness, and evidence workflows. They are not legal advice and do not certify statutory compliance by themselves. Unverified dimensions remain explicitly recorded as NOT_CHECKED.
