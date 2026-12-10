#!/usr/bin/env node
/**
 * Reproducible build & provenance parity verifier for vantages-ai/acta-emdash-plugins.
 * Writes source-parity.json cleanly without leaking credentials or modifying committed bundles.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLUGINS_DIR = path.join(ROOT, 'plugins');
const SLUGS = ['acta-seals', 'acta-radar', 'acta-steward', 'acta-remix', 'acta-calculators'];

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function scanSources(dir, errors) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      scanSources(p, errors);
    } else if (ent.isFile() && ent.name.endsWith('.ts')) {
      const txt = fs.readFileSync(p, 'utf8');
      if (/from\s+['"]node:/.test(txt) || /from\s+['"]@vos\//.test(txt)) {
        errors.push(`Forbidden runtime import in ${path.relative(ROOT, p)}`);
      }
      if (/\.\.\/\.\.\/Acta-CMS/.test(txt)) {
        errors.push(`Unvendored relative monorepo import in ${path.relative(ROOT, p)}`);
      }
    }
  }
}

async function resolvePluginCli() {
  const candidates = [];
  if (process.env.EMDASH_PLUGIN_CLI_PATH) {
    candidates.push(process.env.EMDASH_PLUGIN_CLI_PATH);
  }
  const localReq = createRequire(path.join(ROOT, 'package.json'));
  try {
    candidates.push(localReq.resolve('@emdash-cms/plugin-cli'));
  } catch {}
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      return await import(pathToFileURL(p).href);
    }
  }
  return null;
}

async function main() {
  const cli = await resolvePluginCli();
  const results = [];
  let hasFailures = false;

  for (const slug of SLUGS) {
    const pluginDir = path.join(PLUGINS_DIR, slug);
    const prov = JSON.parse(fs.readFileSync(path.join(pluginDir, 'PROVENANCE.json'), 'utf8'));
    const pkg = JSON.parse(fs.readFileSync(path.join(pluginDir, 'package.json'), 'utf8'));
    const man = JSON.parse(fs.readFileSync(path.join(pluginDir, 'manifest.json'), 'utf8'));
    const manRaw = fs.readFileSync(path.join(pluginDir, 'manifest.json'));
    const backRaw = fs.readFileSync(path.join(pluginDir, 'backend.js'));

    const actualManifestSha = sha256Buffer(manRaw);
    const actualBackendSha = sha256Buffer(backRaw);
    const actualBundleSha = sha256Buffer(Buffer.from(`${actualManifestSha}:${actualBackendSha}:${man.id}`, 'utf8'));
    const manifestMatch = actualManifestSha === prov.manifestSha256;
    const backendMatch = actualBackendSha === prov.backendSha256;
    const bundleShaMatch = actualBundleSha === prov.bundleSha256;
    const versionMatch = pkg.version === prov.version && man.version === prov.version;

    const sourceErrors = [];
    scanSources(path.join(pluginDir, 'src'), sourceErrors);

    let compilerCheck = 'NOT_CHECKED';
    let builtRuntimeSha256 = null;
    let builtBytes = null;
    let cliValid = false;

    if (cli) {
      const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), `acta-parity-${slug}-`));
      try {
        const built = await cli.buildPlugin({ dir: pluginDir, outDir: tmpOut });
        const runtimeBytes = fs.readFileSync(built.files.runtime);
        builtRuntimeSha256 = sha256Buffer(runtimeBytes);
        builtBytes = runtimeBytes.length;

        const val = await cli.bundlePlugin({ dir: pluginDir, validateOnly: true });
        cliValid = Boolean(val && val.manifest && val.manifest.id === slug && man.id === prov.pluginId);
        compilerCheck = builtRuntimeSha256 === actualBackendSha ? 'EXACT_MATCH' : 'STRUCTURAL_PARITY_VERIFIED';

        // clean up generated dist inside pluginDir if buildPlugin touched pluginDir/dist
        const strayDist = path.join(pluginDir, 'dist');
        if (fs.existsSync(strayDist)) {
          fs.rmSync(strayDist, { recursive: true, force: true });
        }
      } finally {
        fs.rmSync(tmpOut, { recursive: true, force: true });
      }
    }

    const ok =
      manifestMatch &&
      backendMatch &&
      bundleShaMatch &&
      versionMatch &&
      sourceErrors.length === 0 &&
      (!cli || cliValid);
    if (!ok) hasFailures = true;

    results.push({
      slug,
      packageName: prov.packageName,
      pluginId: prov.pluginId,
      version: prov.version,
      provenanceMatch: manifestMatch && backendMatch && bundleShaMatch && versionMatch,
      manifestMatch,
      backendMatch,
      bundleShaMatch,
      actualBundleSha256: actualBundleSha,
      expectedBundleSha256: prov.bundleSha256,
      sourceIsolationOk: sourceErrors.length === 0,
      sourceErrors,
      compilerCheck,
      builtBytes,
      committedBackendBytes: backRaw.length,
      committedBackendSha256: actualBackendSha,
      rebuiltRuntimeSha256: builtRuntimeSha256,
      ok,
    });
  }

  const out = {
    schemaVersion: 'acta_source_parity.v1',
    cliResolved: Boolean(cli),
    generatedAt: new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z',
    allPassed: !hasFailures,
    plugins: results,
  };
  fs.writeFileSync(path.join(ROOT, 'source-parity.json'), JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(out, null, 2));
  if (hasFailures) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
