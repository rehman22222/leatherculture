'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { assertDeploymentSafety } = require('../lib/deployment-guard');

for (const env of [{}, { LC_ENV: 'development' }, { LC_ENV: 'production', VERCEL_ENV: 'production' }]) {
  assert.doesNotThrow(() => assertDeploymentSafety(env));
}
for (const env of [
  { VERCEL_ENV: 'preview' },
  { VERCEL_ENV: 'preview', LC_ENV: 'production' },
  { LC_ENV: 'staging' },
  { LC_ENV: 'unknown' },
  { VERCEL_ENV: 'production', LC_ENV: 'development' }
]) assert.throws(() => assertDeploymentSafety(env));

const stagingBackend = {
  LC_ENV: 'staging', STAGING_SITE_ORIGIN: 'https://preview.example.invalid',
  STAGING_MONGODB_URI: 'mongodb+srv://lc_stage_fixture:fixture-secret@stage-db.example.invalid/',
  STAGING_MONGODB_DB_NAME: 'lc_staging_fixture', STAGING_ACCESS_USER: 'stage-reviewer',
  STAGING_ACCESS_PASSWORD: 'fixture-access-password-123456789', STAGING_ADMIN_PASSWORD: 'fixture-admin-password-1234567890',
  STAGING_MAIL_SECRET: 'fixture-mail-secret-123456789012', STAGING_ACCOUNT_SECRET: 'fixture-account-secret-123456789'
};
assert.doesNotThrow(() => assertDeploymentSafety(stagingBackend, 'backend'));
assert.throws(() => assertDeploymentSafety({ ...stagingBackend, STAGING_SITE_ORIGIN: 'https://www.leatherculture.shop' }, 'backend'));
assert.throws(() => assertDeploymentSafety({ ...stagingBackend, STAGING_MONGODB_DB_NAME: 'Leater-store' }, 'backend'));
assert.throws(() => assertDeploymentSafety({ ...stagingBackend, LC_ENV: 'Staging' }, 'backend'));
assert.throws(() => assertDeploymentSafety({ ...stagingBackend, VERCEL_ENV: 'production' }, 'backend'));
assert.throws(() => assertDeploymentSafety(stagingBackend, 'build'));

for (const entry of ['scripts/build-homepage.js', 'scripts/build-blog.js', 'scripts/build-staging.js', 'server.js']) {
  const child = spawnSync(process.execPath, [entry], {
    cwd: require('node:path').resolve(__dirname, '..'),
    env: { ...process.env, VERCEL_ENV: 'preview', LC_ENV: 'production' },
    encoding: 'utf8', timeout: 10000
  });
  assert.notEqual(child.status, 0, `${entry} accepted a preview environment`);
  assert.match(child.stderr, /Staging is disabled/, `${entry} did not fail with the isolation error`);
}
console.log('PASS: production/development guard checks and fail-closed preview entry points.');
