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

const omit = (source, keys) => {
  if (!source || typeof source !== 'object') return source;
  const result = {};
  for (const key of Object.keys(source)) if (!keys.includes(key)) result[key] = source[key];
  return result;
};

const publicProduct = product => omit(product, INTERNAL_PRODUCT_FIELDS);
const publicCheckout = checkout => omit(checkout, INTERNAL_CHECKOUT_FIELDS);

const publicProducts = products => (Array.isArray(products) ? products.map(publicProduct) : products);

// Whole-settings sanitiser for public callers.
function publicSettingsPayload(settings) {
  if (!settings || typeof settings !== 'object') return settings;
  const result = { ...settings };
  if (Array.isArray(result.products)) result.products = publicProducts(result.products);
  if (result.checkout) result.checkout = publicCheckout(result.checkout);
  return result;
}

module.exports = {
  INTERNAL_PRODUCT_FIELDS,
  INTERNAL_CHECKOUT_FIELDS,
  publicProduct,
  publicProducts,
  publicCheckout,
  publicSettingsPayload
};
