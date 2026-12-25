'use strict';

// Fields that exist only for internal operations and must never reach a public
// surface: the public catalogue API, server-rendered product HTML, the embedded
// lc-product-data / lc-build-settings JSON, or structured data.
//
// launchNotes carries owner-confirmation notes and internal editorial
// instructions, including a price figure that differs from the published price.
// Admin requests keep every field: sanitising happens at the public boundary
// only, never inside readSettings()/publicRecord(), which the admin also uses.
const INTERNAL_PRODUCT_FIELDS = ['launchNotes'];

// notifyEmail routes order notifications server-side and no client code reads
// it. Everything else in `checkout` drives visible copy or structured data.
const INTERNAL_CHECKOUT_FIELDS = ['notifyEmail'];

// Article bodies and their source lists are the heaviest thing the settings endpoint carries:
// 460 KB of a 529 KB payload across 34 articles. No storefront surface reads them from
// /api/storefront/settings. store-override.js only uses slug, status, title, excerpt, metaTitle,
// metaDescription, keywords, canonicalPath, coverImage and coverAlt; cart and checkout never look
// at blogPosts; the build takes full articles from /api/storefront/blogs; and the backend's own
// /blog/:slug renderer reads the database directly. scripts/build-storefront.js already drops the
// same two fields from the embedded lc-build-settings snapshot, so this keeps the HTTP response
// and the baked-in snapshot on one rule. These are not secrets: /api/storefront/blogs and every
// article page still publish them.
const STOREFRONT_OMITTED_BLOG_FIELDS = ['body', 'sources'];

const omit = (source, keys) => {
  if (!source || typeof source !== 'object') return source;
  const result = {};
  for (const key of Object.keys(source)) if (!keys.includes(key)) result[key] = source[key];
  return result;
};

const publicProduct = product => omit(product, INTERNAL_PRODUCT_FIELDS);
const publicCheckout = checkout => omit(checkout, INTERNAL_CHECKOUT_FIELDS);

const publicProducts = products => (Array.isArray(products) ? products.map(publicProduct) : products);

const storefrontBlogPost = post => omit(post, STOREFRONT_OMITTED_BLOG_FIELDS);
const storefrontBlogPosts = posts => (Array.isArray(posts) ? posts.map(storefrontBlogPost) : posts);

// Whole-settings sanitiser for public callers.
function publicSettingsPayload(settings) {
  if (!settings || typeof settings !== 'object') return settings;
  const result = { ...settings };
  if (Array.isArray(result.products)) result.products = publicProducts(result.products);
  if (result.checkout) result.checkout = publicCheckout(result.checkout);
  if (Array.isArray(result.blogPosts)) result.blogPosts = storefrontBlogPosts(result.blogPosts);
  return result;
}

module.exports = {
  INTERNAL_PRODUCT_FIELDS,
  INTERNAL_CHECKOUT_FIELDS,
  STOREFRONT_OMITTED_BLOG_FIELDS,
  publicProduct,
  publicProducts,
  publicCheckout,
  storefrontBlogPost,
  storefrontBlogPosts,
  publicSettingsPayload
};
