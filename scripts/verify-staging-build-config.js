'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStagingBuildConfig } = require('../lib/staging-build-config');
const env = {
  STAGING_SITE_ORIGIN: 'https://preview.example.invalid',
  STAGING_BACKEND_ORIGIN: 'https://backend.example.invalid',
  STAGING_ACCESS_USER: 'stage-reviewer',
  STAGING_ACCESS_PASSWORD: 'fixture-access-password-123456789',
  LC_BUILD_ROOT: path.resolve('isolated-build-fixture')
};
const config = loadStagingBuildConfig(env);
assert.equal(config.site, env.STAGING_SITE_ORIGIN);
assert.equal(config.api, env.STAGING_BACKEND_ORIGIN);
assert(config.authorization.startsWith('Basic '));
for (const override of [
  { STAGING_SITE_ORIGIN: '' }, { STAGING_BACKEND_ORIGIN: '' },
  { STAGING_BACKEND_ORIGIN: 'https://leatherculture-backend.onrender.com' },
  { STAGING_SITE_ORIGIN: 'https://www.leatherculture.shop' },
  { STAGING_BACKEND_ORIGIN: env.STAGING_SITE_ORIGIN },
  { STAGING_ACCESS_PASSWORD: '' }, { LC_BUILD_ROOT: '' }
]) assert.throws(() => loadStagingBuildConfig({ ...env, ...override }));
console.log('PASS: staging build requires isolated origins, authentication and separate build output.');
