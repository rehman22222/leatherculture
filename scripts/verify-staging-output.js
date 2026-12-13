'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { markStagingNoindex } = require('../lib/staging-output');
(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lc-staging-html-'));
  await fs.mkdir(path.join(root, 'nested'));
  await fs.writeFile(path.join(root, 'index.html'), '<html><head><title>Fixture</title></head><body>Test</body></html>');
  await fs.writeFile(path.join(root, 'nested', 'index.html'), '<html><head><link rel="canonical" href="https://www.leatherculture.shop/nested"><meta name="robots" content="index,follow"></head></html>');
  await markStagingNoindex(root, 'https://preview.example.invalid');
  for (const file of ['index.html', 'nested/index.html']) assert.match(await fs.readFile(path.join(root, file), 'utf8'), /name="robots" content="noindex,nofollow,noarchive"/);
  await fs.writeFile(path.join(root, 'broken.html'), '<p>no head</p>');
  assert.match(await fs.readFile(path.join(root, 'nested', 'index.html'), 'utf8'), /href="https:\/\/preview\.example\.invalid\/nested"/);
  await assert.rejects(markStagingNoindex(root, 'https://preview.example.invalid'), /no head/);
  console.log('PASS: staging HTML gets noindex metadata and malformed HTML fails closed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
