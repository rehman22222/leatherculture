'use strict';
const assert = require('node:assert/strict');
process.env.LC_ENV = 'staging';
process.env.STAGING_MAIL_SECRET = 'fixture-mail-secret-123456789012';
process.env.SMTP_HOST = 'production-smtp.example.com';
process.env.SMTP_USER = 'production@example.com';
process.env.SMTP_PASS = 'fixture-only';
const nodemailer = require('nodemailer');
const createTransport = nodemailer.createTransport;
let networkTransportCreated = false;
nodemailer.createTransport = options => {
  if (!options.streamTransport) networkTransportCreated = true;
  return createTransport(options);
};
const { createMailer } = require('../lib/mailer');
const config = { findOne: async () => ({ host: 'smtp.example.com', user: 'real@example.com', pass: 'secret', fromEmail: 'real@example.com', enabled: true }) };
const outbox = { insertOne: async () => {}, findOneAndUpdate: async () => null, updateOne: async () => {} };
const mail = createMailer({ collection: { config, outbox }, getSettings: async () => ({ checkout: { currency: 'Rs' }, brand: {}, footer: {} }), siteUrl: () => 'https://stage.example.invalid' });
(async () => {
  await assert.rejects(mail.sendTest('customer@example.com'), /example\.invalid/);
  await assert.rejects(mail.queue({ template: 'order_confirmation', to: 'customer@example.com' }), /example\.invalid/);
  await assert.rejects(mail.queue({ template: 'order_confirmation', to: 'test@example.invalid', cc: 'customer@example.com' }), /example\.invalid/);
  await mail.sendTest('customer@example.invalid');
  assert.equal(networkTransportCreated, false, 'staging must never create an SMTP network transport');
  mail.stop();
  console.log('PASS: staging test mail is captured in memory; real recipients and SMTP transports rejected.');
})().catch(error => { console.error(error); process.exitCode = 1; });
