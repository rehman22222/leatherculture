'use strict';
// Render's free tier blocks outbound SMTP, so mail goes over a provider's HTTPS API instead.
// These checks run offline against a stubbed fetch: no key, no network, no mail.
const assert = require('assert');
const { brevoTransport, senderNetTransport } = require('../lib/mailer');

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

    // ---- Sender.net ----
    const calls = [];
    const senderStub = (status, body) => async (url, opt) => { calls.push({ url, opt }); return { ok: status < 300, status, text: async () => body }; };

    // 6. One recipient: the documented request shape.
    global.fetch = senderStub(200, JSON.stringify({ success: true, message: 'Email sent', emailId: 'ep2W4y-1' }));
    const info2 = await senderNetTransport('tok').sendMail({
      from: '"LeatherCulture" <noreply@leatherculture.shop>',
      to: 'buyer@example.com',
      replyTo: 'contact@leatherculture.shop',
      subject: 'Your code', html: '<p>123456</p>', text: '123456',
      headers: { 'X-Entity-Ref-ID': 'job-2' }
    });
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].url, 'https://api.sender.net/v2/message/send');
    assert.strictEqual(calls[0].opt.headers.authorization, 'Bearer tok', 'Bearer token, exactly as documented');
    const b2 = JSON.parse(calls[0].opt.body);
    assert.deepStrictEqual(b2.from, { name: 'LeatherCulture', email: 'noreply@leatherculture.shop' }, 'from is an object with name and email');
    assert.deepStrictEqual(b2.to, { email: 'buyer@example.com' }, 'to is a single object, not a list');
    assert.strictEqual(b2.subject, 'Your code');
    assert.strictEqual(b2.html, '<p>123456</p>');
    assert.strictEqual(b2.text, '123456');
    assert.strictEqual(b2.headers['X-Entity-Ref-ID'], 'job-2');
    assert.strictEqual(b2.headers['Reply-To'], 'contact@leatherculture.shop', 'the API has no replyTo field, so it rides as a header');
    assert.strictEqual(info2.messageId, 'ep2W4y-1');
    assert.ok(!calls[0].opt.body.includes('tok"'), 'the token stays in the header');

    // 7. The API takes one recipient, so several become several requests and none is dropped.
    calls.length = 0;
    global.fetch = senderStub(200, JSON.stringify({ success: true, emailId: 'id' }));
    const info3 = await senderNetTransport('tok').sendMail({ from: 'a@b.c', to: 'one@example.com, two@example.com', cc: 'shop@example.com', subject: 's', text: 't' });
    assert.strictEqual(calls.length, 3, 'two recipients plus one cc become three sends');
    assert.deepStrictEqual(calls.map(c => JSON.parse(c.opt.body).to.email), ['one@example.com', 'two@example.com', 'shop@example.com']);
    assert.deepStrictEqual(info3.accepted, ['one@example.com', 'two@example.com', 'shop@example.com']);

    // 8. A refusal must throw even when the status is 200, so the outbox retries.
    global.fetch = senderStub(200, JSON.stringify({ success: false, message: 'From email must be verified' }));
    await assert.rejects(() => senderNetTransport('tok').sendMail({ from: 'a@b.c', to: 'x@example.com', subject: 's', text: 't' }), /must be verified/);

    // 9. And an HTTP failure throws too.
    global.fetch = senderStub(401, '{"message":"Unauthenticated"}');
    await assert.rejects(() => senderNetTransport('tok').sendMail({ from: 'a@b.c', to: 'x@example.com', subject: 's', text: 't' }), /Sender.net 401/);

    console.log('Transport tests passed: Brevo and Sender.net endpoints, auth headers, address shapes, per-recipient sends, no token in body, failures throw.');
  } finally {
    global.fetch = real;
  }
})().catch(e => { console.error(e.message); process.exit(1); });
