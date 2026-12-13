'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(require('node:path').join(__dirname, '..', 'site-config.js'), 'utf8');
for (const host of ['preview.example.invalid', 'localhost', 'www.leatherculture.shop.attacker.invalid']) {
  const window = { location: { hostname: host }, LEATHERCULTURE_API_BASE: 'https://leatherculture-backend.onrender.com' };
  vm.runInNewContext(code, { window });
  assert.equal(window.LEATHERCULTURE_API_BASE, '', `${host} must use the same origin`);
}
for (const host of ['www.leatherculture.shop', 'leatherculture.shop', 'leatherculture-backend.onrender.com']) {
  const window = { location: { hostname: host } };
  vm.runInNewContext(code, { window });
  assert.equal(window.LEATHERCULTURE_API_BASE, 'https://leatherculture-backend.onrender.com');
}
console.log('PASS: preview uses same-origin APIs; production hosts retain the existing backend.');
