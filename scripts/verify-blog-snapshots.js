'use strict';
// Offline guard against stale committed blog snapshots.
//
// blog/<slug>/index.html files are build artefacts: `npm run build` regenerates them from
// content/<slug>.js (static overrides) and from the CMS plus content/blog-neutral-corrections.js.
// Vercel rebuilds them on every deployment, so a stale snapshot never reaches production, but it
// does make every build report 34 modified files and hides real review diffs. These assertions
// catch both ways a snapshot can go stale, without a network call or a build.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const overrides = require('../content/static-blog-overrides');
const corrections = require('../content/blog-neutral-corrections');

const root = path.resolve(__dirname, '..');
const blogDir = path.join(root, 'blog');
const norm = value => String(value || '').replace(/\s+/g, ' ').trim();
const text = html => norm(cheerio.load(html)('article').first().text());
const plain = value => norm(String(value).replace(/<[^>]+>/g, ''));
const sentences = value => String(value).split(/(?<=[.!?])\s+/).map(norm).filter(sentence => sentence.length > 40);

function snapshot(slug) {
  const file = path.join(blogDir, slug, 'index.html');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

let checks = 0;
const failures = [];
const fail = (slug, message) => failures.push(`${slug}: ${message}`);

// 1. Every static override must have a snapshot whose body matches the reviewed repository copy.
for (const slug of overrides) {
  const html = snapshot(slug);
  checks += 1;
  if (!html) { fail(slug, 'static override has no committed snapshot'); continue; }
  const article = require(path.join(root, 'content', slug));
  const body = text(`<article>${article.body}</article>`);
  const rendered = text(html);
  // The snapshot wraps the body with the title, cover caption and related-post block, and
  // correctArticle()/applyPriorityBlogContent() splice contextual links into it, so compare
  // sentence by sentence rather than demanding an exact match. A correct snapshot loses at most
  // one sentence to a mid-sentence anchor splice; a stale one loses the whole replaced passage.
  const expected = sentences(body);
  const missing = expected.filter(sentence => !rendered.includes(sentence));
  if (missing.length > 1) {
    fail(slug, `snapshot is stale: ${missing.length}/${expected.length} reviewed sentences absent — run \`npm run build\` and commit blog/. First: "${missing[0].slice(0, 80)}"`);
  }
  checks += 1;
  // lib/blog-renderer.js uses `post.metaTitle || `${post.title} - ${brand}``.
  const expectedTitle = norm(article.metaTitle) || norm(article.title);
  const snapshotTitle = norm(cheerio.load(html)('head title').text());
  if (expectedTitle && !snapshotTitle.includes(expectedTitle.slice(0, 40))) {
    fail(slug, `snapshot <title> is stale: "${snapshotTitle.slice(0, 70)}" does not contain "${expectedTitle.slice(0, 40)}"`);
  }
}

// 2. No snapshot may still contain a phrase that blog-neutral-corrections.js replaces.
for (const [slug, pairs] of Object.entries(corrections)) {
  const html = snapshot(slug);
  if (!html) { checks += 1; fail(slug, 'corrected article has no committed snapshot'); continue; }
  const rendered = text(html);
  for (const [original, replacement] of pairs) {
    checks += 1;
    const from = plain(original), to = plain(replacement);
    // A replacement may deliberately embed the original sentence; that is not staleness.
    if (to.includes(from)) continue;
    if (rendered.includes(from) && !rendered.includes(to)) {
      fail(slug, `snapshot still carries the replaced wording: "${from.slice(0, 70)}"`);
    }
  }
}

// 3. No snapshot may present Rs 15,000 as a LeatherCulture price, or link to a redirecting
// collection. Dated third-party market research that cites Rs 15,000 as an OLX asking price is
// legitimate and must survive: only the brand's own retired price claim is rejected.
const ownPriceClaim = [
  /LeatherCulture[^.]{0,80}(?:listed|priced|sells?|sold)[^.]{0,80}Rs\.?\s?15,000/i,
  /(?:our|current)\s+(?:collection|jackets?|designs?)[^.]{0,80}Rs\.?\s?15,000/i,
  /Rs\.?\s?15,000[^.]{0,60}(?:with free delivery|our price|each design)/i
];
for (const entry of fs.readdirSync(blogDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const html = snapshot(entry.name);
  if (!html) continue;
  const body = text(html);
  checks += ownPriceClaim.length + 1;
  for (const pattern of ownPriceClaim) {
    if (pattern.test(body)) fail(entry.name, `snapshot presents Rs 15,000 as a LeatherCulture price: ${body.match(pattern)[0].slice(0, 90)}`);
  }
  if (html.includes('href="/collections/leather-shoes"')) fail(entry.name, 'snapshot links to /collections/leather-shoes, which only redirects');
}

console.log(`verify-blog-snapshots: ${checks} assertions across ${overrides.length} overrides and ${Object.keys(corrections).length} corrected articles`);
if (failures.length) {
  for (const failure of failures) console.error('  FAIL ' + failure);
  assert.fail(`${failures.length} stale blog snapshot assertion(s)`);
}
console.log('verify-blog-snapshots: PASS');
