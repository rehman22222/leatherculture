'use strict';
require('../lib/deployment-guard').assertDeploymentSafety();
const path = require('path');
const { spawnSync } = require('child_process');
const staging = process.env.LC_ENV === 'staging' ? require('../lib/staging-build-config').loadStagingBuildConfig() : null;
const project = process.env.LC_HOMEPAGE_SOURCE ? path.resolve(process.env.LC_HOMEPAGE_SOURCE) : path.join(__dirname, '..', 'homepage-src');
let next;
try { next = require.resolve('next/dist/bin/next', { paths: [project] }); }
catch { throw new Error('Install the project dependencies before building the homepage.'); }
const result = spawnSync(process.execPath, [next, 'build'], { cwd: project, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ...(staging ? { NEXT_PUBLIC_LC_ENV: 'staging', NEXT_PUBLIC_LC_SITE_ORIGIN: staging.site } : { NEXT_PUBLIC_LC_ENV: 'production' }) } });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
