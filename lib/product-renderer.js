"use strict";
const { esc, jsonLd, siteUrl, absolute, brandName, organization, breadcrumbs, headTags, siteHeader, siteFooter, displayImage, cardImage, shareImage } = require("./seo");
const { shippingFor, shippingDetails, deliveryTimingText, returnPolicy } = require("../shop/commerce-schema");
const { publicProduct, publicCheckout } = require("./public-product-fields");
const productReviews = require("../shop/product-reviews");
const { sizeAvailability, sizeSentence } = require("./product-sizes");

const FALLBACK_POLICY = "Contact contact@leatherculture.shop for the current returns and exchange policy before ordering.";
const priceValue = value => { const match = String(value || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/); return match ? Number(match[0]) : 0; };
const amount = value => Number(value || 0).toLocaleString("en-US");
const summary = (text, max = 158) => { const clean = String(text || "").replace(/\s+/g, " ").trim(); return clean.length <= max ? clean : `${clean.slice(0, clean.lastIndexOf(" ", max - 1))}…`; };

// A short headline for the collapsed delivery accordion. Every value is read from the same
// checkout settings the full text uses, so the summary can never promise more than the policy.
// Returns the bare heading when a value is missing, rather than asserting a term we do not hold.
function deliverySummaryText(checkout, returns) {
  const heading = "Delivery & Returns";
  const currency = checkout.currency || "Rs", freeFrom = Number(checkout.freeShippingFrom) || 0;
  // returns is the MerchantReturnPolicy schema node, or null when the policy is unconfirmed or a
  // placeholder. Reading the window from there means the summary can never state a term that the
  // structured data and the policy text do not both already carry.
  const days = Number(returns && returns.merchantReturnDays) || 0;
  const parts = [];
  // "+" and not "over": shippingFor() in shop/commerce-schema.js frees the order at
  // price >= freeFrom, so an order of exactly the threshold ships free. "over" would exclude it.
  if (freeFrom) parts.push(`Free delivery on ${currency} ${amount(freeFrom)}+`);
  // "return requests" and not "returns": the window is the time to ASK. The policy grants a refund
  // only for an undamaged product and the customer pays the return courier, so the summary must not
  // read as a promise that a return is automatic or free.
  if (days) parts.push(`${days}-day return requests`);
  return parts.length ? `${heading} — ${parts.join(" | ")}` : heading;
}
function deliveryText(checkout) {
  const currency = checkout.currency || "Rs", fee = Number(checkout.shippingFee) || 0, freeFrom = Number(checkout.freeShippingFrom) || 0;
  const cost = fee ? `Delivery anywhere in Pakistan costs ${currency} ${amount(fee)}${freeFrom ? `, free on orders of ${currency} ${amount(freeFrom)} or more` : ""}.` : "Delivery anywhere in Pakistan is free.";
  return `${cost} ${checkout.codNote || ""} ${deliveryTimingText(checkout)}`.trim();
}

// Tie visual details to the reviewed image. Keep custom catalogue alt text on future edits.
const jacketNotes = {
  "the-blade": {
    image: "/assets/jackets/the-blade-black-hooded-jacket-front.png",
    previousEnding: "Shop The Blade hooded jacket online from LeatherCulture in Pakistan and check the current size availability before checkout.",
    previousAlt: "The Blade black hooded jacket, front view with a zip fastening and angular chest panels",
    alt: "The Blade black zip-up jacket with a hood, angular chest seams and two side pockets",
    tip: "For a winter commute, try this black zip-up over a knit and check that the hood clears your backpack straps.",
    guide: "leather-jacket-karachi-pakistan", label: "Choosing a jacket for Karachi evenings"
  },
  "the-heritage": {
    image: "/assets/jackets/the-heritage-brown-collared-jacket-front.png",
    previousEnding: "Shop The Heritage collared jacket online from LeatherCulture in Pakistan.",
    previousAlt: "The Heritage chocolate-brown collared jacket, front view with a point collar, centre zip and side pockets",
    alt: "The Heritage chocolate brown jacket with a pointed collar, centre zip and angled pockets",
    tip: "For an office outfit, try the chocolate brown point collar over a pale blue shirt. Check that the shirt collar lies flat when you close the zip.",
    guide: "leather-jacket-with-chinos-pakistan", label: "Brown jackets with stone chinos"
  },
  "the-vibe": {
    image: "/assets/jackets/the-vibe-black-white-contrast-jacket-front.png",
    previousEnding: "Shop The Vibe contrast panel jacket online from LeatherCulture in Pakistan.",
    previousAlt: "The Vibe black-and-white contrast panel jacket, front view with white shoulder and sleeve panels",
    alt: "The Vibe two-tone jacket with white panels running from the shoulders down the black sleeves",
    tip: "The white sleeve panels stand out against the black front. Try a plain tee and dark jeans to keep the two-tone outline in focus.",
    guide: "minimal-street-style", label: "Simple outfits for a contrast jacket"
  },
  "the-nomad": {
    image: "/assets/jackets/the-nomad-olive-stand-collar-jacket-front.png",
    previousEnding: "Shop The Nomad stand collar jacket online from LeatherCulture in Pakistan.",
    previousAlt: "The Nomad olive-green stand collar jacket, front view with snap collar, centre zip and sleeve pocket",
    alt: "The Nomad olive green jacket with a snap stand collar, sleeve pocket and ribbed cuffs",
    tip: "If you wear a scarf in winter, check the snap collar over your usual layers. The olive green works with a cream kurta or dark denim.",
    guide: "leather-jacket-shalwar-kameez-pakistan", label: "Pairing olive with shalwar kameez"
  },
  "the-rune": {
    image: "/assets/jackets/the-rune-black-asymmetric-jacket-front.png",
    previousEnding: "Shop The Rune asymmetric jacket online from LeatherCulture in Pakistan.",
    previousAlt: "The Rune black asymmetric jacket, front view with an asymmetric closure and snap stand collar",
    alt: "The Rune black jacket with a diagonal front panel, snap collar and zipped side pockets",
    tip: "The diagonal overlap frames the asymmetric zip. Compare the asymmetric jacket with a straight zip and check how each sits when you are seated.",
    guide: "how-to-choose-leather-jacket-pakistan", label: "Fit checks for a zip-up jacket"
  },
  "womens-tan-peplum-jacket": {
    image: "/assets/jackets/womens-tan-peplum-jacket-front.webp",
    previousEnding: "Wear it over a fine cream knit with dark denim.",
    previousAlt: "Women's tan peplum jacket with five floral buttons and a stand collar",
    alt: "Saddle tan women’s jacket with a patterned stand collar, five floral buttons and a flared peplum hem",
    tip: "Pair the tan peplum with a cream knit and dark brown trousers. Compare the waist seam with a jacket you can button comfortably while seated.",
    guide: "leather-jacket-size-guide", label: "Measuring a jacket for layering"
  },
};

function renderProductPage(product, settings, req) {
  const site = siteUrl();
  const path = `/shop/${product.slug}`;
  const url = absolute(path, site);
  const checkout = settings.checkout || {};
  const variants = (product.variants || []).filter(v => v.enabled !== false);
  const sizeInfo = sizeAvailability(variants);
  const sizeLineText = sizeSentence(sizeInfo);
  const available = variants.some(v => Number(v.stock) > 0);
  const price = priceValue(product.price);
  const category = (settings.categories || []).find(item => item.enabled !== false && (item.id === product.category || item.slug === product.category));
  const categoryPath = category?.slug ? `/collections/${category.slug}` : "";
  const breadcrumbItems = [["Home", "/"], ["Shop", "/shop"], ...(categoryPath ? [[category.name, categoryPath]] : []), [product.name, path]];
  const categoryBreadcrumb = categoryPath ? ` / <a href="${esc(categoryPath)}">${esc(category.name)}</a>` : "";
  const note = product.category === "leather-jackets" && jacketNotes[product.slug]?.image === product.image ? jacketNotes[product.slug] : null;
  // Only replace the reviewed ending. Keep later CMS copy and search snippets intact.
  const description = note && product.description?.endsWith(note.previousEnding)
    ? product.description.slice(0, -note.previousEnding.length) + note.tip
    : product.description;
  const frontAlt = note && product.alt === note.previousAlt ? note.alt : product.alt || product.name;
  const gallery = [{ image: product.image, alt: frontAlt, label: "Front", width: 1122, height: 1402 }, ...(product.gallery || [])].filter((item, i, list) => item.image && list.findIndex(other => other.image === item.image) === i);
  const galleryHtml = '<div class="product-photo">' + gallery.map((item, i) => '<figure id="product-image-' + i + '" data-gallery-panel ' + (i ? 'hidden' : '') + '><img src="' + esc(displayImage(item.image)) + '" alt="' + esc(item.alt || product.name) + '" width="' + (Number(item.width) || 1122) + '" height="' + (Number(item.height) || 1402) + '" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + ' decoding="async"><figcaption>' + esc(item.label || 'Product view') + '</figcaption></figure>').join('') + '<nav class="product-gallery-nav" aria-label="Product photos">' + gallery.map((item, i) => '<button type="button" data-gallery-target="product-image-' + i + '" aria-controls="product-image-' + i + '" aria-pressed="' + (i === 0) + '">' + esc(item.label || 'View ' + (i + 1)) + '</button>').join('') + '</nav><noscript>' + gallery.slice(1).map(item => '<p><a href="' + esc(displayImage(item.image)) + '">' + esc(item.alt || product.name) + '</a></p>').join('') + '</noscript></div>';
  const related = (settings.products || []).filter(item => item.enabled !== false && item.slug && item.slug !== product.slug && item.image)
    .sort((a, b) => (b.category === product.category) - (a.category === product.category)).slice(0, 4);
  const relatedHtml = related.length ? `<section class="product-related" aria-labelledby="product-related-title"><h2 id="product-related-title">More from the collection</h2><div class="product-related-grid">${related.map(item => `<a href="/shop/${esc(item.slug)}"><img src="${esc(cardImage(item.image))}" alt="${esc(item.alt || item.name)}" width="400" height="500" loading="lazy" decoding="async"><span>${esc(item.name)}</span><small>${esc(item.price)}</small></a>`).join("")}</div></section>` : "";
  const isJacket = product.category === "leather-jackets";
  const sizeGuide = isJacket && (settings.blogPosts || []).find(post => post.slug === "leather-jacket-size-guide" && post.status === "published");
  const womensJacket = isJacket && product.slug.startsWith("womens-");
  const guideSlugs = isJacket ? ["pure-leather-types-pakistan", "leather-jacket-price-pakistan", "leather-jacket-size-guide", "leather-jacket-care-pakistan", ...(womensJacket ? ["womens-jackets-pakistan"] : ["mens-leather-jacket-styles-pakistan", "how-to-wear-leather-jacket-men-pakistan"]), ...(["the-blade", "the-nomad"].includes(product.slug) ? ["hooded-vs-stand-collar-jacket-pakistan"] : [])] : ["original-leather-bags-pakistan", "pure-leather-types-pakistan", ...(["cognac-top-handle-satchel", "cognac-zip-shoulder-bag"].includes(product.slug) ? ["how-to-measure-handbag-size-pakistan", "top-handle-vs-shoulder-bag-pakistan"] : [])];
  if (note && !guideSlugs.includes(note.guide)) guideSlugs.push(note.guide);
  const guides = guideSlugs.map(slug => (settings.blogPosts || []).find(post => post.slug === slug && post.status === "published")).filter(Boolean);
  const guidesHtml = guides.length ? `<nav class="product-guides" aria-labelledby="product-guides-title"><h2 id="product-guides-title">Before you choose your ${isJacket ? "jacket" : "bag"}</h2><ul>${guides.map(post => `<li><a href="/blog/${esc(post.slug)}">${esc(post.slug === note?.guide ? note.label : post.title)}</a></li>`).join("")}</ul></nav>` : "";
  const reviewsHtml = `<section id="product-reviews" class="product-reviews" aria-label="Customer reviews">${productReviews.render(settings.productReviews, product.slug)}</section>`;
  const returns = returnPolicy(checkout, site);
  const sku = variants.find(v => v.sku)?.sku;
  // Colour and size are stated only when every option shares them (variant names read "Black / L").
  const shared = values => values.length && values.every(value => value && value === values[0]) ? values[0] : "";
  const color = shared(variants.map(v => {
    const parts = String(v.name || "").split("/").map(part => part.trim());
    // Strip only a known size suffix, preserving contrast colours such as Black / White.
    if (parts.length > 1 && v.size && parts.at(-1) === String(v.size).trim()) parts.pop();
    const label = parts.join(" / ");
    return /^default$/i.test(label) ? "" : label;
  }));
  const size = shared(variants.map(v => String(v.size || "").trim()));
  const genders = { men: "male", "mens-wear": "male", women: "female", "womens-wear": "female" };
  const gender = womensJacket ? "female" : [category?.id, category?.slug, product.category].map(key => genders[String(key || "").toLowerCase()]).find(Boolean);
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Product", "@id": `${url}#product`, name: product.name, description, url,
        image: gallery.map(item => absolute(displayImage(item.image), site)),
        ...(sku ? { sku } : {}),
        brand: { "@type": "Brand", name: brandName(settings) },
        ...(category ? { category: category.name } : {}),
        ...(product.material ? { material: product.material } : {}),
        ...(color ? { color } : {}),
        ...(size ? { size } : {}),
        ...(gender ? { audience: { "@type": "PeopleAudience", suggestedGender: gender } } : {}),
        ...productReviews.markup(settings.productReviews, product.slug),
        offers: { "@type": "Offer", url, price: String(price), priceCurrency: "PKR",
          availability: `https://schema.org/${available ? "InStock" : "OutOfStock"}`,
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@id": `${site}/#organization` },
          shippingDetails: shippingDetails(price, checkout),
          ...(returns ? { hasMerchantReturnPolicy: returns } : {}) } },
      breadcrumbs(breadcrumbItems, site),
      organization(settings, site)
    ]
  };
  const head = headTags({
    settings, path, type: "product", keywords: product.keywords,
    title: product.metaTitle || `${product.name} | ${brandName(settings)} Pakistan`,
    description: product.metaDescription || summary(product.description),
    image: shareImage(product.image), imageAlt: product.alt || product.name
  });
  const page = `<!doctype html><html lang="en-PK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<meta property="product:price:amount" content="${price}"><meta property="product:price:currency" content="PKR"><link rel="stylesheet" href="/store.css?v=seo-1"><link rel="stylesheet" href="/account/nav.css?v=2"><link rel="stylesheet" href="/shop/product-page.css?v=seo-2"><script type="application/ld+json">${jsonLd(schema)}</script></head>
  <body>${siteHeader(settings)}
  <main class="product-page"><nav class="product-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/shop">Shop</a> / <span aria-current="page">${esc(product.name)}</span></nav><div class="product-layout">${galleryHtml}<section class="product-info"><p class="product-eyebrow">THE LEATHERCULTURE COLLECTION / PAKISTAN</p><h1>${esc(product.name)}</h1><p class="product-price">${esc(product.price)}</p><p class="product-description">${esc(description)}</p><label for="product-variant">${isJacket ? "Colour / size" : "Option"}</label><select id="product-variant">${variants.map(v => `<option value="${esc(v.id)}" ${Number(v.stock) > 0 ? "" : "disabled"}>${esc(v.name)}${Number(v.stock) > 0 ? "" : " — Sold out"}</option>`).join("")}</select>${sizeLineText ? `<p id="product-size" class="muted" data-size-state="${esc(sizeInfo.state)}">${esc(sizeLineText)}</p>` : ""}<p id="product-stock" class="muted"></p><button id="product-add" class="btn" type="button" ${available ? "" : "disabled"}>${available ? "Add to cart" : "Sold out"}</button><p id="product-message" role="status"></p><p class="product-payment">Cash on delivery across Pakistan</p>${product.material ? `<details><summary>Material</summary><p>${esc(product.material)}</p></details>` : ""}${product.care ? `<details><summary>Care</summary><p>${esc(product.care)}</p></details>` : ""}<details><summary>${esc(deliverySummaryText(checkout, returns))}</summary><p>${esc(deliveryText(checkout))}</p><p>${esc(String(checkout.returnsPolicy || "").trim() || FALLBACK_POLICY)}</p></details><a class="product-help" href="/contact">${product.slug === "cognac-top-handle-satchel" ? "Ask about the opening width and handle drop" : `Need help with ${isJacket ? "sizing" : "this bag"} in Pakistan?`}</a>${sizeGuide ? ` <a class="product-help" href="/blog/${esc(sizeGuide.slug)}">Read the leather jacket size guide</a>` : ""}</section></div>${guidesHtml}${reviewsHtml}${relatedHtml}</main>${siteFooter(settings)}<script id="lc-product-data" type="application/json">${jsonLd({ product: publicProduct(product), checkout: publicCheckout(checkout) })}</script><script src="/site-config.js"></script><script src="/analytics.js?v=ga4-1"></script><script src="/cart.js?v=cart-6"></script><script src="/shop/product-reviews.js?v=1"></script><script src="/shop/product-page.js?v=sizes-1"></script></body></html>`;
  return page.replace(
    '<a href="/shop">Shop</a> / <span aria-current="page">',
    `<a href="/shop">Shop</a>${categoryBreadcrumb} / <span aria-current="page">`
  );
}
module.exports = { renderProductPage, shippingFor };
