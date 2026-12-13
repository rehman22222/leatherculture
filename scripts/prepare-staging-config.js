'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createStagingVercelConfig } = require('../lib/staging-vercel-config');

try {
  const output = process.argv[2];
  if (!output || process.argv.length !== 3 || !path.isAbsolute(output)) throw new Error('Usage: node scripts/prepare-staging-config.js <absolute-output-path>');
  const production = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const config = createStagingVercelConfig(production, process.env.STAGING_BACKEND_ORIGIN);
  fs.writeFileSync(output, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Prepared review-only staging Vercel configuration. Staging builds remain blocked; do not deploy.');
} catch (error) {
  console.error(`Staging configuration rejected: ${error.message}`);
  process.exitCode = 1;
}
