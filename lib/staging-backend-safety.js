'use strict';
const crypto = require('node:crypto');
const { validateBackendOrigin } = require('./staging-vercel-config');

function loadStagingBackendConfig(env = process.env) {
  const origin = validateBackendOrigin(env.STAGING_SITE_ORIGIN);
  let mongo;
  try { mongo = new URL(env.STAGING_MONGODB_URI); } catch { throw new Error('A separate STAGING_MONGODB_URI is required.'); }
  const db = String(env.STAGING_MONGODB_DB_NAME || '');
  if (mongo.protocol !== 'mongodb+srv:' || !mongo.hostname || !decodeURIComponent(mongo.username).startsWith('lc_stage_') || !mongo.password || !/^lc_staging_[a-z0-9_]+$/.test(db)) throw new Error('Use a staging-only MongoDB SRV user and lc_staging_ database.');
  if (env.MONGODB_URI) {
    let productionMongo;
    try { productionMongo = new URL(env.MONGODB_URI); } catch { throw new Error('Cannot verify production MongoDB host.'); }
    if (productionMongo.hostname.toLowerCase() === mongo.hostname.toLowerCase()) throw new Error('Staging and production MongoDB hosts must differ.');
  }
  const user = String(env.STAGING_ACCESS_USER || '');
  const password = String(env.STAGING_ACCESS_PASSWORD || '');
  const adminPassword = String(env.STAGING_ADMIN_PASSWORD || '');
  const mailSecret = String(env.STAGING_MAIL_SECRET || '');
  const accountSecret = String(env.STAGING_ACCOUNT_SECRET || '');
  if (!/^[a-zA-Z0-9._-]{3,64}$/.test(user) || password.length < 24 || password.includes(':') || adminPassword.length < 24 || mailSecret.length < 24 || accountSecret.length < 24 || new Set([password, adminPassword, mailSecret, accountSecret]).size !== 4 || (env.ADMIN_PASSWORD && adminPassword === env.ADMIN_PASSWORD) || (env.MAIL_SECRET && mailSecret === env.MAIL_SECRET) || (env.ACCOUNTS_OTP_SECRET && accountSecret === env.ACCOUNTS_OTP_SECRET)) throw new Error('Separate strong staging access, admin, mail and account secrets are required.');
  return { siteOrigin: origin, mongoUri: env.STAGING_MONGODB_URI, mongoDbName: db, accessUser: user, accessPassword: password, adminPassword };
}

function authorizedStagingRequest(header, config) {
  if (!/^Basic [A-Za-z0-9+/]+={0,2}$/.test(String(header || ''))) return false;
  let provided;
  try { provided = Buffer.from(header.slice(6), 'base64').toString('utf8'); } catch { return false; }
  const expected = `${config.accessUser}:${config.accessPassword}`;
  return crypto.timingSafeEqual(crypto.createHash('sha256').update(provided).digest(), crypto.createHash('sha256').update(expected).digest());
}
module.exports = { loadStagingBackendConfig, authorizedStagingRequest };
