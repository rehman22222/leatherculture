'use strict';
const { validateBackendOrigin } = require('./staging-vercel-config');
function loadStagingBuildConfig(env = process.env) {
  const site = validateBackendOrigin(env.STAGING_SITE_ORIGIN);
  const api = validateBackendOrigin(env.STAGING_BACKEND_ORIGIN);
  const user = String(env.STAGING_ACCESS_USER || '');
  const password = String(env.STAGING_ACCESS_PASSWORD || '');
  if (site === api) throw new Error('Staging frontend and backend require separate origins.');
  if (!/^[a-zA-Z0-9._-]{3,64}$/.test(user) || password.length < 24 || password.includes(':')) throw new Error('Staging build access credentials are required.');
  if (!env.LC_BUILD_ROOT || !require('node:path').isAbsolute(env.LC_BUILD_ROOT)) throw new Error('Staging requires an isolated absolute LC_BUILD_ROOT.');
  return { site, api, authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` };
}
module.exports = { loadStagingBuildConfig };
