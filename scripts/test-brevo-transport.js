'use strict';
// Render's free tier blocks outbound SMTP, so account mail goes over Brevo's HTTPS API.
// These checks run offline against a stubbed fetch: no key, no network, no mail.
const assert = require('assert');
const { brevoTransport } = require('../lib/mailer');

const KEY = 'xkeysib-TEST-ONLY-NOT-A-REAL-KEY';
let seen = null;
const stub = (status, body) => async (url, opt) => {
  seen = { url, opt };
  return { ok: status < 300, status, text: async () => body };
};

(async () => {
  const real = global.fetch;
  try {
    // 1. A normal send builds the payload Brevo documents.
    global.fetch = stub(201, JSON.stringify({ messageId: '<brevo-1@smtp>' }));
    const t = brevoTransport(KEY);
    const info = await t.sendMail({
      from: '"LeatherCulture" <noreply@leatherculture.shop>',
      to: 'buyer@example.com',
      cc: 'a@example.com, b@example.com',
      replyTo: 'contact@leatherculture.shop',
      subject: 'Your code',
      html: '<p>123456</p>',
      text: '123456',
      headers: { 'X-Entity-Ref-ID': 'job-1' }
    });
    const body = JSON.parse(seen.opt.body);
    assert.strictEqual(seen.url, 'https://api.brevo.com/v3/smtp/email', 'posts to the HTTPS API');
    assert.strictEqual(seen.opt.method, 'POST');
    assert.strictEqual(seen.opt.headers['api-key'], KEY, 'authenticates with the api-key header');
    assert.deepStrictEqual(body.sender, { name: 'LeatherCulture', email: 'noreply@leatherculture.shop' }, 'splits a "Name <addr>" from');
    assert.deepStrictEqual(body.to, [{ email: 'buyer@example.com' }]);
    assert.deepStrictEqual(body.cc, [{ email: 'a@example.com' }, { email: 'b@example.com' }], 'splits a comma list');
    assert.deepStrictEqual(body.replyTo, { email: 'contact@leatherculture.shop' });
    assert.strictEqual(body.subject, 'Your code');
    assert.strictEqual(body.htmlContent, '<p>123456</p>');
    assert.strictEqual(body.textContent, '123456');
    assert.deepStrictEqual(body.headers, { 'X-Entity-Ref-ID': 'job-1' }, 'keeps the dedupe header');
    assert.strictEqual(info.messageId, '<brevo-1@smtp>');
    assert.deepStrictEqual(info.accepted, ['buyer@example.com']);

    // 2. The key must never travel inside the message itself.
    assert.ok(!seen.opt.body.includes('xkeysib'), 'the api key stays in the header, never in the body');

    // 3. A bare address needs no display name.
    global.fetch = stub(201, '{}');
    await brevoTransport(KEY).sendMail({ from: 'noreply@leatherculture.shop', to: 'x@example.com', subject: 's', text: 't' });
    assert.deepStrictEqual(JSON.parse(seen.opt.body).sender, { email: 'noreply@leatherculture.shop' });

    // 4. A rejection must throw, so the outbox retries instead of marking the job sent.
    global.fetch = stub(401, '{"message":"Key not found"}');
    await assert.rejects(
      () => brevoTransport(KEY).sendMail({ from: 'a@b.c', to: 'x@example.com', subject: 's', text: 't' }),
      /Brevo 401/,
      'a failed send throws rather than reporting success'
    );

    // 5. No recipient is a programming error, not a silent no-op.
    await assert.rejects(() => brevoTransport(KEY).sendMail({ from: 'a@b.c', to: '', subject: 's' }), /no recipient/);

    console.log('Brevo transport tests passed: endpoint, auth header, sender parsing, recipient lists, headers, no key in body, failures throw.');
  } finally {
    global.fetch = real;
  }
})().catch(e => { console.error(e.message); process.exit(1); });
