'use strict';
// A packaging entry point, not a way around the deployment guard.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('../lib/deployment-guard').assertDeploymentSafety();
if (process.env.LC_ENV !== 'staging' || process.env.VERCEL_ENV !== 'preview') throw new Error('A staging preview environment is required.');
const root = path.resolve(__dirname, '..');
process.env.LC_BUILD_ROOT = path.join(root, '.lc-staging-output');
require('../lib/staging-build-config').loadStagingBuildConfig();
const child = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-homepage.js')], { cwd: root, stdio: 'inherit', env: process.env });
if (child.error) throw child.error;
if (child.status !== 0) process.exit(child.status || 1);
const blog = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-blog.js')], { cwd: root, stdio: 'inherit', env: process.env });
if (blog.error) throw blog.error;
if (blog.status !== 0) process.exit(blog.status || 1);
