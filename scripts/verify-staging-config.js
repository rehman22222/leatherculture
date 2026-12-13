'use strict';
const assert = require('node:assert/strict');
const production = require('../vercel.json');
const { validateBackendOrigin, createStagingVercelConfig } = require('../lib/staging-vercel-config');
const before = JSON.stringify(production);
for (const invalid of [undefined, '', 'https://leatherculture-backend.onrender.com', 'https://www.leatherculture.shop.', 'https://test.leatherculture.shop', 'https://127.0.0.1', 'https://localhost', 'http://stage.example.invalid', 'https://user:secret@stage.example.invalid', 'https://stage.example.invalid/api', 'https://stage.example.invalid/?x=1']) {
  assert.throws(() => validateBackendOrigin(invalid));
}
const api = 'https://backend.stage.example.invalid';
const stage = createStagingVercelConfig(production, api);
assert.equal(stage.buildCommand, 'node scripts/build-staging.js');
assert.equal(stage.outputDirectory, '.lc-staging-output/storefront/dist');
assert.equal(JSON.stringify(production), before, 'production config was mutated');
assert.deepEqual(stage.rewrites, [{ source: '/api/:path*', destination: `${api}/api/:path*` }]);
assert(!JSON.stringify(stage.rewrites).includes('leatherculture-backend.onrender.com'));
assert(!stage.redirects.some(x => (x.has || []).some(y => y.type === 'host')));
const headers = stage.headers.find(x => x.source === '/(.*)').headers;
assert(headers.some(x => x.key === 'X-Robots-Tag' && x.value.includes('noindex')));
const csp = headers.find(x => x.key === 'Content-Security-Policy').value;
assert(csp.includes(api));
assert(!csp.includes('leatherculture-backend.onrender.com'));
assert(production.rewrites.some(x => x.destination.includes('leatherculture-backend.onrender.com')));
console.log('PASS: review-only staging rewrite, noindex header, CSP and unsafe-origin rejection; production config unchanged.');
