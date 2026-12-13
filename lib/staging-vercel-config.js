'use strict';

// Produces a reviewable configuration only. The build guard must remain in
// place until the client and backend are independently isolated and tested.
const { URL } = require('node:url');
const { isIP } = require('node:net');
const BLOCKED = new Set(['leatherculture.shop', 'www.leatherculture.shop', 'leatherculture.vercel.app', 'leatherculture-backend.onrender.com']);

function validateBackendOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('STAGING_BACKEND_ORIGIN must be an HTTPS origin.'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash || url.port || isIP(host.replace(/^\[|\]$/g, '')) || host === 'localhost' || BLOCKED.has(host) || host.endsWith('.leatherculture.shop')) {
    throw new Error('STAGING_BACKEND_ORIGIN must be an isolated HTTPS origin, not a production host, URL path or credential.');
  }
  return url.origin;
}

function createStagingVercelConfig(production, backend) {
  const api = validateBackendOrigin(backend);
  const config = JSON.parse(JSON.stringify(production));
  if (!Array.isArray(config.headers) || !Array.isArray(config.redirects) || !Array.isArray(config.rewrites)) throw new Error('Unsupported production Vercel configuration.');
  // Vercel accepts an output directory relative to the project root. The
  // staging wrapper writes exactly here and still invokes the safety guard.
  config.buildCommand = 'node scripts/build-staging.js';
  config.outputDirectory = '.lc-staging-output/storefront/dist';
  config.headers = config.headers.map(group => ({ ...group, headers: group.headers.filter(header => !['cache-control', 'content-security-policy', 'x-robots-tag'].includes(header.key.toLowerCase())) })).filter(group => group.source === '/(.*)' || group.headers.length);
  const global = config.headers.find(group => group.source === '/(.*)');
  if (!global) throw new Error('Missing global Vercel headers.');
  global.headers.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' });
  global.headers.push({ key: 'Cache-Control', value: 'no-store' });
  global.headers.push({ key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' ${api}; frame-ancestors 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests` });
  config.redirects = config.redirects.filter(redirect => !(redirect.has || []).some(condition => condition.type === 'host'));
  config.rewrites = [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  return config;
}

module.exports = { validateBackendOrigin, createStagingVercelConfig };
