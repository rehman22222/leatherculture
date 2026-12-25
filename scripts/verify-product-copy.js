"use strict";
// Offline guard for product-page delivery copy and size claims in search metadata.
// The collapsed delivery accordion must never state a term the policy and structured data
// do not both carry, and no snippet may claim sizes the catalogue does not list.
// Run with: node scripts/verify-product-copy.js
const fs = require("path") && require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "lib", "product-renderer.js"), "utf8");
const amount = n => Number(n).toLocaleString("en-US");

const block = src.match(/function deliverySummaryText[\s\S]*?\n}/);
if (!block) { console.log("FAIL  deliverySummaryText not found in lib/product-renderer.js"); process.exit(1); }
const summary = new Function("amount", "return " + block[0])(amount);

let failures = 0;
const check = (name, got, want) => {
  if (got === want) console.log(`ok    ${name.padEnd(38)} ${JSON.stringify(got)}`);
  else { failures++; console.log(`FAIL  ${name}\n        expected ${JSON.stringify(want)}\n        got      ${JSON.stringify(got)}`); }
};

const HEAD = "Delivery & returns in Pakistan";
check("confirmed window + free threshold", summary({ currency: "Rs", freeShippingFrom: 10000 }, { merchantReturnDays: 7 }), `${HEAD} — free over Rs 10,000, 7-day returns`);
check("no return policy (null)",           summary({ currency: "Rs", freeShippingFrom: 10000 }, null), `${HEAD} — free over Rs 10,000`);
check("no free-shipping threshold",        summary({ currency: "Rs", freeShippingFrom: 0 }, { merchantReturnDays: 7 }), `${HEAD} — 7-day returns`);
check("neither known",                     summary({ currency: "Rs" }, null), HEAD);
check("unlimited window carries no days",  summary({ currency: "Rs", freeShippingFrom: 10000 }, { returnPolicyCategory: "x" }), `${HEAD} — free over Rs 10,000`);
check("values follow settings, not code",  summary({ currency: "Rs", freeShippingFrom: 5000 }, { merchantReturnDays: 14 }), `${HEAD} — free over Rs 5,000, 14-day returns`);

// The accordion heading must describe what the body actually contains.
if (/Delivery &amp; exchanges|Delivery & exchanges/.test(src)) { failures++; console.log("FAIL  lib/product-renderer.js still labels the accordion \"exchanges\" while the body states a refund policy"); }
else console.log("ok    accordion heading matches the policy it contains");

// No hardcoded return window or threshold anywhere in the summary path.
if (/7-day returns"|free over Rs 10,000"/.test(block[0])) { failures++; console.log("FAIL  deliverySummaryText hardcodes a policy value"); }
else console.log("ok    no policy value hardcoded in the summary");

// Product search snippets must not claim plural sizes while the catalogue lists one per product.
const { productSearchMetadata } = require("../lib/search-console-seo");
for (const [slug, [title, description]] of Object.entries(productSearchMetadata)) {
  const text = `${title} ${description}`;
  const choice = /available sizes|choose your size|select your size|pick your size/i.exec(text);
  if (choice) { failures++; console.log(`FAIL  productSearchMetadata.${slug} claims a size choice: "${choice[0]}"`); }
  // Static snippets cannot track the catalogue, so they must not name a specific size or price:
  // either would go silently stale the moment a variant or price changes.
  const literal = /\b(?:size|sizes)\s+(?:XX?S|S|M|L|XX?L|[0-9]{1,2})\b|Rs\s?[0-9]/i.exec(text);
  if (literal) { failures++; console.log(`FAIL  productSearchMetadata.${slug} hardcodes a volatile value: "${literal[0]}" - it will go stale when the catalogue changes`); }
}
console.log(`ok    ${Object.keys(productSearchMetadata).length} product snippets make no size-choice claim`);

// The seed catalogue must not promise a size choice either.
const seed = fs.readFileSync(path.join(root, "lib", "jacket-collection.js"), "utf8");
const seedBad = /choose your size|select your size|available sizes/i.exec(seed);
if (seedBad) { failures++; console.log(`FAIL  lib/jacket-collection.js claims a size choice: "${seedBad[0]}"`); }
else console.log("ok    seed catalogue makes no size-choice claim");

console.log(`\n${failures ? failures + " FAILURE(S)" : "all checks passed"}`);
process.exit(failures ? 1 : 0);
