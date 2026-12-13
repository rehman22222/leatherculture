'use strict';
// Targeted offline test only: the real deployment guard runs, while an offline
// Mongo driver prevents any database connection in this process.
const assert = require('node:assert/strict');
const http = require('node:http');
const Module = require('node:module');
Object.assign(process.env, {
  LC_ENV: 'staging', VERCEL: '1', NODE_ENV: 'test',
  STAGING_SITE_ORIGIN: 'https://preview.example.invalid',
  STAGING_MONGODB_URI: 'mongodb+srv://lc_stage_fixture:fixture-secret@stage-db.example.invalid/',
  STAGING_MONGODB_DB_NAME: 'lc_staging_fixture',
  STAGING_ACCESS_USER: 'stage-reviewer',
  STAGING_ACCESS_PASSWORD: 'fixture-access-password-123456789',
  STAGING_ADMIN_PASSWORD: 'fixture-admin-password-1234567890',
  STAGING_MAIL_SECRET: 'fixture-mail-secret-123456789012',
  STAGING_ACCOUNT_SECRET: 'fixture-account-secret-123456789'
});
delete process.env.MONGODB_URI;
const original = Module._load;
Module._load = function(request, parent, ...rest) {
  if (request === 'mongodb') return { MongoClient: class { async connect() { throw new Error('offline test: database intentionally unavailable'); } } };
  return original.call(this, request, parent, ...rest);
};
const handler = require('../server');
Module._load = original;
const server = http.createServer(handler);
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let response = await fetch(`${base}/health`);
  assert.equal(response.status, 401);
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  response = await fetch(`${base}/health`, { headers: { authorization: 'Basic ' + Buffer.from(`${process.env.STAGING_ACCESS_USER}:${process.env.STAGING_ACCESS_PASSWORD}`).toString('base64'), origin: 'https://www.leatherculture.shop' } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.notEqual(response.headers.get('access-control-allow-origin'), 'https://www.leatherculture.shop');
  assert.equal((await response.json()).environment, 'staging');
  console.log('PASS: offline staging HTTP requires access credentials, rejects production CORS and returns noindex/no-store.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
