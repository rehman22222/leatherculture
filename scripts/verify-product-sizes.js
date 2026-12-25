"use strict";
// Offline guard for the product-page size statement.
// Asserts that lib/product-sizes.js and the copy of that logic inside shop/product-page.js
// agree on every fixture, that no size is hardcoded, and that no claim is made for an
// unsized product. Run with: node scripts/verify-product-sizes.js
const fs = require("fs");
const path = require("path");
const { sizeAvailability, sizeSentence, sizeLine } = require("../lib/product-sizes");

const FIXTURES = [
  { name: "single size in stock", variants: [{ id: "a", name: "Black / L", size: "L", stock: 5, enabled: true }], expect: "Available size: L" },
  { name: "multiple sizes in stock", variants: [{ id: "a", size: "M", stock: 3 }, { id: "b", size: "L", stock: 1 }, { id: "c", size: "XL", stock: 2 }], expect: "Available sizes: M, L, XL" },
  { name: "multiple listed, one in stock", variants: [{ id: "a", size: "M", stock: 0 }, { id: "b", size: "L", stock: 4 }], expect: "Available size: L" },
  { name: "all sizes sold out", variants: [{ id: "a", size: "M", stock: 0 }, { id: "b", size: "L", stock: 0 }], expect: "Currently sold out. Listed sizes: M, L" },
  { name: "one size sold out", variants: [{ id: "a", size: "L", stock: 0 }], expect: "Currently sold out. Listed size: L" },
  { name: "unsized bag", variants: [{ id: "cognac", name: "Cognac", stock: 20 }], expect: "" },
  { name: "disabled variant ignored", variants: [{ id: "a", size: "S", stock: 9, enabled: false }, { id: "b", size: "L", stock: 2 }], expect: "Available size: L" },
  { name: "no variants", variants: [], expect: "" },
  { name: "missing variants", variants: undefined, expect: "" },
  { name: "sizes out of catalogue order", variants: [{ id: "a", size: "XL", stock: 1 }, { id: "b", size: "S", stock: 1 }, { id: "c", size: "M", stock: 1 }], expect: "Available sizes: S, M, XL" },
  { name: "non-standard size token", variants: [{ id: "a", size: "Free", stock: 1 }], expect: "Available size: Free" },
  { name: "duplicate size across colours", variants: [{ id: "a", size: "L", stock: 1 }, { id: "b", size: "L", stock: 2 }], expect: "Available size: L" },
  { name: "blank size string", variants: [{ id: "a", size: "   ", stock: 4 }], expect: "" },
  { name: "stock as string", variants: [{ id: "a", size: "L", stock: "3" }], expect: "Available size: L" },
  { name: "negative stock treated as none", variants: [{ id: "a", size: "L", stock: -1 }], expect: "Currently sold out. Listed size: L" },
];

// Re-create the client-side copy by evaluating the functions lifted out of product-page.js,
// so a future edit to one side and not the other fails here.
function clientSizeLine(variants) {
  const src = fs.readFileSync(path.join(__dirname, "..", "shop", "product-page.js"), "utf8");
  const start = src.indexOf("/* lc:size-block:start */");
  const end = src.indexOf("/* lc:size-block:end */");
  if (start < 0 || end < 0) throw new Error("could not locate the lc:size-block markers in shop/product-page.js");
  const block = src.slice(start, end);
  const fn = new Function("variants", block + "\n return sizeLine();");
  return fn((variants || []).filter(v => v && v.enabled !== false));
}

let failures = 0;
for (const f of FIXTURES) {
  const server = sizeLine(f.variants);
  const client = clientSizeLine(f.variants);
  const ok = server === f.expect && client === f.expect;
  if (!ok) { failures++; console.log(`FAIL  ${f.name}\n        expected ${JSON.stringify(f.expect)}\n        server   ${JSON.stringify(server)}\n        client   ${JSON.stringify(client)}`); }
  else console.log(`ok    ${f.name.padEnd(32)} ${JSON.stringify(server)}`);
}

// Nothing may hardcode a size letter as an availability claim.
for (const file of ["lib/product-sizes.js", "lib/product-renderer.js", "shop/product-page.js"]) {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  if (/Available sizes?:\s*[A-Z]/.test(src)) { failures++; console.log(`FAIL  ${file} hardcodes a size in an availability claim`); }
}
// The seed catalogue must not promise a size choice.
const seed = fs.readFileSync(path.join(__dirname, "..", "lib", "jacket-collection.js"), "utf8");
if (/choose your available size|select your size|pick your size/i.test(seed)) {
  failures++; console.log("FAIL  lib/jacket-collection.js still promises a size choice");
} else console.log("ok    seed catalogue makes no size-choice promise");

// state is reported, never invented
const info = sizeAvailability([{ id: "a", size: "L", stock: 0 }]);
if (info.state !== "soldout" || sizeSentence(null) !== "") { failures++; console.log("FAIL  state handling"); }
else console.log("ok    sold-out state and null-safe sentence");

console.log(`\n${failures ? failures + " FAILURE(S)" : "all checks passed"} (${FIXTURES.length} fixtures)`);
process.exit(failures ? 1 : 0);
