<!-- SYNC:VERSION_HEADER slug=acta-seals version=1.10.3 id=r_wrlaqngqttpwu6wv -->
Install `@vantages/acta-seals` (`v1.10.3`) inside EmDash CMS Admin:

1. Open `/_emdash/admin -> Governance -> Acta Seals` (or `/_emdash/admin/plugins`).
2. Verify publisher identity `did:web:vantages.app` and review declared capabilities (`content:read`, `content:revisions:read`, `content:publish`, `schema:read`, `hooks.content-policy:register`, `network:request`).
3. Click **Enable** as Human Steward (`Role.ADMIN = 50` via Passkey).
4. Configure optional settings safely via encrypted settings (zero secrets in code).

Standalone Starter mode runs at `0 EUR / 100 Cr` (`1 EUR = 10 VOS Credits`). See [Site Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite).
