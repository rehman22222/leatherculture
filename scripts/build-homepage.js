'use strict';
require('../lib/deployment-guard').assertDeploymentSafety();
const path = require('path');
const { spawnSync } = require('child_process');
const staging = process.env.LC_ENV === 'staging' ? require('../lib/staging-build-config').loadStagingBuildConfig() : null;
const project = process.env.LC_HOMEPAGE_SOURCE ? path.resolve(process.env.LC_HOMEPAGE_SOURCE) : path.join(__dirname, '..', 'homepage-src');
let next;
try { next = require.resolve('next/dist/bin/next', { paths: [project] }); }
catch { throw new Error('Install the project dependencies before building the homepage.'); }
async function main() {
  const api = staging ? staging.api : (process.env.BLOG_API_BASE || 'https://leatherculture-backend.onrender.com');
  const response = await fetch(`${api.replace(/\/$/, '')}/api/storefront/settings`, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60000),
    ...(staging ? { headers: { authorization: staging.authorization } } : {})
  });
  if (!response.ok) throw new Error(`Homepage catalogue request failed: ${response.status}`);
  const settings = await response.json();
  if (!Array.isArray(settings.products)) throw new Error('Homepage catalogue products are unavailable');
  // Only public fields required for pricing are passed to the static renderer.
  // Fetch outside Next's persistent build cache, so every build sees fresh data.
  const products = settings.products.map(({ slug, price, enabled, variants }) => ({
    slug, price, enabled, variants: (Array.isArray(variants) ? variants : []).map(({ id, name, size, enabled, stock }) => ({ id, name, size, enabled, stock }))
  }));
  const result = spawnSync(process.execPath, [next, 'build'], { cwd: project, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', LC_HOMEPAGE_CATALOGUE_JSON: JSON.stringify({ products }), ...(staging ? { NEXT_PUBLIC_LC_ENV: 'staging', NEXT_PUBLIC_LC_SITE_ORIGIN: staging.site } : { NEXT_PUBLIC_LC_ENV: 'production' }) } });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
main().catch(error => { console.error('Homepage build failed:', error.message); process.exitCode = 1; });
