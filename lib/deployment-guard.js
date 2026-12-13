'use strict';

// The backend has its own access challenge and staging-specific database policy.
// Frontend preview builds stay blocked until platform protection is verified.
function assertDeploymentSafety(env = process.env, role = 'build') {
  const rawMode = String(env.LC_ENV || '');
  const mode = rawMode.trim().toLowerCase();
  const vercel = String(env.VERCEL_ENV || '').trim().toLowerCase();
  if (mode && !['development', 'staging', 'production'].includes(mode)) {
    throw new Error('Invalid LC_ENV: expected development, staging or production.');
  }
  if (rawMode && rawMode !== mode) throw new Error('LC_ENV must use the exact lowercase environment name.');
  if (vercel === 'production' && mode === 'staging') throw new Error('Staging cannot run in a Vercel production deployment.');
  if (mode === 'staging' && role === 'backend') {
    require('./staging-backend-safety').loadStagingBackendConfig(env);
    return;
  }
  if (vercel === 'preview' || mode === 'staging') {
    throw new Error('Staging is disabled: production API rewrites and client URLs are not yet isolated. Do not deploy this configuration.');
  }
  if (vercel === 'production' && mode === 'development') {
    throw new Error('Production deployment cannot use LC_ENV=development.');
  }
}

module.exports = { assertDeploymentSafety };
