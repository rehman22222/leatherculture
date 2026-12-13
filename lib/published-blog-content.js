'use strict';

const crypto = require('crypto');
const path = require('path');
const overrides = require('../content/static-blog-overrides');
const baselines = require('../content/blog-cms-override-baselines');
const corrections = require('../content/blog-neutral-corrections');
const staleClaims = {
  'where-to-buy-original-leather-pakistan': ["LeatherCulture's current jackets are listed at Rs 15,000", 'LeatherCulture sells jackets; check the shop for current prices'],
  'leather-jacket-gift-for-him-pakistan': ['Each design in our current collection is listed at Rs 15,000, with free delivery;', "Check each design's current price and delivery terms before ordering;"]
};

function applyReviewedCorrection(post, original, replacement) {
  const count = value => post.body.split(value).length - 1;
  const originals = count(original), replacements = count(replacement);
  const embedded = replacement.includes(original) ? 1 : 0;
  if (replacements === 1 && originals === embedded) return;
  if (originals === 1 && replacements === 0) { post.body = post.body.replace(original, replacement); return; }
  throw new Error(`Review changed CMS wording for ${post.slug}: ${original.slice(0, 80)}`);
}

function fingerprint(post) {
  if (!post) return null;
  const keys = ['slug', 'status', 'title', 'metaTitle', 'metaDescription', 'excerpt', 'body', 'dateModified', 'sources'];
  const fields = Object.fromEntries(keys.map(key => [key, post[key] ?? null]));
  return crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

function correctArticle(post) {
  if (post.slug === 'real-leather-vs-faux-leather') {
    const descriptions = {
      excerpt: ['Plenty of jackets in the market are sold as genuine leather when they are coated fabric. You can tell in about a minute.', 'Leather and synthetic jackets can look similar. Check the written material information; appearance alone cannot confirm composition.'],
      metaDescription: ['How to tell genuine leather from faux leather in a minute: grain, feel, cut edges and smell. An honest guide from LeatherCulture Pakistan.', 'Compare leather and synthetic jackets, understand the limits of visual checks, and ask sellers for written material information.']
    };
    for (const [field, [original, replacement]] of Object.entries(descriptions)) {
      if (post[field] === original) post[field] = replacement;
    }
  }
  if (staleClaims[post.slug]) applyReviewedCorrection(post, ...staleClaims[post.slug]);
  for (const pair of corrections[post.slug] || []) applyReviewedCorrection(post, ...pair);
  if (post.slug === 'leather-jacket-shalwar-kameez-pakistan') {
    post.body = post.body
      .replace('/blog/how-to-identify-original-leather-pakistan', '/blog/real-leather-vs-faux-leather')
      .replace('/blog/buy-leather-jacket-online-pakistan', '/blog/original-leather-online-pakistan-checklist');
    const anchor = 'Brown and cream are the least risky pairing';
    const linked = '<a href="/shop/the-heritage">The Heritage brown collared jacket</a> offers a brown option; the <a href="/shop/the-nomad">olive stand-collar Nomad</a> offers an earthy alternative. For black, compare the <a href="/shop/the-blade">hooded Blade</a> and <a href="/shop/the-rune">asymmetric Rune</a>, keeping their different necklines in mind. Brown and cream are the least risky pairing';
    applyReviewedCorrection(post, anchor, linked);
  }
  return post;
}

function resolvePublishedArticles(posts, onlySlug = null) {
  if (!Array.isArray(posts) || !Array.isArray(overrides)) throw new Error('Invalid blog records');
  const published = posts.filter(post => post.status === 'published' && (!onlySlug || post.slug === onlySlug)).map(post => ({ ...post }));
  for (const slug of overrides) {
    if (onlySlug && slug !== onlySlug) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !Object.hasOwn(baselines, slug)) throw new Error(`Invalid blog baseline: ${slug}`);
    const article = require(path.join(__dirname, '..', 'content', slug));
    if (article.slug !== slug || article.status !== 'published' || !article.title || !article.body) throw new Error(`Invalid local blog override: ${slug}`);
    const local = correctArticle({ ...article });
    const existing = published.findIndex(post => post.slug === slug);
    const incoming = fingerprint(existing < 0 ? null : published[existing]);
    // The public API may already contain the exact corrected override. Accepting it
    // makes the resolver idempotent, but any other CMS change still fails closed.
    if (incoming !== baselines[slug] && incoming !== fingerprint(local)) throw new Error(`CMS article ${slug} changed: reconcile the local override and baseline before publishing`);
    if (existing < 0) published.unshift(local); else published.splice(existing, 1, local);
  }
  for (const post of published) {
    correctArticle(post);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || !post.title || !post.body) throw new Error(`Invalid blog article: ${post.slug}`);
  }
  return published;
}

function resolvePublishedArticle(posts, slug) {
  return resolvePublishedArticles(posts, slug).find(post => post.slug === slug) || null;
}

module.exports = { applyReviewedCorrection, fingerprint, resolvePublishedArticles, resolvePublishedArticle };
