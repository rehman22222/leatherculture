'use strict';
// Exercise the actual backend request handler with an in-memory MongoDB fixture.
// This never connects to or writes a real database and never places an order.
const http = require('http');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert/strict');
const cheerio = require('cheerio');
const dist = require('../lib/development-output').storefrontOutput();

async function main() {
  const api = 'https://leatherculture-backend.onrender.com/api/storefront';
  const [settings, posts] = await Promise.all(['/settings', '/blogs'].map(p => fetch(api + p).then(r => { if (!r.ok) throw Error(`Fixture HTTP ${r.status}`); return r.json(); })));
  const tables = { settings: [{ ...settings, _id: 'storefront-settings', revision: 1 }], products: settings.products || [], categories: settings.categories || [], banners: settings.banners || [], pages: settings.pages || [], blogs: posts, orders: [], mail: [], mailConfig: [], reviews: [], customers: [], customerSessions: [], customerRateLimits: [] };
  for (const key of Object.keys(tables)) process.env[`MONGODB_${key.replace(/[A-Z]/g, m => '_' + m).toUpperCase()}_COLLECTION`] = key;
  process.env.MONGODB_URI = 'mongodb://fixture-only'; process.env.MONGODB_DB_NAME = 'fixture-only'; process.env.NODE_ENV = 'test'; process.env.VERCEL = '1';
  const collection = name => ({
    find(filter = {}) { let data = tables[name] || []; if (filter.status) data = data.filter(x => x.status === filter.status); return { sort() { return this; }, async toArray() { return structuredClone(data); } }; },
    async findOne() { return name === 'settings' ? structuredClone(tables.settings[0]) : null; },
    async estimatedDocumentCount() { return 1; }, async createIndex() {}, async updateOne() {}, async bulkWrite() {}, async deleteMany() {}
  });
  class FakeMongo { async connect() {} db() { return { collection }; } }
  const load = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'mongodb') return { MongoClient: FakeMongo };
    if (request === './lib/mailer') return { createMailer: () => ({ start() {} }) };
    if (request === './lib/customers') return { createCustomerAccounts: () => ({ async initialize() {} }) };
    return load.call(this, request, parent, isMain);
  };
  const handler = require('../server');
  Module._load = load;
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname).filter(p => p.startsWith('/blog/'));
    assert.equal(paths.length, 34);
    const apiResponse = await fetch(base + '/api/storefront/blogs');
    assert.equal(apiResponse.status, 200, 'published blog API');
    const apiPosts = await apiResponse.json();
    assert.equal(apiPosts.length, 34, 'API must expose the same published articles');
    const publicSettingsResponse = await fetch(base + '/api/storefront/settings');
    assert.equal(publicSettingsResponse.status, 200, 'public settings API');
    const publicSettings = await publicSettingsResponse.json();
    assert.equal(publicSettings.blogPosts.length, 34, 'settings must use corrected public articles');
    assert(!JSON.stringify(publicSettings).includes('Everything we make is genuine leather, cut and finished by hand'), 'old body claim must not appear in public settings');
    // The settings endpoint carries article metadata only: bodies and sources are 460 KB of a
    // 553 KB payload and no storefront surface reads them from here. /api/storefront/blogs, which
    // the static build uses, still serves the full corrected articles.
    for (const post of publicSettings.blogPosts) {
      assert.equal(post.body, undefined, `settings must not carry the body of ${post.slug}`);
      assert.equal(post.sources, undefined, `settings must not carry the sources of ${post.slug}`);
    }
    for (const field of ['slug', 'status', 'title', 'metaTitle', 'metaDescription', 'excerpt', 'keywords', 'canonicalPath', 'coverImage', 'coverAlt']) {
      const carried = publicSettings.blogPosts.filter(post => post[field] !== undefined).length;
      assert(carried > 0, `settings must keep the storefront field ${field}`);
    }
    for (const post of apiPosts) {
      const listed = publicSettings.blogPosts.find(item => item.slug === post.slug);
      assert(listed, `settings must list ${post.slug}`);
      assert.equal(listed.title, post.title, `API title ${post.slug}`);
      assert.equal(listed.metaDescription, post.metaDescription, `API metaDescription ${post.slug}`);
      assert(typeof post.body === 'string' && post.body.length > 0, `blogs API must still serve the body of ${post.slug}`);
    }
    assert(Buffer.byteLength(JSON.stringify(publicSettings)) < 200000, 'public settings payload must stay small');
    const { resolvePublishedArticles } = require('../lib/published-blog-content');
    assert.deepEqual(resolvePublishedArticles(apiPosts).map(p => [p.slug, p.body]), apiPosts.map(p => [p.slug, p.body]), 'corrected API records must be idempotent for the static build');
    for (const url of paths) {
      const response = await fetch(base + url); assert.equal(response.status, 200, url);
      const backend = cheerio.load(await response.text());
      const staticPage = cheerio.load(fs.readFileSync(path.join(dist, url, 'index.html'), 'utf8'));
      assert.equal(backend('link[rel=canonical]').attr('href'), staticPage('link[rel=canonical]').attr('href'), `canonical ${url}`);
      assert.equal(backend('title').text(), staticPage('title').text(), `title ${url}`);
      assert.equal(backend('article').text().replace(/\s+/g, ' ').trim(), staticPage('article').text().replace(/\s+/g, ' ').trim(), `content ${url}`);
      if (['/blog/leather-jacket-size-guide', '/blog/leather-jacket-shalwar-kameez-pakistan'].includes(url)) {
        assert.equal(backend('article a[href="/blog/womens-jackets-pakistan"]').length, 1, `contextual women's guide link ${url}`);
      }
      if (url === '/blog/leather-jacket-care-pakistan') {
        const article = backend('article').text();
        assert(article.includes('suede, coated leather and synthetic finishes may need different handling'), 'material-specific dust advice');
        assert(!article.includes('Regular dry cleaners often use chemicals that strip the finish'), 'avoid unsupported cleaning claim');
      }
    }
    const { applyPriorityBlogContent } = require('../lib/priority-content-seo');
    const source = { slug: 'leather-jacket-size-guide', body: '<h2>Just ask us</h2>' };
    assert.equal(applyPriorityBlogContent(source, { blogPosts: [] }).body, source.body, 'do not link an unavailable guide');
    const linked = applyPriorityBlogContent(source, { blogPosts: [{ slug: 'womens-jackets-pakistan', status: 'published' }] });
    assert.equal(applyPriorityBlogContent(linked, { blogPosts: [{ slug: 'womens-jackets-pakistan', status: 'published' }] }).body, linked.body, 'contextual guide link must be idempotent');
    const record = tables.blogs.find(p => p.slug === 'pure-leather-types-pakistan');
    const before = record.body; record.body += ' Fixture conflict';
    assert.equal((await fetch(base + '/blog/pure-leather-types-pakistan')).status, 500, 'changed override must fail closed');
    assert.equal((await fetch(base + '/blog/leather-jacket-care-pakistan')).status, 200, 'unrelated article must stay available');
    const conflictedSettings = await fetch(base + '/api/storefront/settings');
    assert.equal(conflictedSettings.status, 200, 'article conflict must not break checkout settings');
    assert(conflictedSettings.headers.get('x-lc-blog-conflicts')?.includes('pure-leather-types-pakistan'), 'settings must identify the excluded conflict');
    assert.equal((await fetch(base + '/api/storefront/blogs')).status, 500, 'article API and build must fail closed on conflict');
    record.body = before;
    assert.equal((await fetch(base + '/blog/pure-leather-types-pakistan')).status, 200, 'article must recover after conflict is resolved');
    assert.equal((await fetch(base + '/api/storefront/blogs')).status, 200, 'API must recover after conflict is resolved');
    console.log('PASS: 34 backend HTTP articles and public API bodies match static content; conflict is visible, isolated from settings and recovers in an in-memory database.');
  } finally { server.close(); }
}
main().catch(error => { console.error('Blog HTTP verification failed:', error.message); process.exitCode = 1; });
