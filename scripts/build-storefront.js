const fs = require("fs/promises");
const fsSync = require("fs");
const path = require("path");
const crypto = require("crypto");
const cheerio = require("cheerio");
const { profileUrl, organization, verificationTags, analyticsTags, displayImage, cardImage, shareImage, legalLinks } = require("../lib/seo");
const { renderPolicyPage, policyPaths, POLICY_UPDATED } = require("../lib/policy-pages");
const { renderProductPage } = require("../lib/product-renderer");
const { renderCategoryPage, categoryDirectory, categoryStyles } = require("../lib/category-renderer");
const { normalizeStoreCategories, categoryIsIndexable } = require("../lib/category-catalog");
const { shippingDetails, returnPolicy } = require("../shop/commerce-schema");
const { sourcesFor } = require("../lib/citations");
const { socialWidget } = require("../lib/social-links");
const { siteFooterParts } = require("../lib/site-footer");
const { prepareStorefrontOutput } = require("../lib/development-output");
const { renderBlogPost } = require("../lib/blog-renderer");

const root = path.resolve(__dirname, "..");
const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const HERO_PHOTO = "g813yVl0fq2gEobS7kOZx537SY";
// On phones up to a 2x screen this size is enough for the hero, and it is about half the bytes. 3x screens and desktops still get the full photo.
const HERO_SIZES = "(max-width: 900px) 540px, max(100vw, 100vh)";
const normalize = value => String(value || "").replace(/\s+/g, " ").trim();
const get = (object, key) => key.split(".").reduce((value, part) => value?.[part], object);
const escape = value => String(value || "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const publicPhone = value => /234\s*567|123456789|3XX|XXXXX/i.test(value || "") ? "" : String(value || "").trim();
const fallbackPolicy = "Contact contact@leatherculture.shop for the current returns and exchange policy before ordering.";

function localizePakistaniPageMetadata(settings) {
  if (!Array.isArray(settings?.pages)) return;
  settings.pages = settings.pages.map(page => page?.path === "/blog" ? {
    ...page,
    metaTitle: "Leather Buying Guides for Pakistan | LeatherCulture Journal",
    metaDescription: "Read practical Pakistan-focused guides on leather jackets, original leather, sizing, prices, care and ordering online from LeatherCulture.",
    keywords: "leather buying guide Pakistan, original leather Pakistan, leather jacket care Pakistan, leather jacket price Pakistan, leather jacket size guide"
  } : page);
}

// Product pages are generated only for enabled products. Old Framer content and older journal
// articles can retain a product URL after an item is retired; send those visitors to the live shop.
function repairRetiredProductLinks($, settings) {
  const activeSlugs = new Set((settings.products || []).filter(product => product.enabled !== false).map(product => product.slug));
  $("a[href]").each((_, element) => {
    const link = $(element);
    const match = /(?:^|\/)shop\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:[/?#]|$)/i.exec(link.attr("href") || "");
    if (match && !activeSlugs.has(match[1])) link.attr("href", "/shop").removeAttr("data-lc-template-slug");
  });
}

const assetId = src => (/\/assets\/cdn\/images\/([A-Za-z0-9]+)-[0-9a-f]{8}\./.exec(src || "") || [])[1] || "";
const priceValue = value => { const match = String(value || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/); return match ? Number(match[0]) : 0; };
// Order, review and password-reset links carry private tokens in the URL, so analytics stays off there.
const privatePage = pathname => /^\/(account|order|review)(\/|$)/.test(pathname);

// Framer renders "fade in on scroll" layers (product and journal cards) at opacity 0 and relies on its
// runtime to reveal them. That runtime is deferred until the visitor interacts (or 15 s on inner
// pages), which left whole sections blank on phones. Those layers are marked here and kept visible;
// they lose the fade, nothing else. Intentionally hidden layers (search bar, menu, arrows) use other
// styles and are untouched.
function revealScrollAnimatedContent($) {
  let marked = 0;
  $("[style]").each((_, element) => {
    const style = String($(element).attr("style")).replace(/\s+/g, "");
    if (/(?:^|;)will-change:transform;/.test(style) && /(?:^|;)opacity:0;/.test(style) && /(?:^|;)transform:translateY\(/.test(style)) {
      $(element).attr("data-lc-reveal", "");
      marked += 1;
    }
  });
  if (marked && !$("style[data-lc-reveal-style]").length) {
    $("head").append("<style data-lc-reveal-style>[data-lc-reveal]{opacity:1!important;transform:none!important}</style>");
  }
}

// The source template has a fixed Men/Women/Children collection component. Replace it at build
// time with the product-led directory, which remains valid as bags, shoes and accessories launch.
function injectCategoryDirectory($, settings, pathname) {
  if (pathname !== "/" && pathname !== "/shop") return;
  if ($(".lc-collection-directory").length) return;
  const directory = categoryDirectory(settings);
  if (!directory) return;
  if (!$("style[data-lc-category-style]").length) $("head").append(categoryStyles());

  const legacyTitle = normalize(settings.sections?.collections?.title || "Modern collections defined by simplicity");
  $("h1,h2,h3,h4,p,span").filter((_, element) => normalize($(element).text()) === legacyTitle).each((_, element) => {
    const section = $(element).closest("section");
    if (section.length) section.attr("data-lc-legacy-collections", "").css("display", "none");
  });

  if (pathname === "/") {
    // Categories belong directly below the in-page lookbook reel, before the next homepage block.
    const video = $("section[data-framer-name='Video']").first();
    if (video.length) {
      video.after(directory);
      return;
    }
  }

  if (pathname === "/shop") {
    // The exported Shop template still has non-functional Men/Women/Children tabs. The product-led
    // collection directory takes their place and links to the real collection URLs.
    $("section[data-framer-name='Shop'] [data-framer-name='Tabs']").attr("data-lc-legacy-category-tabs", "").attr("aria-hidden", "true").css("display", "none");
    const shop = $("section[data-framer-name='Shop']").first();
    if (shop.length) {
      shop.before(directory);
      return;
    }
  }

  const answers = $(".lc-answers .lc-answers-inner").first();
  if (answers.length) {
    answers.append(directory);
    return;
  }
  const main = $("#main").first();
  if (!main.length) return;
  const footer = main.find("footer").last();
  if (footer.length) footer.before(directory);
  else main.append(directory);
}

// Keep the original Framer shop composition (hero, categories and product cards), but
// remove the large decorative community carousel that follows it. With its animation
// runtime deferred it leaves a tall blank band on a direct /shop visit.
function removeEmptyShopSection($, pathname) {
  if (pathname !== "/shop") return;
  $("#main").attr("data-lc-static-shop", "");
  $("section.framer-15nik8h").remove();
}

// The exported Journal template has visual-only demo tabs and placeholder story links.
// Replace that block with the published journal and valid article URLs.

function journalDirectoryStyles() {
  return '<style data-lc-journal-style>' +
    '.lc-journal-directory{max-width:1440px;margin:0 auto;padding:clamp(56px,8vw,112px) clamp(18px,4vw,64px);background:#f8f8f8;color:#0d0d0d}' +
    '.lc-journal-directory *{box-sizing:border-box}.lc-journal-heading{display:flex;align-items:end;justify-content:space-between;gap:24px;margin:0 0 14px}.lc-journal-eyebrow{margin:0 0 8px;color:#735d3e;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.lc-journal-heading h2{margin:0;font-size:clamp(34px,4vw,62px);line-height:.98;letter-spacing:-.055em}.lc-journal-count{margin:0;color:#666;font-size:14px;white-space:nowrap}.lc-journal-intro{max-width:710px;margin:0 0 34px;color:#5a5752;font-size:16px;line-height:1.55}' +
    '.lc-journal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.lc-journal-card{display:flex;min-width:0;overflow:hidden;border:1px solid #e5e2dc;border-radius:18px;background:#fff;box-shadow:0 10px 28px rgba(24,18,12,.05);transition:transform .22s ease,box-shadow .22s ease}.lc-journal-card:hover{transform:translateY(-4px);box-shadow:0 18px 36px rgba(24,18,12,.12)}.lc-journal-card a{display:flex;flex-direction:column;width:100%;color:inherit;text-decoration:none}.lc-journal-card img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;background:#ebe8e1}.lc-journal-card-copy{display:flex;min-height:206px;flex-direction:column;padding:20px}.lc-journal-card-meta{margin:0 0 15px;color:#775e3d;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}.lc-journal-card h3{margin:0 0 12px;font-size:22px;line-height:1.14;letter-spacing:-.035em}.lc-journal-card p{margin:0;color:#5a5752;font-size:14px;line-height:1.55}.lc-journal-read{margin-top:auto;padding-top:18px;color:#111;font-size:13px;font-weight:800}' +
    '@media(max-width:900px){.lc-journal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.lc-journal-directory{padding:54px 18px}.lc-journal-heading{align-items:start;flex-direction:column;gap:8px}.lc-journal-grid{grid-template-columns:1fr;gap:14px}.lc-journal-card{border-radius:14px}.lc-journal-card a{display:grid;grid-template-columns:38% 1fr}.lc-journal-card img{height:100%;min-height:178px;aspect-ratio:auto}.lc-journal-card-copy{min-height:178px;padding:16px}.lc-journal-card h3{font-size:18px}.lc-journal-card p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.lc-journal-read{padding-top:10px}}' +
    '</style>';
}

function journalDirectory(posts) {
  // Cards show the published date, so they sort by it too. A later correction should not move an old guide to the top.
  const sorted = [...posts].sort((a, b) => String(b.date || b.dateModified || "").localeCompare(String(a.date || a.dateModified || "")));
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? new Date(String(value) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
  const cards = sorted.map(post => {
    return '<article class="lc-journal-card" data-lc-journal-card><a href="/blog/' + escape(post.slug) + '"><img src="' + escape(cardImage(post.coverImage)) + '" alt="' + escape(post.coverAlt || post.title) + '" width="800" height="600" loading="lazy" decoding="async"><div class="lc-journal-card-copy"><div class="lc-journal-card-meta"><time datetime="' + escape(post.date || "") + '">' + escape(date(post.date)) + '</time></div><h3>' + escape(post.title) + '</h3><p>' + escape(post.excerpt || "") + '</p><span class="lc-journal-read">Read guide <span aria-hidden="true">&#8594;</span></span></div></a></article>';
  }).join("");
  return '<section class="lc-journal-directory" data-lc-journal-directory aria-labelledby="lc-journal-title"><div class="lc-journal-heading"><div><p class="lc-journal-eyebrow">LeatherCulture journal / Pakistan</p><h2 id="lc-journal-title">Leather buying guides for Pakistan</h2></div><p class="lc-journal-count">' + sorted.length + ' guides</p></div><p class="lc-journal-intro">Practical help with original leather, fit, care, prices in rupees and ordering online in Pakistan.</p><div class="lc-journal-grid">' + cards + '</div></section>';
}

function injectJournalDirectory($, settings, pathname) {
  if (pathname !== "/blog" || $("[data-lc-journal-directory]").length) return;
  const posts = (settings.blogPosts || []).filter(post => post.status === "published" && post.slug);
  if (!posts.length) return;
  if (!$("style[data-lc-journal-style]").length) $("head").append(journalDirectoryStyles());
  const legacy = $("section#animate,section[data-framer-name='Blog']").filter((_, element) => $(element).find("[data-framer-name='Tabs']").length).first();
  if (legacy.length) legacy.replaceWith(journalDirectory(posts));
  else $("#main footer").first().before(journalDirectory(posts));
}

// A short, genuinely useful guide panel gives the key commercial and service pages
// clear paths into the editorial hub. Articles already have related-reading cards,
// so this deliberately excludes article pages to avoid repeating navigation.
function discoveryGuideLinks(settings, pathname) {
  if (pathname === "/blog" || pathname.startsWith("/blog/") || /^\/(?:admin|account|cart|checkout|order|review)(?:\/|$)/.test(pathname)) return [];
  const published = new Set((settings.blogPosts || []).filter(post => post.status === "published").map(post => post.slug));
  const link = (slug, label) => published.has(slug) ? { href: `/blog/${slug}`, label } : null;
  let candidates;
  if (pathname === "/" || pathname === "/shop" || pathname.startsWith("/collections/") || pathname.startsWith("/shop/")) {
    candidates = [
      link("how-to-choose-leather-jacket-pakistan", "How to choose a leather jacket"),
      link("leather-jacket-size-guide", "Leather jacket size guide"),
      link("leather-jacket-care-pakistan", "Leather jacket care in Pakistan")
    ];
  } else if (pathname === "/about" || pathname === "/contact") {
    candidates = [
      link("pure-leather-types-pakistan", "Pure leather types explained"),
      link("real-leather-vs-faux-leather", "Real leather vs faux leather"),
      link("original-leather-bags-pakistan", "How to check original leather bags")
    ];
  } else {
    candidates = [
      link("original-leather-wallets-belts-pakistan", "Original leather wallets and belts"),
      link("minimal-street-style", "Minimal leather jacket style"),
      link("how-to-wear-leather-jacket-men-pakistan", "How to wear a leather jacket")
    ];
  }
  return candidates.filter(Boolean);
}

function injectDiscoveryGuideLinks($, settings, pathname) {
  // The standalone shop has a designed guide section inside its own buying-help panel.
  // Do not add the generic block a second time below it.
  if (pathname === "/shop" && $("[data-lc-shop-page]").length) return;
  if ($("[data-lc-discovery-guides]").length) return;
  const guides = discoveryGuideLinks(settings, pathname);
  if (!guides.length) return;
  if (!$("style[data-lc-discovery-guides]").length) {
    $("head").append('<style data-lc-discovery-guides>.lc-discovery-guides{max-width:1180px;margin:0 auto;padding:0 24px 56px;font:16px/1.55 Inter,Arial,sans-serif;color:#111}.lc-discovery-guides-inner{padding:26px 28px;border:1px solid #dedbd5;border-radius:16px;background:#f3f1ed}.lc-discovery-guides p{margin:0 0 14px;color:#625e57;font-size:13px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.lc-discovery-guides h2{margin:0 0 10px;font-size:clamp(24px,3vw,34px);letter-spacing:-.035em}.lc-discovery-guides-copy{max-width:760px!important;margin:0 0 18px!important;color:#4f4a43!important;font-size:15px!important;font-weight:400!important;letter-spacing:0!important;line-height:1.6;text-transform:none!important}.lc-discovery-guides ul{display:flex;flex-wrap:wrap;gap:10px 22px;margin:0;padding:0;list-style:none}.lc-discovery-guides a{color:#111;font-weight:750;text-underline-offset:3px}@media(max-width:640px){.lc-discovery-guides{padding:0 18px 40px}.lc-discovery-guides-inner{padding:22px}.lc-discovery-guides ul{display:grid;gap:12px}}</style>');
  }
  const links = guides.map(guide => `<li><a href="${escape(guide.href)}">${escape(guide.label)}</a></li>`).join("");
  const block = `<aside class="lc-discovery-guides" data-lc-discovery-guides aria-labelledby="lc-discovery-guides-title"><div class="lc-discovery-guides-inner"><p>LeatherCulture / Pakistan</p><h2 id="lc-discovery-guides-title">Buy leather with confidence in Pakistan</h2><p class="lc-discovery-guides-copy">Compare the live price in Pakistani rupees, check your measurements and material details, then review delivery and return terms before you order online.</p><ul>${links}<li><a href="/terms#returns">Delivery &amp; returns</a></li><li><a href="/blog">Browse all leather guides</a></li></ul></div></aside>`;
  const footer = $("#lc-footer").first();
  if (footer.length) footer.before(block);
  else $("body").append(block);
}

function materialize(html, settings, pathname, bindings, site, imageAlts = {}, assets = null) {
  site = String(site).replace(/\/+$/, "");
  const $ = cheerio.load(html);
  const brandStylesheet = [...(assets?.keys() || [])].find(file => file.startsWith("/assets/css/brand-"));
  if (brandStylesheet && $("style[data-lc-brand]").length) {
    $("style[data-lc-brand]").remove();
    $("head").append(`<link rel="stylesheet" href="${brandStylesheet}" data-lc-brand>`);
  }
  if (!$("link[href*='/account/nav.css']").length) $("head").append('<link rel="stylesheet" href="/account/nav.css?v=2">');
  revealScrollAnimatedContent($);
  injectJournalDirectory($, settings, pathname);
  // Pages from the product renderer already carry these tags.
  if (!$("meta[name='author']").length) $("head").append(`<meta name="author" content="${escape(settings.brand?.name || "LeatherCulture")}">`);
  // Keep public pages eligible for full text and image previews in search and AI answer surfaces.
  // Never override an intentional noindex directive on a private or launch-soon page.
  const robots = $("meta[name='robots']").first();
  if (!privatePage(pathname) && robots.length && !/\bnoindex\b/i.test(robots.attr("content") || "")) {
    robots.attr("content", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");
  }
  if (!$("meta[name='google-site-verification'],meta[name='msvalidate.01']").length) $("head").append(verificationTags(settings));
  if (!privatePage(pathname) && !$("script[src*='googletagmanager.com/gtag/js']").length) $("head").append(analyticsTags(settings));
  const product = settings.products?.find(item => pathname === `/shop/${item.slug}`);
  if (product && $("script[src*='store-override.js']").length) $("head").append('<script src="/shop/commerce-schema.js?v=1"></script>');
  const pageSeo = product || settings.pages?.find(page => page.path === pathname);
  // The journal is the site's main regional knowledge hub. Keep its SERP snippet explicit about
  // Pakistan even if an older CMS page record still has the generic template title.
  const marketPageSeo = pathname === "/" ? {
    ...pageSeo,
    metaTitle: "Leather Jackets in Pakistan | LeatherCulture",
    metaDescription: "Shop LeatherCulture leather jackets online in Pakistan. Compare current prices in Pakistani rupees, available sizes and cash-on-delivery ordering nationwide.",
    keywords: "leather jackets Pakistan, leather jacket price Pakistan, original leather jacket Pakistan, buy leather jacket online Pakistan"
  } : pathname === "/blog" ? {
    ...pageSeo,
    metaTitle: "Leather Buying Guides for Pakistan | LeatherCulture Journal",
    metaDescription: "Read practical Pakistan-focused guides on leather jackets, original leather, sizing, prices, care and ordering online from LeatherCulture.",
    keywords: "leather buying guide Pakistan, original leather Pakistan, leather jacket care Pakistan, leather jacket price Pakistan, leather jacket size guide"
  } : pageSeo;
  if (marketPageSeo?.metaTitle) {
    $("title").text(marketPageSeo.metaTitle);
    $("meta[property='og:title'],meta[name='twitter:title']").attr("content", marketPageSeo.metaTitle);
  }
  if (marketPageSeo?.metaDescription) $("meta[name='description'],meta[property='og:description'],meta[name='twitter:description']").attr("content", marketPageSeo.metaDescription);
  if (marketPageSeo?.keywords) $("meta[name='keywords']").attr("content", marketPageSeo.keywords);
  $("html").attr("lang", "en-PK");
  // The sitemap names the homepage with its trailing slash, so the canonical must match it exactly.
  if (pathname === "/") {
    $("link[rel='canonical']").attr("href", `${site}/`);
    $("meta[property='og:url']").attr("content", `${site}/`);
  }
  // WhatsApp and other link previews do not reliably show WebP, so share the JPEG rendition if there is one.
  $("meta[property='og:image'],meta[name='twitter:image']").each((_, element) => {
    const tag = $(element), current = String(tag.attr("content") || "");
    const local = current.startsWith(site) ? current.slice(site.length) : current;
    const preferred = shareImage(local);
    if (preferred && preferred !== local) tag.attr("content", `${site}${preferred}`);
  });
  const policy = settings.checkout?.returnsPolicy?.trim() || fallbackPolicy;
  const deliveryEstimate = (String(settings.checkout?.codNote || "").match(/\d+\s*[-–]\s*\d+\s*(?:working\s+)?days/i) || [])[0];
  const prices = (settings.products || []).filter(item => item.enabled !== false).map(item => priceValue(item.price)).filter(Boolean);
  const priceText = prices.length ? ` Current collection prices start at Rs ${Math.min(...prices).toLocaleString("en-US")}.` : "";
  const deliveryText = deliveryEstimate ? ` Estimated delivery across Pakistan takes ${escape(deliveryEstimate)}.` : "";
  const leadCopy = {
    "/": `Shop the current <a href="/shop">LeatherCulture leather jacket collection</a> online in Pakistan. Prices are shown in Pakistani rupees (Rs), with cash on delivery nationwide.${escape(priceText)}${deliveryText} For sizing, material or order questions, <a href="/contact">contact our team</a>.`,
    "/shop": `Compare the current LeatherCulture leather jackets for Pakistan by live price in Pakistani rupees (Rs), photos and available size.${escape(priceText)}${deliveryText} Read the <a href="/blog/leather-jacket-price-pakistan">jacket price guide</a> and <a href="/contact">ask our team</a> about measurements or material details before ordering.`,
    "/about": 'LeatherCulture is a Pakistan-focused online leather store, beginning with jackets and expanding to bags, shoes and accessories. Browse the <a href="/shop">current collection</a> in Pakistani rupees (Rs), or <a href="/contact">contact the team</a> for measurements, material details and order support.',
    "/contact": `Contact LeatherCulture at <a href="mailto:${escape(settings.footer?.email || "contact@leatherculture.shop")}">${escape(settings.footer?.email || "contact@leatherculture.shop")}</a> for sizing, product details, Pakistan delivery questions, order updates and returns.${deliveryText} Share the product and your city so the team can help clearly before you order.`,
    "/blog": 'Leather buying, sizing, care and style guides written for shoppers in Pakistan. Compare original and faux leather, learn what to check online, then explore the <a href="/shop">current jacket collection</a>.'
  };
  if (leadCopy[pathname]) $(".lc-answers .lc-lede").first().html(leadCopy[pathname]);
  localizePakistanAnswers($, settings, pathname);
  injectCategoryDirectory($, settings, pathname);
  if (pathname === "/shop") $("#lc-category-directory h2").first().text("Shop leather categories");
  removeEmptyShopSection($, pathname);
  $(".lc-answers p").each((_, element) => {
    const node = $(element);
    if (/Every LeatherCulture jacket is made from genuine leather and finished by hand/i.test(node.text())) node.html('Check the individual product details and <a href="/contact">ask our team to confirm the shell material, lining and construction</a> before ordering.');
  });
  const phone = publicPhone(settings.footer?.phone);
  const redirects = require("../vercel.json").redirects || [];
  const replacements = new Map(bindings.map(([original, key]) => [normalize(original), get(settings, key)]));
  for (const group of settings.content?.groups || []) {
    if (group.match !== "all" && group.match !== pathname && !(group.match === "/shop/*" && product)) continue;
    for (const item of group.items || []) {
      const value = settings.content?.values?.[item.key];
      if (value) replacements.set(normalize(item.original), value);
    }
  }
  if (pathname === "/about") {
    // Replace only the known template-era values; later owner edits remain authoritative.
    const aboutCopy = {
      "553ddfe257": ["We make leather and modern wear that is cut to last, priced fairly and designed for everyday life in Pakistan.", "Explore jacket styles, compare available sizes and contact our team for details before ordering."],
      "c45bc9e4f1": ["Trusted by customers across Pakistan", "Here to help across Pakistan"],
      "5f3940e0d1": ["100%", "Our"],
      "79e77f001d": ["Genuine leather", "Jacket collection"],
      "2f2a93e35c": ["Hand", "Explore"],
      "c2af71c447": ["Cut and finished", "Product details"],
      "fd7f9240e2": ["Easy", "Returns"],
      "ea9889f0eb": ["Returns and exchanges", "Check our policy"],
      "c63bff7931": ["Follow LeatherCulture on social media for new drops, styling ideas and real looks from customers across Pakistan.", "Follow LeatherCulture for new collections and styling ideas in Pakistan."]
    };
    for (const group of settings.content?.groups || []) for (const item of group.items || []) {
      const pair = aboutCopy[item.key];
      if (pair && settings.content?.values?.[item.key] === pair[0]) replacements.set(normalize(item.original), pair[1]);
    }
  }
  replacements.set("+001 234 567 890", phone || "Email our team");
  replacements.set("England, London", settings.footer?.address || "Pakistan");
  replacements.set("London, England", settings.footer?.address || "Pakistan");
  replacements.set("info@leatherculture.shop", settings.footer?.email || "contact@leatherculture.shop");
  replacements.set("test@gmail.com", settings.footer?.email || "contact@leatherculture.shop");
  replacements.set("Change your mind? Return any item easily within thirty days.", policy);
  replacements.set("Easy Returns", "Returns and exchanges");
  replacements.set("4.9/5 rating", "Customer support");
  replacements.set("Best sellers", "Our collection");
  replacements.set("Our best selling leather jackets and wear", "Our leather jackets and wear");
  replacements.set("Trusted Quality", "Quality checked");
  replacements.set("Secure Payments", "Cash on delivery");
  replacements.set("Shop confidently with our secure, encrypted checkout.", settings.checkout?.codNote || "Pay in cash when your order arrives.");
  // Keep the SSR hero copy identical to the settings snapshot that hydrates later.
  // A different build-time title makes the above-the-fold heading re-wrap once Framer
  // takes over, which is a guaranteed mobile layout shift.
  if (pathname === "/") replacements.set("Premium wear for modern living", settings.hero?.title || "Premium Leather Jackets Made in Pakistan");
  $("p,h1,h2,h3,h4,h5,h6,span").each((_, element) => {
    const node = $(element);
    if (node.find("p,h1,h2,h3,h4,h5,h6").length) return;
    // Motion headlines wrap each word in its own span. A saved phrase must never replace one word of a
    // headline: the word "Premium" once became "Premium leather", printing "leather" twice in the H1.
    if (node.is("[data-m='hw']")) return;
    if (normalize(node.text()) === "+001 234 567 890") node.attr("data-lc-phone", "true");
    const value = node.closest('.lc-root').length ? undefined : replacements.get(normalize(node.text()));
    if (typeof value === "string" && value) node.text(value);
    if (deliveryEstimate && !node.children().length && /3[-–]5 working days/i.test(node.text())) node.text(node.text().replace(/3[-–]5 working days/gi, deliveryEstimate));
  });
  $("a[href^='mailto:']").attr("href", `mailto:${settings.footer?.email || "contact@leatherculture.shop"}`);
  $("a[href^='mailto:']").each((_, element) => {
    const node = $(element);
    if (["info@leatherculture.shop", "test@gmail.com"].includes(normalize(node.text()))) node.text(settings.footer?.email || "contact@leatherculture.shop");
  });
  const placeholders = { "test@gmail.com": "you@example.com", "+123 456 789 00": "Enter your phone number", "Nasir": "Your first name", "Nawaz": "Your last name", "Enquiry ....": "What can we help you with?" };
  $("input[placeholder],textarea[placeholder]").each((_, element) => {
    const node = $(element), value = placeholders[node.attr("placeholder")];
    if (value) node.attr("placeholder", value);
  });
  $("a[href^='tel:']").each((_, element) => {
    const node = $(element);
    node.attr("data-lc-phone", "true");
    const label = node.find("p").last();
    (label.length ? label : node).text(phone || "Email our team");
    node.attr("href", phone ? `tel:${phone.replace(/[^+\d]/g, "")}` : `mailto:${settings.footer?.email || "contact@leatherculture.shop"}`);
    if (node.closest("footer").length && !phone) node.parent().attr("data-lc-phone-row", "true").attr("hidden", "");
  });
  $("a[href*='google.com/maps']").attr("href", `https://www.google.com/maps/search/${encodeURIComponent(settings.footer?.address || "Pakistan")}`);
  $("footer a[href^='mailto:'],footer a[href^='tel:'],footer a[href*='google.com/maps']").each((_, element) => {
    const link = $(element);
    if (!link.find("svg").length) return;
    link.addClass("lc-contact-link");
    link.parent().addClass("lc-contact-row").parent().addClass("lc-contact-list");
    link.parent().parent().parent().addClass("lc-contact-column").parent().addClass("lc-contact-columns");
    const icon = link.find("svg").first();
    const kind = link.attr("href").startsWith("mailto:") ? "email" : link.attr("href").startsWith("tel:") ? "phone" : "location";
    const shapes = { email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>', phone: '<path d="M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"/>', location: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>' };
    icon.attr({ class: "lc-contact-icon", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round" }).html(shapes[kind]);
  });
  // Resolve demo catalogue slots before rewriting retired links. Keep one assignment per
  // template slug so desktop/mobile copies show the same live product without hydration.
  const liveProducts = (settings.products || []).filter(item => item.enabled !== false);
  if (pathname === "/about") {
    const imageIds = ["pEBq80I4IeHuPWY6F4zlaCYPo", "gXeXEdJCGwcyaYKiWNSbF2Wf5Yg", "nvGX8w2EmNhLJbIVjLMsGKTV4I", "k4gwIeU3rPPXIyxSMgWszrewfy8", "xjBP37MgaLIT2MdXe0Kl896XmbM", "V6kvRnK4tvwVKtnM3SDW7g4T9I", "8Y1Vd6ysDPyE3ONSfgw125SCPw", "qL5xOqMFC6yF35qSRHaAWJGZQKU", "G8RDO1PQndTWIrwwR6NkSGjho"];
    $("img").each((_, element) => {
      const img = $(element), index = imageIds.indexOf(assetId(img.attr("src"))), item = liveProducts[index % liveProducts.length];
      if (index < 0 || !item?.image) return;
      img.attr("src", cardImage(item.image)).attr("alt", item.alt || item.name).removeAttr("srcset");
    });
  }
  // The motion-template homepage has decorative price tags outside its product-card links.
  // Keep those tags and its short catalogue caption connected to the same live product
  // records as the shop, checkout and Product schema rather than a retired hard-coded price.
  if (pathname === "/") {
    // React displays "Check price" until its live catalogue request succeeds;
    // changing its server-rendered markup here would create a hydration mismatch.
    const values = liveProducts.map(item => priceValue(item.price)).filter(Boolean);
    if (values.length) {
      const low = Math.min(...values).toLocaleString("en-PK");
      const high = Math.max(...values).toLocaleString("en-PK");
      const range = low === high ? `Rs ${low}` : `Rs ${low}–${high}`;
      $(".hero-cap-c div").filter((_, element) => !$(element).closest('.lc-root').length && /jacket/i.test(normalize($(element).text())) && /cash on delivery/i.test(normalize($(element).text()))).text(`${liveProducts.length} jackets · ${range} · Cash on delivery`);
    }
    // The recovered homepage source uses these cards for neutral buying guidance;
    // keep its React-owned markup intact for hydration.
  }
  const catalogSlots = $("a[data-lc-template-slug],a[href*='/shop/']").filter((_, element) => {
    const node = $(element);
    return node.find("img").length && /(?:^|\/)shop(?:\/|$)/.test(node.attr("href") || "");
  });
  const slotSlug = node => node.attr("data-lc-template-slug") || (node.attr("href") || "").split("/").pop();
  const resolveProduct = slug => {
    const destination = redirects.find(r => r.source === `/shop/${slug}`)?.destination;
    return liveProducts.find(item => item.slug === slug || item.id === slug || `/shop/${item.slug}` === destination);
  };
  const groups = new Map();
  catalogSlots.each((_, element) => {
    const node = $(element), slug = slotSlug(node);
    const section = node.closest("section")[0] || $.root()[0];
    if (!groups.has(section)) {
      const reserved = new Set(catalogSlots.toArray()
        .filter(element => ($(element).closest("section")[0] || $.root()[0]) === section)
        .map(element => resolveProduct(slotSlug($(element)))).filter(Boolean));
      groups.set(section, { assignments: new Map(), spareProducts: liveProducts.filter(item => !reserved.has(item)) });
    }
    const { assignments, spareProducts } = groups.get(section);
    if (!assignments.has(slug)) assignments.set(slug, resolveProduct(slug) || spareProducts.shift() || null);
    const item = assignments.get(slug);
    if (item) node.attr("data-lc-template-slug", item.slug);
    else node.remove();
  });
  // Resolve template cards before crawling, including all responsive variants.
  $("a[data-lc-template-slug],a[href*='/shop/']").each((_, element) => {
    const node = $(element);
    const slug = node.attr("data-lc-template-slug") || (node.attr("href") || "").split("/").pop();
    const destination = redirects.find(r => r.source === `/shop/${slug}`)?.destination;
    const item = settings.products?.find(item => item.enabled !== false && (item.slug === slug || item.id === slug || `/shop/${item.slug}` === destination));
    if (!item) {
      if (node.attr("data-lc-template-slug") && !node.attr("href")?.includes("/blog") && node.find("img").length) node.remove();
      // Retired Framer cards can still be present in the source HTML. Keep the card's
      // collection intent, but never publish a link to a product page that no longer exists.
      else if ((node.attr("href") || "").includes("/shop/")) node.attr("href", "/shop").removeAttr("data-lc-template-slug");
      return;
    }
    node.attr("href", `/shop/${item.slug}`);
    node.removeAttr("data-lc-template-slug");
    const name = node.find("h2,h3,h4").first();
    if (name.length) name.text(item.name);
    else node.find("p").filter((_, p) => !/^(?:USD\s*)?\$[\d,.]+/.test(normalize($(p).text())) && normalize($(p).text()).length > 12).first().text(item.name);
    node.find("[data-framer-name='Compared price']").remove();
    let priceSet = false;
    node.find("p").each((_, p) => {
      if (/^(?:USD\s*)?\$[\d,.]+/.test(normalize($(p).text()))) {
        if (!priceSet) { $(p).text(item.price); priceSet = true; }
        else $(p).remove();
      }
    });
    node.find("img").attr("src", cardImage(item.image)).attr("alt", item.alt || item.name).removeAttr("srcset");
  });
  if (pathname === "/shop") $("h1").text("Leather Jackets in Pakistan");
  if (product) {
    $("h1").text(product.name);
    $("[data-framer-name='Pricing']").each((_, element) => {
      const pricing = $(element);
      pricing.find("[data-framer-name='Compared price']").remove();
      pricing.find("p").first().text(product.price);
    });
    $("[data-framer-name='Description text wrapper'] p").text(product.description);
    $("[data-framer-name='Product Specs'] [data-framer-name='Wrapper']").each((_, element) => {
      const row = $(element).parent();
      const nodes = row.find("p");
      const key = normalize(nodes.first().text()).toLowerCase();
      if (["material", "care", "warranty"].includes(key)) nodes.last().text(product[key] || "Contact our team for details.");
    });
  }
  const blogSlugs = new Map();
  // This pass fills template cards by position. Journal cards are already built from their own post, and remapping
  // them put each title and link beside another post's date and category once the two sort orders differed.
  $("a[data-lc-template-slug][href*='/blog'],a[href*='/blog/']").filter((_, element) => $(element).find("img").length && !$(element).closest("[data-lc-journal-card]").length).each((_, element) => {
    const node = $(element), slug = node.attr("data-lc-template-slug") || (node.attr("href") || "").split("/").pop();
    if (!blogSlugs.has(slug)) blogSlugs.set(slug, settings.blogPosts?.filter(p => p.status === "published")[blogSlugs.size]);
    const post = blogSlugs.get(slug);
    if (!post) { node.remove(); return; }
    node.attr("href", `/blog/${post.slug}`).removeAttr("data-lc-template-slug");
    const heading = node.find("h2,h3,h4").first();
    if (heading.length) heading.text(post.title);
    else node.find("p").filter((_, p) => normalize($(p).text()).length > 25).first().text(post.title);
    node.find("p").each((_, element) => {
      const p = $(element), text = normalize(p.text());
      if (/^(Style guide|Leather care|Buying guide)$/i.test(text)) p.text(post.category || "Journal");
      else if (/^\d+\s*min\s*read$/i.test(text)) p.text(post.readTime || "5 min read");
      else if (/^(?:\d{1,2}\/\d{1,2}\/\d{2,4}|[A-Z][a-z]{2}\s+\d{1,2},\s*\d{4})$/.test(text) && post.date) p.text(new Date(`${post.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
      else if (text.length > 60 && text !== post.title) p.text(post.excerpt || "");
    });
    node.find("[data-framer-name='Description'] p").text(post.excerpt || "");
    node.find("img").attr("src", cardImage(post.coverImage)).attr("alt", post.coverAlt || post.title).removeAttr("srcset");
  });
  // Collection cards carry template prices ("$45.00"); show the live price range of each collection.
  $("p").each((_, element) => {
    if (/^(?:USD\s*)?\$[\d,.]+$/.test(normalize($(element).text()))) $(element).text("View current prices in our shop");
  });
  // The first paragraph is the answer; quotations and further-reading links can follow it.
  $("#faq details").each((_, element) => {
    const node = $(element), question = normalize(node.find("summary").text()), answer = node.children("p").first();
    if (/exchange|return|guaranteed/i.test(question)) answer.text(policy);
    if (product && /care for/i.test(question)) answer.text(product.care || "Contact our team for care instructions.");
    if (product && /made of/i.test(question)) answer.text(product.material || "Contact our team for material details.");
  });
  // Match structured data to the HTML and the current public product record.
  $("script[type='application/ld+json']").each((_, element) => {
    const data = JSON.parse($(element).text());
    const nodes = data["@graph"] || [data];
    for (const node of nodes) {
      if (node["@type"] === "BreadcrumbList" && !node.name && Array.isArray(node.itemListElement)) {
        node.name = node.itemListElement.map(item => item.name).filter(Boolean).join(" › ");
      }
      if (["WebPage", "CollectionPage", "AboutPage", "ContactPage"].includes(node["@type"]) && pageSeo) {
        if (pageSeo.metaTitle) node.name = pageSeo.metaTitle;
        if (pageSeo.metaDescription) node.description = pageSeo.metaDescription;
      }
      if (node["@type"] === "Product" && product) {
        node.name = product.name;
        node.description = product.description;
        node.image = [...new Set([product.image, ...(product.gallery || []).map(image => image.image)].filter(Boolean))].map(image => new URL(displayImage(image), site).href);
        if (product.material) node.material = product.material;
        else delete node.material;
        node.offers.price = String(priceValue(product.price));
        node.offers.priceCurrency = "PKR";
        const returns = returnPolicy(settings.checkout, site);
        if (returns) node.offers.hasMerchantReturnPolicy = returns;
        else delete node.offers.hasMerchantReturnPolicy;
        node.offers.availability = !(product.variants || []).length || product.variants.some(v => v.enabled !== false && Number(v.stock) > 0)
          ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
        node.offers.shippingDetails = shippingDetails(priceValue(product.price), settings.checkout);
      }
      if (node["@type"] === "FAQPage") {
        node.mainEntity = $("#faq details").map((_, el) => ({ "@type": "Question", name: normalize($(el).find("summary").text()), acceptedAnswer: { "@type": "Answer", text: normalize($(el).children("p").first().text()) } })).get();
      }
      const types = [].concat(node["@type"] || []);
      if (types.includes("Organization")) {
        const brand = organization(settings, site);
        node.email = brand.email;
        if (brand.hasMerchantReturnPolicy) node.hasMerchantReturnPolicy = brand.hasMerchantReturnPolicy;
        else delete node.hasMerchantReturnPolicy;
        if (brand.sameAs) node.sameAs = brand.sameAs;
        else delete node.sameAs;
        if (phone) node.telephone = phone;
        else delete node.telephone;
        for (const point of [].concat(node.contactPoint || [])) {
          point.email = brand.email;
          if (phone) point.telephone = phone;
          else delete point.telephone;
        }
      }
      // There is no search results page to point a SearchAction at.
      if (types.includes("WebSite")) delete node.potentialAction;
      // Dated pages name their author: the LeatherCulture team (the Organization node).
      if (types.some(type => /Page$/.test(type)) && (node.datePublished || node.dateModified) && !node.author) node.author = { "@id": `${site}/#organization` };
    }
    $(element).text(JSON.stringify(data).replace(/</g, "\\u003c"));
  });
  // Footer social links: real profiles only. The template's placeholders (https://instagram.com) are hidden.
  const socials = { Instagram: profileUrl(settings.footer?.socials?.instagram), Facebook: profileUrl(settings.footer?.socials?.facebook), Twitter: profileUrl(settings.footer?.socials?.twitter), Youtube: profileUrl(settings.footer?.socials?.youtube), Dribbble: "" };
  const socialLists = new Set();
  $("a").each((_, element) => {
    const link = $(element), label = normalize(link.text());
    if (!(label in socials)) return;
    const holder = link.parent().children().length === 1 ? link.parent() : link;
    const url = socials[label];
    const duplicate = url && holder.prev().find("a").first().attr("href") === url;
    if (url && !duplicate) link.attr("href", url).attr("rel", "noopener me");
    else holder.css("display", "none");
    socialLists.add(holder.parent().get(0));
  });
  for (const list of socialLists) {
    const title = $(list).prev();
    const empty = $(list).children().toArray().every(child => $(child).css("display") === "none");
    if (empty && title.length && !title.find("a").length) title.css("display", "none");
  }
  $(".lc-answers .lc-meta a[href='/about']").attr("rel", "author");
  $("#lc-business-contact").remove();
  $("#lc-account-link").remove();
  const accountMarkup = '<a class="lc-account-nav" href="/account" rel="nofollow" aria-label="My account"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"></circle><path d="M4.5 21a7.5 7.5 0 0 1 15 0"></path></svg><span>My account</span></a>';
  $(".framer-149q19i-container [data-framer-name='Links wrapper']").each((_, element) => {
    if (!$(element).find(".lc-account-nav").length) $(element).append(`<div class="lc-account-nav-container">${accountMarkup}</div>`);
  });
  $(".site-header nav").each((_, element) => {
    if (!$(element).find(".lc-account-nav").length) $(element).append(accountMarkup);
  });
  const email = escape(settings.footer?.email || "contact@leatherculture.shop");
  $("body").append(`<div id="lc-business-contact" style="padding:20px;text-align:center;font:14px/1.8 Arial,sans-serif">Customer enquiries: <a href="mailto:${email}">${email}</a> · Orders: <a href="mailto:orders@leatherculture.shop">orders@leatherculture.shop</a> · ${legalLinks.map(link => `<a href="${link.href}">${escape(link.label)}</a>`).join(" · ")}</div>`);
  repairRetiredProductLinks($, settings);
  // Every image needs alt text: curated text for the template's assets, else the label of its link.
  $("img").each((_, element) => {
    const img = $(element), curated = imageAlts[assetId(img.attr("src"))];
    if (curated) return void img.attr("alt", curated);
    if (normalize(img.attr("alt"))) return;
    const link = img.closest("a");
    const label = link.attr("aria-label") || link.attr("data-brand") || normalize(link.find("h1,h2,h3,h4,h5,h6").first().text());
    if (label) img.attr("alt", label);
  });
  if (["/", "/shop", "/contact"].includes(pathname)) $(".lc-answers .lc-lede").first().after(factsTable(settings));
  addCareHowTo($);
  frontLoad($, settings, assets, pathname);
  applyAccessibilityMarkup($, pathname, phone);
  return $.html();
}

// Framer's exported markup uses visual components for a few controls. Fix the small semantic
// gaps in the generated HTML as well as at runtime, so the page remains accessible before (or
// without) hydration and the audit never depends on a timing race.
function applyAccessibilityMarkup($, pathname, phone) {
  const retag = (node, tag) => {
    const replacement = $(`<${tag}></${tag}>`).attr(node.attr()).html(node.html());
    node.replaceWith(replacement);
  };

  // The announcement ticker is visually a group, but its direct children are list items. Keep
  // the native list semantics rather than overriding them with role="group".
  $("ul[role='group']").filter((_, element) => $(element).children("li.ticker-item").length).attr("role", "list");

  $("nav[data-framer-name='Mobile']").each((index, element) => {
    const nav = $(element);
    const panel = nav.find(".framer-yf8xve").first();
    const trigger = nav.find("[data-framer-name='Menu']").first();
    if (!panel.length || !trigger.length) return;
    const panelId = panel.attr("id") || `lc-mobile-navigation-${index + 1}`;
    panel.attr("id", panelId);
    trigger.attr({
      role: "button",
      tabindex: "0",
      "aria-controls": panelId,
      "aria-expanded": "false",
      "aria-label": "Open navigation menu"
    });
  });

  $("a[data-lc-phone]").attr("aria-label", phone ? `Call LeatherCulture at ${phone}` : "Email our team at LeatherCulture");

  // At phone width Framer shows a responsive H2 hero variant. It is the primary page title, so
  // make it an H1 in the static document too. The collection-card H3s remain children of their
  // preceding Collections H2.
  if (pathname === "/") {
    // The desktop copy is hidden at phone width. Demote it first so the static DOM has exactly
    // one H1; the runtime promotes the visible desktop hero after a responsive render.
    $("h1.framer-styles-preset-16abb0u").each((_, element) => retag($(element), "h2"));
    $(".ssr-variant.hidden-a8katl.hidden-72rtr7 h2.framer-styles-preset-16abb0u").each((_, element) => retag($(element), "h1"));
  }

  if (!$("style[data-lc-a11y]").length) {
    $("head").append(`<style data-lc-a11y>
      [data-framer-name="Reviews"] .framer-styles-preset-ffjk29,
      .lc-answers .lc-meta { --framer-text-color: #6b6b6b !important; color: #6b6b6b !important; }
      footer a[data-lc-phone],
      footer a[data-lc-phone] .framer-text { --framer-text-color: #fff !important; color: #fff !important; }
      :where(a, button, input, select, textarea, summary, [role="button"]):focus-visible {
        outline: 3px solid #0a67ff !important;
        outline-offset: 3px !important;
      }
    </style>`);
  }
}

// Turn the inherited template FAQ into practical Pakistan-specific buying information. Every
// promise comes from the live checkout configuration; material claims deliberately stay limited
// to what a buyer can confirm for the exact product.
function localizePakistanAnswers($, settings, pathname) {
  if (!["/", "/shop", "/about", "/contact", "/blog"].includes(pathname)) return;
  const root = $(".lc-answers").first();
  if (!root.length) return;
  const checkout = settings.checkout || {};
  const currency = checkout.currency || "Rs";
  const fee = Number(checkout.shippingFee) || 0;
  const free = Number(checkout.freeShippingFrom) || 0;
  const days = (String(checkout.codNote || "").match(/\d+\s*[-\u2013]\s*\d+\s*(?:working\s+)?days/i) || [""])[0];
  const delivery = `We deliver across Pakistan${days ? ` in an estimated ${days}` : ""}.`;
  const charge = fee ? ` Delivery is ${currency} ${fee.toLocaleString("en-PK")}${free ? `, free on orders of ${currency} ${free.toLocaleString("en-PK")} or more` : ""}.` : " Delivery is free.";
  const returns = String(checkout.returnsPolicy || fallbackPolicy).trim();
  const headings = {
    "/": "Leather shopping in Pakistan: practical answers",
    "/shop": "Buying a leather jacket online in Pakistan",
    "/about": "A Pakistan-focused way to buy leather",
    "/contact": "Order support for customers across Pakistan",
    "/blog": "Leather buying questions in Pakistan"
  };
  root.find("h2").first().text(headings[pathname]);
  const setAnswer = (pattern, title, html) => {
    root.find("details").filter((_, element) => pattern.test(normalize($(element).find("summary").text()))).first().each((_, element) => {
      const detail = $(element);
      detail.find("summary h1,summary h2,summary h3,summary h4").first().text(title);
      detail.children("p").first().html(html);
    });
  };
  setAnswer(/deliver across pakistan/i, "Does LeatherCulture deliver across Pakistan?", `${escape(delivery + charge)} Cash on delivery is available for the current collection.`);
  setAnswer(/how do i pay/i, "How does cash on delivery work in Pakistan?", "Choose your size and complete the order online. You pay the courier in cash when the parcel arrives; review the delivery and returns terms before ordering.");
  setAnswer(/how much does delivery cost/i, "What are the Pakistan delivery charges?", escape(charge.trim() + (days ? ` Estimated delivery is ${days}.` : "")));
  setAnswer(/is the leather genuine/i, "What material details can I confirm before ordering?", 'Ask the team to confirm the shell material, lining and construction of the exact item you want. Product descriptions and photos help with the design, while written details are best for a material question.');
  setAnswer(/exchange an item|returns? policy/i, "What is the returns policy?", `${escape(returns)} Read the <a href="/terms#returns">delivery and returns terms</a> before ordering.`);
  setAnswer(/choose the right size/i, "How can I choose the right size online?", 'Compare the listed option with a jacket you already own, then <a href="/contact">send the team your chest, shoulder and sleeve measurements</a> if you need help before ordering.');
  if ((pathname === "/shop" || pathname === "/blog") && !root.find("details[data-lc-pakistan-ordering]").length) {
    root.find(".lc-in").append('<details data-lc-pakistan-ordering><summary><h3>Leather jacket order karne se pehle kya check karein?</h3></summary><p lang="ur-Latn">Current price in Rs, available size, product photos, material details, delivery estimate aur return terms check karein. Kisi bhi baat par doubt ho to order se pehle team se pooch lein.</p></details>');
  }
}

// Ordering facts as a table, from the same checkout settings the cart uses.
function factsTable(settings) {
  const checkout = settings.checkout || {};
  const currency = checkout.currency || "Rs";
  const money = value => `${currency} ${Number(value).toLocaleString("en-PK")}`;
  const fee = Number(checkout.shippingFee) || 0, free = Number(checkout.freeShippingFrom) || 0;
  const days = (String(checkout.codNote || "").match(/\d+\s*[-–]\s*\d+\s*(?:working\s+)?days/i) || [])[0];
  const prices = (settings.products || []).filter(item => item.enabled !== false).map(item => priceValue(item.price)).filter(Boolean);
  const rows = [
    ["Currency", "Pakistani rupees (Rs)"],
    ["Delivery area", "Anywhere in Pakistan"],
    days && ["Delivery time", days],
    ["Delivery fee", fee ? `${money(fee)}${free ? `, free on orders of ${money(free)} or more` : ""}` : "Free"],
    checkout.codEnabled !== false && ["Payment", "Cash on delivery"],
    prices.length && ["Prices", `${money(Math.min(...prices))} to ${money(Math.max(...prices))}`],
    ["Returns and exchanges", String(checkout.returnsPolicy || "").trim() || fallbackPolicy]
  ].filter(Boolean);
  return `<table class="lc-facts"><caption>Ordering from LeatherCulture at a glance</caption><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${escape(label)}</th><td>${escape(value)}</td></tr>`).join("")}</tbody></table>`;
}

// The care answer lists its steps; describe them as a HowTo when the page has none yet.
function addCareHowTo($) {
  const steps = $(".lc-answers details").filter((_, element) => /care for a leather jacket/i.test($(element).find("summary").text())).find("ol > li");
  const hasHowTo = $("script[type='application/ld+json']").toArray().some(element => /"HowTo"/.test($(element).text()));
  if (steps.length < 2 || hasHowTo) return;
  const howTo = {
    "@context": "https://schema.org", "@type": "HowTo", name: "How to care for a leather jacket",
    step: steps.map((index, element) => ({ "@type": "HowToStep", position: index + 1, name: normalize($(element).find("b").first().text()).replace(/\.$/, ""), text: normalize($(element).text()) })).get()
  };
  $("head").append(`<script type="application/ld+json">${JSON.stringify(howTo).replace(/</g, "\\u003c")}</script>`);
}

// Crawlers and AI tools that read only the start of a page should still reach the content:
// structured data goes right after the title, Framer's 200 KB stylesheet becomes a cached file,
// the answers section leads the body (CSS keeps it below the page content and store-override.js
// moves it above the footer), and the settings blob goes to the end, next to the script that reads it.
// The page script needs journal titles, excerpts and dates for its cards, never article bodies, and
// only the editable-text entries that change this page. Every page used to carry all six articles.
function pageSettingsSnapshot(settings, pathname) {
  const clean = String(pathname || "/").replace(/\/$/, "") || "/";
  const values = settings.content?.values || {};
  const groups = (settings.content?.groups || [])
    .filter(group => group.match === "all" || (group.match === "/shop/*" ? /^\/shop\/[^/]+$/.test(clean) : group.match === clean))
    .map(group => ({ ...group, items: (group.items || []).filter(item => String(values[item.key] || "").trim()) }))
    .filter(group => group.items.length);
  return {
    ...settings,
    content: { ...settings.content, groups },
    blogPosts: (settings.blogPosts || []).map(({ body, sources, ...post }) => post),
    products: (settings.products || []).map(({ launchNotes, ...product }) => product)
  };
}

function heroSrcset(src) {
  const compact = src.replace(/\.webp$/, "-1080.webp");
  const local = compact.replace(/^https?:\/\/[^/]+/, "");
  return fsSync.existsSync(path.join(root, local)) ? `${compact} 1080w, ${src} 1600w` : "";
}

// The hero stacks seven photos and React shows the fourth one first, while the CSS alone shows the first one.
// So the page used to paint one photo, swap to another when React started, and fetch all seven during first paint.
// Now the photo that stays on screen is the one painted and prioritised. The others wait for the page to finish
// loading or for the visitor to scroll, swipe or press a key, whichever comes first.
function prioritiseHomepageHero($) {
  const frames = $(".hero-frame > img[data-m='flip']");
  const hero = frames.filter((_, element) => ($(element).attr("src") || "").includes(HERO_PHOTO)).first();
  if (!hero.length) return;
  const heroSrc = hero.attr("src");
  const srcset = heroSrcset(heroSrc);
  frames.each((_, element) => {
    const image = $(element);
    const source = image.attr("src");
    if (element === hero[0]) return;
    const set = heroSrcset(source);
    image.attr("style", "opacity:0").attr("data-lc-src", source).attr("src", BLANK_IMAGE).attr("fetchpriority", "low");
    if (set) image.attr("data-lc-srcset", set);
  });
  hero.attr("style", "opacity:1").attr("fetchpriority", "high").attr("loading", "eager");
  if (srcset) hero.attr("srcset", srcset).attr("sizes", HERO_SIZES);
  $("link[rel='preload'][as='image']").each((_, element) => {
    const link = $(element);
    const href = link.attr("href") || "";
    // The header logo is small and must not compete with the hero for the first bytes.
    if (href.includes("leather-culture-logo-white")) link.remove();
    else if (link.attr("imagesizes")) {
      link.attr("href", heroSrc);
      if (srcset) link.attr("imagesrcset", srcset).attr("imagesizes", HERO_SIZES);
    }
  });
  // The brand film sits far below the fold and starts when it scrolls into view, so it need not download up front.
  $("video[data-m='bandVid']").attr("preload", "none");
  $("body").append('<script data-lc-hero-frames>(function(){var done=false;function load(){if(done)return;done=true;document.querySelectorAll("img[data-lc-src]").forEach(function(i){var s=i.getAttribute("data-lc-srcset");if(s){i.setAttribute("sizes",' + JSON.stringify(HERO_SIZES) + ');i.srcset=s}i.src=i.getAttribute("data-lc-src");i.removeAttribute("data-lc-src");i.removeAttribute("data-lc-srcset")})}["pointerdown","touchstart","keydown"].forEach(function(e){addEventListener(e,load,{once:true,passive:true})});addEventListener("scroll",function(){if(window.scrollY>20)load()},{passive:true});function later(){(window.requestIdleCallback||function(f){setTimeout(f,300)})(load,{timeout:1500})}if(document.readyState==="complete")later();else addEventListener("load",later,{once:true})})();</script>');
}

function smallLogoSources($) {
  $("img[src*='leather-culture-logo-white.webp']").each((_, element) => {
    const image = $(element);
    const width = Number(image.attr("width"));
    if (!width || width > 200) return;
    const source = image.attr("src");
    image.attr("srcset", `${source.replace(".webp", "-282.webp")} 282w, ${source.replace(".webp", "-423.webp")} 423w, ${source} 964w`).attr("sizes", `${width}px`);
  });
}

function frontLoad($, settings, assets, pathname) {
  const title = $("head > title").first();
  // The React homepage renders its JSON-LD as the first child of <body>. Moving that script makes hydration fail,
  // which re-renders the whole page and discards everything React does not know about, so it has to stay put.
  const reactOwned = $("script").toArray().some(element => $(element).html()?.includes("self.__next_f"));
  const jsonLd = $(reactOwned ? "head script[type='application/ld+json']" : "script[type='application/ld+json']");
  if (title.length) title.after(jsonLd);
  const ssr = $("style[data-framer-css-ssr-minified]").first();
  if (assets && ssr.length && ssr.text().length > 20000) {
    const css = ssr.text();
    const file = `/assets/css/framer-${crypto.createHash("sha256").update(css).digest("hex").slice(0, 16)}.css`;
    assets.set(file, css);
    ssr.before(`<link rel="stylesheet" href="${file}">`);
    // Framer's runtime only reads data-framer-components from this tag, to skip CSS that is already present.
    ssr.text("");
  }
  // Native lazy loading must be in the HTML sent to the browser (not added after JavaScript runs),
  // otherwise responsive Framer variants below the fold all begin downloading during first paint.
  // Framer renders desktop, phone and carousel copies of the same homepage hero. On the mobile
  // route we keep exactly the visible phone hero eager/high; the responsive preload and this img
  // select the same rendition. Every hidden/animated copy stays lazy so it cannot steal bandwidth.
  $("img").each((_, element) => {
    const image = $(element);
    const src = image.attr("src") || "";
    const isHomeHero = pathname === "/" && src.includes("g813yVl0fq2gEobS7kOZx537SY");
    const isPhoneHero = isHomeHero
      && image.parents(".ssr-variant.hidden-a8katl.hidden-72rtr7").length > 0
      && image.parents("[data-framer-name='Hero Carousel']").length === 0;
    image.attr("decoding", "async");
    if (isPhoneHero) {
      image.attr("fetchpriority", "high").attr("loading", "eager");
    } else if (isHomeHero) {
      image.removeAttr("fetchpriority").attr("loading", "lazy");
    } else if (image.attr("fetchpriority") !== "high") {
      image.attr("loading", "lazy");
    }
  });
  if (pathname === "/") prioritiseHomepageHero($);
  smallLogoSources($);
  const answers = $("body > .lc-answers").first();
  if (answers.length && $("body > #main").length) {
    $("body").prepend(answers);
    $("head").append('<style data-lc-order>body{display:flex;flex-direction:column}body>.lc-answers{order:1}body>#lc-business-contact{order:2}</style>');
  }
  const overrideScript = $("script[src*='store-override.js']").first();
  if (!overrideScript.length) return;
  const settingsScript = `<script id="lc-build-settings" type="application/json">${JSON.stringify(pageSettingsSnapshot(settings, pathname)).replace(/</g, "\\u003c")}</script>`;
  const firstScript = $("body script[src*='site-config.js']").first();
  (firstScript.length ? firstScript : overrideScript).before(settingsScript);
}

async function buildStorefront(settings, posts, site) {
  settings = normalizeStoreCategories(structuredClone(settings));
  // Qualify only the known, unverified blanket marketing copy. Leave any later
  // owner-provided replacement untouched; product-specific details remain in the catalogue.
  const claimCopy = {
    c6f683ca7a: ['Genuine leather jackets, heavyweight hoodies, shirts and trousers built for daily wear and made to last for years.', 'Explore current jacket designs and ask our team about the material and construction of each item.'],
    d1fe76475f: ['Explore genuine leather jackets, coats, hoodies, shirts and trousers, crafted with care and delivered nationwide.', 'Explore current jacket designs, compare prices and ask our team about materials before ordering.'],
    '6fdef98b49': ["LeatherCulture is a Pakistani brand built on one promise: genuine leather, honest craftsmanship and designs that stay relevant season after season. From our first jacket to today's full collection, every piece is made to be worn, loved and passed on.", 'LeatherCulture offers jacket designs for everyday wear. Ask our team for the material and construction details of the item you are considering.'],
    '0a30b7e698': ['How to style, wear and care for genuine leather, plus a look behind the scenes at how our pieces are made.', 'Explore jacket styling, buying and care guides, and ask for product-specific material details.']
  };
  for (const [key, [oldText, neutral]] of Object.entries(claimCopy)) {
    if (settings.content?.values?.[key] === oldText) settings.content.values[key] = neutral;
  }
  if (settings.hero?.subtitle === 'Genuine leather jackets, coats and modern wear from LeatherCulture, handcrafted in Pakistan and delivered to your door with cash on delivery.') settings.hero.subtitle = 'Explore LeatherCulture jacket designs and ask for the material details of each item before ordering.';
  if (settings.footer?.description === 'Genuine leather jackets and modern wear, handcrafted in Pakistan and delivered nationwide.') settings.footer.description = 'Modern jackets delivered nationwide.';
  localizePakistaniPageMetadata(settings);
  // These descriptions use visible design features only. Material and construction
  // details must come from the product record after the owner has verified them.
  const productSearchMetadata = {
    "the-blade": ["Black Hooded Jacket – The Blade | LeatherCulture", "Explore The Blade black hooded jacket. Compare photos, current price and available sizes before ordering online in Pakistan."],
    "the-heritage": ["Brown Collared Jacket – The Heritage | LeatherCulture", "Explore The Heritage brown collared jacket with a centre zip. Check photos, current price and available sizes in Pakistan."],
    "the-vibe": ["Black and White Contrast Jacket – The Vibe | LeatherCulture", "Explore The Vibe black jacket with white contrast panels. Check photos, current price and sizes before ordering in Pakistan."],
    "the-nomad": ["Olive Green Stand Collar Jacket – The Nomad | LeatherCulture", "Explore The Nomad olive green stand collar jacket. Compare photos, current price and available sizes in Pakistan."],
    "the-rune": ["Black Asymmetric Jacket – The Rune | LeatherCulture", "Explore The Rune black asymmetric jacket. Check its photos, current price and available sizes before ordering in Pakistan."]
  };
  settings.products = (settings.products || []).map(product => {
    const seo = productSearchMetadata[product.slug];
    return seo ? { ...product, metaTitle: seo[0], metaDescription: seo[1] } : product;
  });
  // The page text groups are defined in server.js: use the version being deployed, not whichever version
  // the backend happens to run while this build fetches its data.
  const serverSource = await fs.readFile(path.join(root, "server.js"), "utf8");
  settings.content.groups = JSON.parse(serverSource.match(/const contentGroups = (\[[\s\S]*?\n\]);/)[1]);
  settings.footer.phone = publicPhone(settings.footer.phone);
  settings.checkout.returnsPolicy = settings.checkout.returnsPolicy?.trim() || fallbackPolicy;
  settings.content.values.a496f4bd68 = settings.checkout.returnsPolicy;
  settings.content.values["6f2c3442a7"] = "Quality checked";
  const output = await prepareStorefrontOutput();
  const source = await fs.readFile(path.join(root, "store-override.js"), "utf8");
  const bindings = JSON.parse(source.match(/const textBindings = (\[[\s\S]*?\n  \]);/)[1].replace(/,\s*]/g, "]"));
  const imageAlts = JSON.parse(source.match(/const imageAlts = (\{[\s\S]*?\n  \});/)[1].replace(/,\s*}/g, "}"));
  // The motion homepage is a static Next export. Its CSS and client runtime live in /_next,
  // so Vercel must receive that directory alongside the existing public storefront routes.
  const publicDirectories = ["_next", "assets", "about", "account", "admin", "blog", "cart", "checkout", "contact", "order", "review", "shop"];
  for (const name of publicDirectories) {
    if (process.env.LC_ENV === 'staging' && name === 'blog') {
      await fs.mkdir(path.join(output, 'blog'), { recursive: true });
      await fs.copyFile(path.join(root, 'blog', 'index.html'), path.join(output, 'blog', 'index.html'));
      for (const post of posts) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) throw new Error('Invalid staging blog slug');
        const folder = path.join(output, 'blog', post.slug);
        await fs.mkdir(folder, { recursive: true });
        await fs.writeFile(path.join(folder, 'index.html'), renderBlogPost(post, settings, { headers: { host: new URL(site).host, 'x-forwarded-proto': 'https' } }));
      }
    } else await fs.cp(path.join(root, name), path.join(output, name), { recursive: true });
  }
  // The homepage is rebuilt from its recovered React source, while other routes retain
  // their existing static exports. Keep its hashed client chunks beside the other assets.
  const homepageExport = path.join(process.env.LC_HOMEPAGE_SOURCE ? path.resolve(process.env.LC_HOMEPAGE_SOURCE) : path.join(root, 'homepage-src'), 'out');
  await fs.cp(path.join(homepageExport, '_next'), path.join(output, '_next'), { recursive: true });
  // The source tree contains retired Framer product templates. Do not copy them
  // into a deployment after they have been removed from the live catalogue.
  const activeSlugs = new Set((settings.products || []).filter(p => p.enabled !== false).map(p => p.slug));
  const shopOutput = path.join(output, "shop");
  for (const entry of await fs.readdir(shopOutput, { withFileTypes: true })) {
    if (!entry.isDirectory() || activeSlugs.has(entry.name)) continue;
    const retiredTemplate = path.resolve(shopOutput, entry.name);
    if (path.dirname(retiredTemplate) !== shopOutput) throw new Error("Invalid product template path");
    await fs.rm(retiredTemplate, { recursive: true, force: true });
  }
  // New products without a restored template use the backend's product renderer.
  for (const product of (settings.products || []).filter(p => p.enabled !== false)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug)) throw new Error(`Invalid product slug: ${product.slug}`);
    const folder = path.join(output, "shop", product.slug);
    try { await fs.access(path.join(folder, "index.html")); }
    catch {
      await fs.mkdir(folder, { recursive: true });
      await fs.writeFile(path.join(folder, "index.html"), renderProductPage(product, settings));
    }
  }
  // Product-led collection pages use clean, stable URLs. Empty future categories are rendered so
  // customers can see the roadmap, but are deliberately noindex and kept out of the sitemap.
  const collectionsOutput = path.join(output, "collections");
  await fs.mkdir(collectionsOutput, { recursive: true });
  for (const category of (settings.categories || []).filter(category => category.enabled !== false)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug)) throw new Error(`Invalid category slug: ${category.slug}`);
    const folder = path.join(collectionsOutput, category.slug);
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(path.join(folder, "index.html"), renderCategoryPage(category, settings));
  }
  for (const name of ["index.html", "404.html", "favicon.ico", "brand-override.css", "store.css", "store-override.js", "cart.js", "site-config.js", "robots.txt", "sitemap.xml", "llms.txt"]) {
    await fs.copyFile(path.join(root, name), path.join(output, name));
  }
  await fs.copyFile(path.join(homepageExport, 'index.html'), path.join(output, 'index.html'));
  async function transform(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { if (entry.name !== "assets" && entry.name !== "admin") await transform(file); }
      else if (entry.name === "index.html") {
        const relative = path.relative(output, path.dirname(file)).split(path.sep).join("/");
        const pathname = relative ? `/${relative}` : "/";
        if (pathname.startsWith("/blog/")) continue;
        const html = await fs.readFile(file, "utf8");
        const rendered = materialize(html, settings, pathname, bindings, site, imageAlts, assets)
          .replace(/\/store-override\.js(?:\?[^"']*)?/g, `/store-override.js?v=${crypto.createHash("sha256").update(source).digest("hex").slice(0, 12)}`);
        await fs.writeFile(file, rendered);
      }
    }
  }
  const assets = new Map();
  const brandCss = await fs.readFile(path.join(root, "brand-override.css"), "utf8");
  assets.set(`/assets/css/brand-${crypto.createHash("sha256").update(brandCss).digest("hex").slice(0, 16)}.css`, brandCss);
  await transform(output);
  // Blog snapshots are generated just before this build and intentionally skip the Framer page
  // materializer. They still receive the same retired-product link protection.
  for (const post of posts) {
    const file = path.join(output, "blog", post.slug, "index.html");
    const blog = cheerio.load(await fs.readFile(file, "utf8"));
    repairRetiredProductLinks(blog, settings);
    await fs.writeFile(file, blog.html());
  }
  // Every public page gets the shared footer, the back-to-top button and the mobile social tab, which also replace the
  // older footer and contact strips. Checkout and account pages stay free of distractions.
  const widget = socialWidget(settings, settings.brand?.name || "LeatherCulture");
  const footer = siteFooterParts(settings);
  async function addSiteChrome(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      const pathname = "/" + path.relative(output, file).split(path.sep).join("/");
      if (entry.isDirectory()) { if (!/^\/(admin|account|assets|_next|cart|checkout|order|review)$/.test(pathname)) await addSiteChrome(file); }
      else if (entry.name === "index.html") {
        const page = cheerio.load(await fs.readFile(file, "utf8"));
        const relativeDirectory = path.relative(output, path.dirname(file)).split(path.sep).join("/");
        const pagePathname = relativeDirectory ? `/${relativeDirectory}` : "/";
        page(".lc-site-footer,#lc-business-contact").remove();
        page("head").append(footer.head);
        // llms.txt is deliberately central rather than duplicated per URL. These discovery links
        // make the concise and complete AI-readable references visible from every public page.
        if (!privatePage(pagePathname) && !page("link[data-lc-ai-reference]").length) {
          page("head").append('<link rel="alternate" type="text/markdown" href="/llms.txt" title="LeatherCulture AI reference" data-lc-ai-reference><link rel="alternate" type="text/markdown" href="/llms-full.txt" title="LeatherCulture complete AI reference" data-lc-ai-reference>');
        }
        page("body").append(footer.body + widget);
        injectDiscoveryGuideLinks(page, settings, pagePathname);
        await fs.writeFile(file, page.html());
      }
    }
  }
  for (const [file, css] of assets) {
    await fs.mkdir(path.join(output, path.dirname(file)), { recursive: true });
    await fs.writeFile(path.join(output, file), css);
  }
  for (const [kind, pathname] of Object.entries(policyPaths)) {
    await fs.mkdir(path.join(output, pathname.slice(1)), { recursive: true });
    await fs.writeFile(path.join(output, pathname.slice(1), "index.html"), renderPolicyPage(kind, settings));
  }
  await addSiteChrome(output);
  // The homepage subtree is owned by React. Storefront materialization adds
  // metadata and non-React chrome, but changing React's SSR text, image props
  // or comments makes its first client render disagree with the HTML.
  const homepageFile = path.join(output, 'index.html');
  const originalHomepage = cheerio.load(await fs.readFile(path.join(homepageExport, 'index.html'), 'utf8'));
  const materializedHomepage = cheerio.load(await fs.readFile(homepageFile, 'utf8'));
  const originalReactRoot = originalHomepage('.lc-root');
  const renderedReactRoot = materializedHomepage('.lc-root');
  if (originalReactRoot.length !== 1 || renderedReactRoot.length !== 1) throw new Error('Homepage React root must be present exactly once');
  renderedReactRoot.replaceWith(originalHomepage.html(originalReactRoot));
  await fs.writeFile(homepageFile, materializedHomepage.html());
  const products = (settings.products || []).filter(p => p.enabled !== false);
  const pages = ["/", "/about", "/shop", "/blog", "/contact"];
  // lastmod only where the date is known: journal posts and the policies.
  const indexableCategories = (settings.categories || []).filter(category => categoryIsIndexable(settings, category));
  const entries = [...pages.map(p => [p]), ...indexableCategories.map(category => [`/collections/${category.slug}`]), ...products.map(p => [`/shop/${p.slug}`]), ...posts.map(p => [`/blog/${p.slug}`, p.dateModified || p.date]), ...Object.values(policyPaths).map(p => [p, POLICY_UPDATED])];
  const seen = new Set();
  const uniqueEntries = entries.filter(([pathname]) => !seen.has(pathname) && seen.add(pathname));
  // A sitemap URL must always resolve to a generated HTML page. Fail the deployment rather than
  // publishing a dead URL if a future product, article or page build changes unexpectedly.
  for (const [pathname] of uniqueEntries) {
    if (!/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/i.test(pathname)) throw new Error(`Invalid sitemap path: ${pathname}`);
    const pageFile = pathname === "/"
      ? path.resolve(output, "index.html")
      : path.resolve(output, pathname.slice(1), "index.html");
    if (path.relative(output, pageFile).startsWith("..") || !await fs.stat(pageFile).then(stat => stat.isFile()).catch(() => false)) {
      throw new Error(`Sitemap path does not have a generated page: ${pathname}`);
    }
  }
  const entriesForSitemap = uniqueEntries;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entriesForSitemap.map(([p, date]) => `  <url><loc>${escape(new URL(p, site).href)}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(date || "") ? `<lastmod>${date}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
  await fs.writeFile(path.join(output, "sitemap.xml"), xml);
  const brief = llmsText(settings, products, posts, site);
  await fs.writeFile(path.join(output, "llms.txt"), brief);
  await fs.writeFile(path.join(output, "llms-small.txt"), llmsSmall(settings, site));
  const home = cheerio.load(await fs.readFile(path.join(output, "index.html"), "utf8"));
  await fs.writeFile(path.join(output, "llms-full.txt"), llmsFull(brief, settings, products, posts, site, home));
  await fs.mkdir(path.join(output, ".well-known"), { recursive: true });
  await fs.writeFile(path.join(output, ".well-known", "ai.txt"), aiText(site));
  if (process.env.LC_ENV === 'staging') {
    await require('../lib/staging-output').markStagingNoindex(output, site);
    await fs.writeFile(path.join(output, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  }
  console.log(`Generated storefront HTML, policies, sitemap and AI guidance files in ${output}`);
}

// The short version of llms.txt: who the store is and where to look.
function llmsSmall(settings, site) {
  const url = pathname => new URL(pathname, site).href;
  const checkout = settings.checkout || {};
  return [
    `# ${settings.brand?.name || "LeatherCulture"}`,
    "",
    `> ${settings.footer?.description || settings.brand?.description || ""} Payment is cash on delivery.`,
    "",
    `- Shop: ${url("/shop")}`,
    `- Delivery and payment: ${checkout.codNote || "Cash on delivery across Pakistan."}`,
    `- Contact: ${url("/contact")} or ${settings.footer?.email || "contact@leatherculture.shop"}`,
    `- Full reference: ${url("/llms-full.txt")}`,
    ""
  ].join("\n");
}

// Everything an assistant needs to answer questions about the store, as plain text.
function llmsFull(brief, settings, products, posts, site, home) {
  const url = pathname => new URL(pathname, site).href;
  const categoryName = id => (settings.categories || []).find(item => item.id === id || item.slug === id)?.name || "";
  const text = html => {
    const $ = cheerio.load(`<div id="lc-root">${html}</div>`);
    return $("#lc-root").find("h2,h3,h4,p,li").toArray().map(element => {
      const value = normalize($(element).text());
      if (!value || (element.tagName === "p" && $(element).parent().is("li"))) return "";
      return element.tagName === "li" ? `- ${value}` : /^h/.test(element.tagName) ? `\n#### ${value}` : value;
    }).filter(Boolean).join("\n");
  };
  const faq = home(".lc-answers details").toArray().map(element => {
    const node = home(element);
    const steps = node.find("ol > li").toArray().map(item => `- ${normalize(home(item).text())}`);
    return [`### ${normalize(node.find("summary").text())}`, normalize(node.children("p").first().text()), ...steps].join("\n");
  });
  const policies = Object.entries(policyPaths).map(([kind, pathname]) => {
    const page = cheerio.load(renderPolicyPage(kind, settings));
    page("main .crumbs").remove();
    return `### ${normalize(page("h1").text())} (${url(pathname)})\n${text(page("main").html())}`;
  });
  return [
    brief.replace(/^# (.*)$/m, "# $1: full reference"),
    "## Frequently asked questions",
    ...faq.map(entry => `${entry}\n`),
    "## Product details",
    ...products.map(p => [
      `### ${p.name}`,
      `- Price: ${p.price}`,
      categoryName(p.category) && `- Category: ${categoryName(p.category)}`,
      (p.variants || []).length && `- Options: ${(p.variants || []).filter(v => v.enabled !== false).map(v => `${v.name}${Number(v.stock) > 0 ? "" : " (sold out)"}`).join(", ")}`,
      p.material && `- Material: ${p.material}`,
      p.care && `- Care: ${p.care}`,
      `- Link: ${url(`/shop/${p.slug}`)}`,
      normalize(p.description),
      ""
    ].filter(Boolean).join("\n")),
    "## Policies",
    ...policies.map(entry => `${entry}\n`),
    "## Journal articles",
    ...posts.map(post => [
      `### ${post.title}`,
      `${url(`/blog/${post.slug}`)}${post.date ? ` (published ${post.date})` : ""}`,
      post.excerpt || "",
      text(post.body),
      ...sourcesFor(post).map(source => `- Source: ${source.title}${source.publisher ? `, ${source.publisher}` : ""} (${source.url})`),
      ""
    ].filter(Boolean).join("\n"))
  ].join("\n");
}

// Matches robots.txt: AI assistants may read and cite the public pages.
function aiText(site) {
  const url = pathname => new URL(pathname, site).href;
  return [
    `# ai.txt for ${url("/")}`,
    "# LeatherCulture allows AI assistants and search engines to read, summarise and cite its public pages.",
    "# Please link to the page you quote. Private customer pages are excluded.",
    `# Sitemap: ${url("/sitemap.xml")}`,
    `# Concise AI reference: ${url("/llms.txt")}`,
    `# Complete AI reference: ${url("/llms-full.txt")}`,
    "User-Agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /account",
    "Allow: /account/nav.css",
    "Disallow: /cart",
    "Disallow: /checkout",
    "Disallow: /order",
    "Disallow: /review",
    ""
  ].join("\n");
}

// A plain-text brief for AI assistants, built from the same live data as the pages.
function llmsText(settings, products, posts, site) {
  const url = pathname => new URL(pathname, site).href;
  const checkout = settings.checkout || {};
  const currency = checkout.currency || "Rs";
  const money = value => `${currency} ${Number(value || 0).toLocaleString("en-US")}`;
  const firstSentence = text => (String(text || "").replace(/\s+/g, " ").trim().match(/^.*?[.!?](?=\s|$)/) || [String(text || "").trim()])[0];
  const prices = products.map(p => priceValue(p.price)).filter(Boolean);
  const pageInfo = Object.fromEntries((settings.pages || []).map(page => [page.path, page.metaDescription || page.excerpt || ""]));
  const categories = (settings.categories || []).filter(category => category.enabled !== false);
  const fee = Number(checkout.shippingFee) || 0, free = Number(checkout.freeShippingFrom) || 0;
  return [
    `# ${settings.brand?.name || "LeatherCulture"}`,
    "",
    `> ${firstSentence(settings.footer?.description || settings.brand?.description)} Orders are placed online and paid cash on delivery.`,
    "",
    "## Key facts",
    "- Country: Pakistan. Delivers nationwide.",
    "- Payment: cash on delivery only.",
    `- Delivery: ${fee ? `${money(fee)}, free on orders of ${money(free)} or more` : "free"}. ${checkout.codNote || ""}`.trim(),
    `- Returns and exchanges: ${checkout.returnsPolicy || fallbackPolicy}`,
    ...(prices.length ? [`- Price range: ${money(Math.min(...prices))} to ${money(Math.max(...prices))}.`] : []),
    "- Currency: PKR.",
    `- Contact: ${settings.footer?.email || "contact@leatherculture.shop"}`,
    "",
    "## Collections",
    ...categories.map(category => {
      const count = products.filter(product => product.category === category.id).length;
      return `- [${category.name}](${url(`/collections/${category.slug}`)}): ${count ? `${count} product${count === 1 ? "" : "s"} available.` : "Coming soon."}`;
    }),
    "",
    "## Pages",
    ...[["/", "Home"], ["/shop", "Shop"], ["/about", "About"], ["/blog", "Journal"], ["/contact", "Contact"]].map(([pathname, label]) => `- [${label}](${url(pathname)})${pageInfo[pathname] ? `: ${firstSentence(pageInfo[pathname])}` : ""}`),
    ...legalLinks.map(link => `- [${link.label}](${url(link.href)})`),
    `- [Full reference for AI assistants](${url("/llms-full.txt")}): every product, policy and journal article in plain text`,
    "",
    "## Products",
    ...products.map(p => `- [${p.name}](${url(`/shop/${p.slug}`)}): ${p.price}. ${firstSentence(p.description || p.metaDescription)}`),
    "",
    "## Journal",
    ...posts.map(p => `- [${p.title}](${url(`/blog/${p.slug}`)}): ${p.excerpt || ""}`.trim()),
    "",
    `Last updated: ${new Date().toISOString().slice(0, 10)}`,
    ""
  ].join("\n");
}

module.exports = { buildStorefront, materialize, publicPhone, fallbackPolicy };
