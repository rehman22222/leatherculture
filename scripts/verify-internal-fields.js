"use strict";
// Regression guard: internal-only product/checkout fields must never appear in
// any public surface — generated HTML, embedded JSON, structured data, or the
// public catalogue payloads. Admin surfaces keep every field.
const fs = require("fs");
const path = require("path");
const {
  INTERNAL_PRODUCT_FIELDS,
  INTERNAL_CHECKOUT_FIELDS,
  publicProduct,
  publicCheckout,
  STOREFRONT_OMITTED_BLOG_FIELDS,
  storefrontBlogPost,
  storefrontBlogPosts,
  publicSettingsPayload
} = require("../lib/public-product-fields");

const DIST = path.join(__dirname, "..", "dist");
const ALL = [...INTERNAL_PRODUCT_FIELDS, ...INTERNAL_CHECKOUT_FIELDS];
let failures = 0;
const fail = message => { failures++; console.error("FAIL " + message); };
const pass = message => console.log("PASS " + message);

// 1. Unit level: the sanitisers actually drop the fields and keep the rest.
{
  const product = { slug: "x", name: "N", price: "Rs 1", description: "d", variants: [{ id: "v" }] };
  const dirty = { ...product };
  for (const field of INTERNAL_PRODUCT_FIELDS) dirty[field] = "INTERNAL";
  const clean = publicProduct(dirty);
  for (const field of INTERNAL_PRODUCT_FIELDS) {
    if (field in clean) fail(`publicProduct kept internal field ${field}`);
  }
  for (const key of Object.keys(product)) {
    if (!(key in clean)) fail(`publicProduct dropped public field ${key}`);
  }
  const checkout = publicCheckout({ currency: "Rs", shippingFee: 250, notifyEmail: "ops@example.com" });
  if ("notifyEmail" in checkout) fail("publicCheckout kept notifyEmail");
  if (checkout.currency !== "Rs" || checkout.shippingFee !== 250) fail("publicCheckout dropped public checkout fields");
  const settings = publicSettingsPayload({ products: [dirty], checkout: { notifyEmail: "ops@example.com", currency: "Rs" } });
  if (JSON.stringify(settings).includes("INTERNAL")) fail("publicSettingsPayload leaked an internal product field");
  if (JSON.stringify(settings).includes("ops@example.com")) fail("publicSettingsPayload leaked notifyEmail");
  if (!failures) pass("sanitisers drop internal fields and keep public ones");
}

// 2. Built output: no internal field name may appear anywhere under dist/.
if (!fs.existsSync(DIST)) {
  console.error("FAIL dist/ not found - run `npm run build` first");
  process.exit(1);
}
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});
// The admin bundle is staff tooling and legitimately names the field it renders;
// the data behind it still requires an authenticated request. Everything a
// shopper can reach is scanned.
const isAdminAsset = file => /(^|[\\/])admin[\\/]/.test(path.relative(DIST, file));
const textFiles = walk(DIST).filter(file => /\.(html|json|js|txt|xml)$/i.test(file) && !isAdminAsset(file));
const hits = [];
for (const file of textFiles) {
  const body = fs.readFileSync(file, "utf8");
  for (const field of ALL) if (body.includes(field)) hits.push(`${path.relative(DIST, file)} -> ${field}`);
}
if (hits.length) hits.forEach(hit => fail(`internal field in built output: ${hit}`));
else pass(`no internal field in ${textFiles.length} shopper-reachable built files`);

// 3. Product pages: lc-product-data must parse and must be clean.
let pageFailures = 0;
const before = failures;
const productPages = textFiles.filter(file => /dist[\\/]+shop[\\/]+[^\\/]+[\\/]+index\.html$/.test(file));
if (!productPages.length) fail("no product pages found under dist/shop/");
for (const file of productPages) {
  const body = fs.readFileSync(file, "utf8");
  const match = body.match(/<script id="lc-product-data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) { fail(`${path.relative(DIST, file)} has no lc-product-data`); continue; }
  let data;
  try { data = JSON.parse(match[1].replace(/\\u003c/g, "<")); }
  catch (error) { fail(`${path.relative(DIST, file)} lc-product-data is not valid JSON: ${error.message}`); continue; }
  for (const field of INTERNAL_PRODUCT_FIELDS) if (data.product && field in data.product) fail(`${path.relative(DIST, file)} product.${field} exposed`);
  for (const field of INTERNAL_CHECKOUT_FIELDS) if (data.checkout && field in data.checkout) fail(`${path.relative(DIST, file)} checkout.${field} exposed`);
  // Public information the storefront still needs.
  if (!data.product || !data.product.slug) fail(`${path.relative(DIST, file)} lost product.slug`);
  if (!data.product || !Array.isArray(data.product.variants) || !data.product.variants.length) fail(`${path.relative(DIST, file)} lost product.variants`);
  if (!data.product.price) fail(`${path.relative(DIST, file)} lost product.price`);
}
if (!pageFailures) pass(`${productPages.length} product pages expose no internal fields and keep public data`);

pageFailures = failures - before;

// 4. The admin bundle must still be able to show internal notes.
const adminScript = fs.readFileSync(path.join(__dirname, "..", "admin", "script.js"), "utf8");
if (!adminScript.includes("launchNotes")) fail("admin lost its launchNotes rendering");
else pass("admin retains internal-notes rendering");
if (/confirmed by store owner/i.test(adminScript)) fail("admin bundle has baked-in product notes rather than fetching them");
else pass("admin bundle carries no baked-in internal note text");

// 5. The public API boundaries must stay wired to the sanitisers. These paths
// need MongoDB to execute, so guard them at the source instead.
const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const boundaries = [
  [/\/api\/storefront\/products[\s\S]{0,260}?publicProduct\)/, "/api/storefront/products sanitises each record"],
  [/const result = publicSettingsPayload\(clarifyPublicStoreClaims\(settings\)\);/, "/api/storefront/settings sanitises the public payload"],
  [/renderProductPage\(publicProduct\(publicRecord\(product\)\)/, "server-rendered product page sanitises the product"]
];
for (const [pattern, description] of boundaries) {
  if (pattern.test(server)) pass(description);
  else fail(`public boundary no longer sanitised: ${description}`);
}
// The admin branch must still return the unmodified settings.
if (/if \(isAdmin\(req\)\) return writeJson\(res, 200, settings\);/.test(server)) pass("admin still receives unmodified settings");
else fail("admin no longer receives unmodified settings");

const renderer = fs.readFileSync(path.join(__dirname, "..", "lib", "product-renderer.js"), "utf8");
if (/lc-product-data[\s\S]{0,160}?publicProduct\(product\)/.test(renderer)) pass("lc-product-data sanitises the product");
else fail("lc-product-data no longer sanitises the product");

// 6. The public settings response must carry blog metadata without the article bodies.
// These are not secrets — /api/storefront/blogs and every article page still publish them —
// but they are 460 KB of a 553 KB payload that no storefront surface reads from settings.
const blogBefore = failures;
const sampleArticle = { slug: "a-guide", status: "published", title: "A guide", metaTitle: "A guide | Brand",
  metaDescription: "desc", excerpt: "short", keywords: "k", canonicalPath: "/blog/a-guide",
  coverImage: "/x.webp", coverAlt: "alt", body: "<p>long article</p>", sources: [{ url: "https://example.test" }] };
const trimmed = storefrontBlogPost(sampleArticle);
for (const field of STOREFRONT_OMITTED_BLOG_FIELDS) {
  if (trimmed[field] === undefined) pass(`storefrontBlogPost drops ${field}`);
  else fail(`storefrontBlogPost kept ${field}`);
}
for (const field of ["slug", "status", "title", "metaTitle", "metaDescription", "excerpt", "keywords", "canonicalPath", "coverImage", "coverAlt"]) {
  if (trimmed[field] === sampleArticle[field]) pass(`storefrontBlogPost keeps ${field}`);
  else fail(`storefrontBlogPost lost the storefront field ${field}`);
}
if (sampleArticle.body && sampleArticle.sources) pass("storefrontBlogPost does not mutate its input");
else fail("storefrontBlogPost mutated its input");
if (storefrontBlogPosts([sampleArticle]).every(post => post.body === undefined)) pass("storefrontBlogPosts maps the whole list");
else fail("storefrontBlogPosts left a body in the list");
if (publicSettingsPayload({ blogPosts: [sampleArticle] }).blogPosts[0].body === undefined) pass("publicSettingsPayload trims blogPosts");
else fail("publicSettingsPayload left a blog body in place");
if (/result\.blogPosts\.push\(storefrontBlogPost\(post\)\)/.test(server)) pass("/api/storefront/settings trims each article");
else fail("/api/storefront/settings no longer trims the articles");
const buildStorefront = fs.readFileSync(path.join(__dirname, "build-storefront.js"), "utf8");
if (/blogPosts: storefrontBlogPosts\(/.test(buildStorefront)) pass("lc-build-settings snapshot trims blogPosts through the shared rule");
else fail("lc-build-settings snapshot no longer uses the shared blog rule");
// /api/storefront/blogs must keep serving full articles: the static build depends on it.
if (/storefront\/blogs[\s\S]{0,200}?resolvePublishedArticles\(/.test(server)) pass("/api/storefront/blogs still serves full articles");
else fail("/api/storefront/blogs no longer serves full articles");
// The baked-in snapshot in the built pages must not carry article bodies either.
let snapshotChecked = 0;
for (const file of textFiles.filter(name => /index\.html$/.test(name))) {
  const html = fs.readFileSync(file, "utf8");
  const match = html.match(/<script[^>]+id="lc-build-settings"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) continue;
  snapshotChecked += 1;
  let snapshot;
  try { snapshot = JSON.parse(match[1]); } catch (error) { fail(`lc-build-settings is not valid JSON in ${path.relative(DIST, file)}`); continue; }
  const carried = (snapshot.blogPosts || []).filter(post => post.body !== undefined || post.sources !== undefined);
  if (carried.length) fail(`${path.relative(DIST, file)} embeds ${carried.length} blog article bodies`);
}
if (snapshotChecked && failures === blogBefore) pass(`${snapshotChecked} embedded lc-build-settings snapshots carry blog metadata only`);
else if (!snapshotChecked) fail("no lc-build-settings snapshot found to check");

console.log(failures ? `\n${failures} failure(s)` : "\nverify-internal-fields: PASS");
process.exit(failures ? 1 : 0);
