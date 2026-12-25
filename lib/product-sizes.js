"use strict";

// Size availability is derived only from catalogue variant data. Nothing here invents a size,
// creates stock, or asserts availability for a product whose variants carry no size at all.
// shop/product-page.js repeats this logic on the client so the server HTML and the hydrated
// page always say the same thing; scripts/verify-product-sizes.js asserts the two agree.

const ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];

function rank(size) {
  const i = ORDER.indexOf(String(size).toUpperCase());
  return i < 0 ? ORDER.length : i;
}

function sortSizes(sizes) {
  return sizes.slice().sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b)));
}

// Returns null when the product has no sized variants (bags), so callers render nothing
// rather than making a claim about a size that the catalogue does not list.
function sizeAvailability(variants) {
  const enabled = (variants || []).filter(v => v && v.enabled !== false);
  const sized = enabled.filter(v => String(v.size || "").trim());
  if (!sized.length) return null;
  const unique = list => sortSizes([...new Set(list.map(v => String(v.size).trim()))]);
  const inStock = unique(sized.filter(v => Number(v.stock) > 0));
  const listed = unique(sized);
  if (!inStock.length) return { state: "soldout", sizes: listed };
  return { state: inStock.length === 1 ? "single" : "multiple", sizes: inStock, listed };
}

function sizeSentence(info) {
  if (!info) return "";
  if (info.state === "soldout") {
    return `Currently sold out. Listed ${info.sizes.length === 1 ? "size" : "sizes"}: ${info.sizes.join(", ")}`;
  }
  if (info.state === "single") return `Available size: ${info.sizes[0]}`;
  return `Available sizes: ${info.sizes.join(", ")}`;
}

// Convenience for callers that only need the finished line.
function sizeLine(variants) {
  return sizeSentence(sizeAvailability(variants));
}

module.exports = { sizeAvailability, sizeSentence, sizeLine, sortSizes };
