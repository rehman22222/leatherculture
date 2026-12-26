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
  const gallery = [{ image: product.image, alt: product.alt || product.name, label: "Front", width: 1122, height: 1402 }, ...(product.gallery || [])].filter((item, i, list) => item.image && list.findIndex(other => other.image === item.image) === i);
  const galleryHtml = '<div class="product-photo">' + gallery.map((item, i) => '<figure id="product-image-' + i + '" data-gallery-panel ' + (i ? 'hidden' : '') + '><img src="' + esc(displayImage(item.image)) + '" alt="' + esc(item.alt || product.name) + '" width="' + (Number(item.width) || 1122) + '" height="' + (Number(item.height) || 1402) + '" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + ' decoding="async"><figcaption>' + esc(item.label || 'Product view') + '</figcaption></figure>').join('') + '<nav class="product-gallery-nav" aria-label="Product photos">' + gallery.map((item, i) => '<button type="button" data-gallery-target="product-image-' + i + '" aria-controls="product-image-' + i + '" aria-pressed="' + (i === 0) + '">' + esc(item.label || 'View ' + (i + 1)) + '</button>').join('') + '</nav><noscript>' + gallery.slice(1).map(item => '<p><a href="' + esc(displayImage(item.image)) + '">' + esc(item.alt || product.name) + '</a></p>').join('') + '</noscript></div>';
  const related = (settings.products || []).filter(item => item.enabled !== false && item.slug && item.slug !== product.slug && item.image)
    .sort((a, b) => (b.category === product.category) - (a.category === product.category)).slice(0, 4);
  const relatedHtml = related.length ? `<section class="product-related" aria-labelledby="product-related-title"><h2 id="product-related-title">More from the collection</h2><div class="product-related-grid">${related.map(item => `<a href="/shop/${esc(item.slug)}"><img src="${esc(cardImage(item.image))}" alt="${esc(item.alt || item.name)}" width="400" height="500" loading="lazy" decoding="async"><span>${esc(item.name)}</span><small>${esc(item.price)}</small></a>`).join("")}</div></section>` : "";
  const isJacket = product.category === "leather-jackets";
  const sizeGuide = isJacket && (settings.blogPosts || []).find(post => post.slug === "leather-jacket-size-guide" && post.status === "published");
  const womensJacket = isJacket && product.slug.startsWith("womens-");
  const guideSlugs = isJacket ? ["pure-leather-types-pakistan", "leather-jacket-price-pakistan", "leather-jacket-size-guide", "leather-jacket-care-pakistan", ...(womensJacket ? ["womens-jackets-pakistan"] : ["mens-leather-jacket-styles-pakistan", "how-to-wear-leather-jacket-men-pakistan"]), ...(["the-blade", "the-nomad"].includes(product.slug) ? ["hooded-vs-stand-collar-jacket-pakistan"] : [])] : ["original-leather-bags-pakistan", "pure-leather-types-pakistan", ...(["cognac-top-handle-satchel", "cognac-zip-shoulder-bag"].includes(product.slug) ? ["how-to-measure-handbag-size-pakistan", "top-handle-vs-shoulder-bag-pakistan"] : [])];
  const guides = guideSlugs.map(slug => (settings.blogPosts || []).find(post => post.slug === slug && post.status === "published")).filter(Boolean);
  const guidesHtml = guides.length ? `<nav class="product-guides" aria-labelledby="product-guides-title"><h2 id="product-guides-title">Before you choose your ${isJacket ? "jacket" : "bag"}</h2><ul>${guides.map(post => `<li><a href="/blog/${esc(post.slug)}">${esc(post.title)}</a></li>`).join("")}</ul></nav>` : "";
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
      { "@type": "Product", "@id": `${url}#product`, name: product.name, description: product.description, url,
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
  <main class="product-page"><nav class="product-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/shop">Shop</a> / <span aria-current="page">${esc(product.name)}</span></nav><div class="product-layout">${galleryHtml}<section class="product-info"><p class="product-eyebrow">THE LEATHERCULTURE COLLECTION / PAKISTAN</p><h1>${esc(product.name)}</h1><p class="product-price">${esc(product.price)}</p><p class="product-description">${esc(product.description)}</p><label for="product-variant">${isJacket ? "Colour / size" : "Option"}</label><select id="product-variant">${variants.map(v => `<option value="${esc(v.id)}" ${Number(v.stock) > 0 ? "" : "disabled"}>${esc(v.name)}${Number(v.stock) > 0 ? "" : " — Sold out"}</option>`).join("")}</select>${sizeLineText ? `<p id="product-size" class="muted" data-size-state="${esc(sizeInfo.state)}">${esc(sizeLineText)}</p>` : ""}<p id="product-stock" class="muted"></p><button id="product-add" class="btn" type="button" ${available ? "" : "disabled"}>${available ? "Add to cart" : "Sold out"}</button><p id="product-message" role="status"></p><p class="product-payment">Cash on delivery across Pakistan</p>${product.material ? `<details><summary>Material</summary><p>${esc(product.material)}</p></details>` : ""}${product.care ? `<details><summary>Care</summary><p>${esc(product.care)}</p></details>` : ""}<details><summary>${esc(deliverySummaryText(checkout, returns))}</summary><p>${esc(deliveryText(checkout))}</p><p>${esc(String(checkout.returnsPolicy || "").trim() || FALLBACK_POLICY)}</p></details><a class="product-help" href="/contact">${product.slug === "cognac-top-handle-satchel" ? "Ask about the opening width and handle drop" : `Need help with ${isJacket ? "sizing" : "this bag"} in Pakistan?`}</a>${sizeGuide ? ` <a class="product-help" href="/blog/${esc(sizeGuide.slug)}">Read the leather jacket size guide</a>` : ""}</section></div>${guidesHtml}${reviewsHtml}${relatedHtml}</main>${siteFooter(settings)}<script id="lc-product-data" type="application/json">${jsonLd({ product: publicProduct(product), checkout: publicCheckout(checkout) })}</script><script src="/site-config.js"></script><script src="/analytics.js?v=ga4-1"></script><script src="/cart.js?v=cart-6"></script><script src="/shop/product-reviews.js?v=1"></script><script src="/shop/product-page.js?v=sizes-1"></script></body></html>`;
  return page.replace(
    '<a href="/shop">Shop</a> / <span aria-current="page">',
    `<a href="/shop">Shop</a>${categoryBreadcrumb} / <span aria-current="page">`
  );
}
module.exports = { renderProductPage, shippingFor };
