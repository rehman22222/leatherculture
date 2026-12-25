'use strict';

// Reviewed public search snippets. Never change catalogue facts, admin records or URL paths.
// Applied to the normalized build snapshot, not the database.
const pageSearchMetadata = {
  "/shop": {
    "metaTitle": "Shop LeatherCulture Jackets | Online Store Pakistan",
    "metaDescription": "Explore current LeatherCulture jacket designs, compare prices and available sizes, and visit product pages for photos and ordering details in Pakistan.",
    "keywords": "LeatherCulture shop, LeatherCulture jackets, online jacket shopping Pakistan"
  },
  "/blog": {
    "metaTitle": "Leather Buying Guides for Pakistan | LeatherCulture Journal",
    "metaDescription": "Read practical Pakistan-focused guides on leather jackets, original leather, sizing, prices, care and ordering online from LeatherCulture.",
    "keywords": "leather buying guide Pakistan, original leather Pakistan, leather jacket care Pakistan, leather jacket price Pakistan, leather jacket size guide"
  }
};

const productSearchMetadata = {
  "the-blade": [
    "Black Hooded Jacket – The Blade | LeatherCulture",
    "Explore The Blade black hooded jacket. Compare photos, current price and sizing before ordering online in Pakistan."
  ],
  "the-heritage": [
    "The Heritage | Brown Collared Jacket in Pakistan",
    "Explore The Heritage chocolate-brown point collar and centre zip. View every angle, check sizing and see the current price at LeatherCulture."
  ],
  "the-vibe": [
    "The Vibe | Black & White Contrast Panel Jacket",
    "Explore The Vibe's black-and-white shoulder and sleeve panels. Compare photos, current price and sizing at LeatherCulture in Pakistan."
  ],
  // CTR experiment, Phase 4.3, 2026-12-26. Keyword-led title, concrete verified facts in the
  // description. The Heritage below is deliberately left unchanged as the comparison page.
  // Read at 28 days against that control; see Phase43-Conversion/Reports/C-Nomad-Experiment.md
  "the-nomad": [
    "Olive Green Stand Collar Jacket in Pakistan | The Nomad",
    "Shop The Nomad olive green stand collar jacket with a front zip, sleeve pocket and ribbed cuffs. Check size availability and delivery options in Pakistan."
  ],
  "the-rune": [
    "The Rune | Black Asymmetric Jacket in Pakistan",
    "Discover The Rune's black asymmetrical zip, stand collar and clean panel design. View detail photos, current price and sizing at LeatherCulture."
  ]
};

const collectionSearchMetadata = {
  "metaTitle": "Men's Leather Jackets in Pakistan | LeatherCulture",
  "metaDescription": "Shop men's leather jackets in Pakistan. Compare black, brown and olive jacket designs by collar, closure, current price and available size."
};

const blogSearchMetadata = {
  "how-to-choose-leather-jacket-pakistan": {
    "metaTitle": [
      "How to Choose a Leather Jacket in Pakistan | LeatherCulture",
      "How to Choose a Leather Jacket in Pakistan: Fit & Buying Checks"
    ],
    "metaDescription": [
      "Leather grades, hides, jacket styles, fit, Pakistan’s winters and six quality checks: a complete guide to choosing a leather jacket that lasts.",
      "Compare jacket styles, fit and practical quality checks before ordering online in Pakistan. Learn what material and sizing information to ask for."
    ]
  },
  "how-to-wear-leather-jacket-men-pakistan": {
    "metaTitle": [
      "How to Wear a Leather Jacket: Men’s Outfits | LeatherCulture",
      "How to Wear a Leather Jacket: Men's Outfit Ideas in Pakistan"
    ],
    "metaDescription": [
      "Leather jacket outfit ideas for men in Pakistan: what to wear for university, office, dinners, dholki and trips north, plus winter layering and shoes.",
      "Explore men's jacket outfits for university, office, dinners and winter layering in Pakistan. Compare black, brown and olive styling ideas."
    ]
  }
};

function jacketCollectionAvailable(settings) {
  return (settings.categories || []).some(category => category.slug === "leather-jackets" && category.enabled !== false && category.indexable !== false && (settings.products || []).some(product => product.enabled !== false && product.category === category.id));
}

function applySearchConsoleMetadata(settings) {
  return {
    ...settings,
    pages: (settings.pages || []).map(page => Object.hasOwn(pageSearchMetadata, page.path) ? { ...page, ...pageSearchMetadata[page.path] } : page),
    products: (settings.products || []).map(product => {
      const seo = Object.hasOwn(productSearchMetadata, product.slug) ? productSearchMetadata[product.slug] : null;
      return seo ? { ...product, metaTitle: seo[0], metaDescription: seo[1] } : product;
    }),
    categories: (settings.categories || []).map(category => category.slug === "leather-jackets" && jacketCollectionAvailable(settings) ? { ...category, ...collectionSearchMetadata } : category)
  };
}

function applyBlogSearchMetadata(post) {
  const changes = Object.hasOwn(blogSearchMetadata, post.slug) ? blogSearchMetadata[post.slug] : null;
  if (!changes) return post;
  const result = { ...post };
  for (const [field, [previous, replacement]] of Object.entries(changes)) {
    if (result[field] === previous) result[field] = replacement;
  }
  return result;
}

function preferJacketCollection(body, post, settings) {
  const anchors = {
    "how-to-choose-leather-jacket-pakistan": ["the LeatherCulture collection", "the LeatherCulture jacket collection"],
    "how-to-wear-leather-jacket-men-pakistan": ["the LeatherCulture collection", "the LeatherCulture jacket collection"],
    "leather-jacket-karachi-pakistan": ["jacket collection", "jacket collection"],
    "leather-jacket-manufacturing-pakistan": ["current LeatherCulture collection", "current LeatherCulture collection"],
    "leather-jacket-workshop-pakistan": ["current LeatherCulture collection", "current LeatherCulture collection"],
    "leather-jacket-repair-pakistan": ["current LeatherCulture collection", "current LeatherCulture collection"],
    "leather-jacket-shalwar-kameez-pakistan": ["LeatherCulture's jacket collection", "LeatherCulture's jacket collection"]
  };
  if (!Object.hasOwn(anchors, post.slug) || !jacketCollectionAvailable(settings)) return body;
  if (body.includes('href="/collections/leather-jackets"')) return body;
  const [original, replacement] = anchors[post.slug];
  return body.replace(`<a href="/shop">${original}</a>`, `<a href="/collections/leather-jackets">${replacement}</a>`);
}

const expectedSeo = function(pathname) {
  if (Object.hasOwn(pageSearchMetadata, pathname)) return pageSearchMetadata[pathname];
  if (pathname === "/collections/leather-jackets") return collectionSearchMetadata;
  const slug=pathname.startsWith("/shop/") ? pathname.slice(6) : "";
  const product=Object.hasOwn(productSearchMetadata,slug)?productSearchMetadata[slug]:null;
  return product ? { metaTitle: product[0], metaDescription: product[1] } : null;
};

module.exports = { pageSearchMetadata, productSearchMetadata, collectionSearchMetadata, applySearchConsoleMetadata, applyBlogSearchMetadata, preferJacketCollection, expectedSeo };
