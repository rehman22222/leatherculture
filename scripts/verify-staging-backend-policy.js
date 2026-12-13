'use strict';
const assert = require('node:assert/strict');
const { loadStagingBackendConfig, authorizedStagingRequest } = require('../lib/staging-backend-safety');
const env = {
  STAGING_SITE_ORIGIN: 'https://preview.example.invalid',
  STAGING_MONGODB_URI: 'mongodb+srv://lc_stage_fixture:fixture-secret@stage-db.example.invalid/',
  STAGING_MONGODB_DB_NAME: 'lc_staging_fixture',
  STAGING_ACCESS_USER: 'stage-reviewer',
  STAGING_ACCESS_PASSWORD: 'fixture-access-password-123456789',
  STAGING_ADMIN_PASSWORD: 'fixture-admin-password-1234567890',
  STAGING_MAIL_SECRET: 'fixture-mail-secret-123456789012',
  STAGING_ACCOUNT_SECRET: 'fixture-account-secret-123456789'
};
const config = loadStagingBackendConfig(env);
const basic = value => `Basic ${Buffer.from(value).toString('base64')}`;
assert(authorizedStagingRequest(basic(`${env.STAGING_ACCESS_USER}:${env.STAGING_ACCESS_PASSWORD}`), config));
for (const value of ['', 'Bearer token', basic('stage-reviewer:incorrect-password'), basic(`other:${env.STAGING_ACCESS_PASSWORD}`)]) assert.equal(authorizedStagingRequest(value, config), false);
for (const override of [
  { STAGING_SITE_ORIGIN: 'https://www.leatherculture.shop' },
  { STAGING_MONGODB_URI: '' },
  { STAGING_MONGODB_URI: 'mongodb+srv://production:secret@db.example.invalid/' },
  { STAGING_MONGODB_DB_NAME: 'Leater-store' },
  { MONGODB_URI: 'mongodb+srv://prod:secret@stage-db.example.invalid/' },
  { STAGING_ACCESS_PASSWORD: '' },
  { STAGING_ADMIN_PASSWORD: env.STAGING_ACCESS_PASSWORD },
  { STAGING_ACCOUNT_SECRET: env.STAGING_MAIL_SECRET }
]) assert.throws(() => loadStagingBackendConfig({ ...env, ...override }));
console.log('PASS: staging backend policy rejects missing or shared configuration and requires access credentials.');
