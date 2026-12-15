<!-- SYNC:VERSION_HEADER slug=acta-steward version=1.9.1 id=r_ieznhgeueemaotfd -->
Install `@vantages/acta-steward` (`v1.9.1`) inside EmDash CMS Admin:

1. Open `/_emdash/admin -> Governance -> Acta Steward` (or `/_emdash/admin/plugins`).
2. Verify publisher identity `did:web:vantages.app` and review declared capabilities (`content:read`, `schema:read`, `admin.editor-draft:read`, `admin.editor-draft:patch`, `network:request`).
3. Click **Enable** as Human Steward (`Role.ADMIN = 50` via Passkey).
4. Configure optional settings safely via encrypted settings (zero secrets in code).

Standalone Starter mode runs at `0 EUR / 100 Cr` (`1 EUR = 10 VOS Credits`). See [Site Guide](https://vantages.app/docs/guide-acta-5-pillar-emdash-governance-plugin-suite).
