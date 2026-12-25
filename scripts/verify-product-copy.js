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

const HEAD = "Delivery & Returns";
check("confirmed window + free threshold", summary({ currency: "Rs", freeShippingFrom: 10000 }, { merchantReturnDays: 7 }), `${HEAD} — Free delivery on Rs 10,000+ | 7-day return requests`);
check("no return policy (null)",           summary({ currency: "Rs", freeShippingFrom: 10000 }, null), `${HEAD} — Free delivery on Rs 10,000+`);
check("no free-shipping threshold",        summary({ currency: "Rs", freeShippingFrom: 0 }, { merchantReturnDays: 7 }), `${HEAD} — 7-day return requests`);
check("neither known",                     summary({ currency: "Rs" }, null), HEAD);
check("unlimited window carries no days",  summary({ currency: "Rs", freeShippingFrom: 10000 }, { returnPolicyCategory: "x" }), `${HEAD} — Free delivery on Rs 10,000+`);
check("values follow settings, not code",  summary({ currency: "Rs", freeShippingFrom: 5000 }, { merchantReturnDays: 14 }), `${HEAD} — Free delivery on Rs 5,000+ | 14-day return requests`);

// The accordion heading must describe what the body actually contains.
if (/Delivery &amp; exchanges|Delivery & exchanges/.test(src)) { failures++; console.log("FAIL  lib/product-renderer.js still labels the accordion \"exchanges\" while the body states a refund policy"); }
else console.log("ok    accordion heading matches the policy it contains");

// The threshold is inclusive in shippingFor() (price >= freeFrom), so the summary may not say
// "over", which reads as strictly greater and excludes an order of exactly the threshold.
const inclusive = summary({ currency: "Rs", freeShippingFrom: 10000 }, { merchantReturnDays: 7 });
if (/\bover\b/i.test(inclusive)) { failures++; console.log(`FAIL  summary says "over" for an inclusive threshold: ${JSON.stringify(inclusive)}`); }
else console.log("ok    inclusive threshold is not described as \"over\"");

// The window is the time to ASK for a return. The policy requires an undamaged product and the
// customer pays the return courier, so the summary must not read as a free or automatic return.
if (/\b(free returns|free return|refund guaranteed|automatic refund)\b/i.test(inclusive)) {
  failures++; console.log(`FAIL  summary advertises a free or automatic return: ${JSON.stringify(inclusive)}`);
} else console.log("ok    summary promises neither free nor automatic returns");
if (!/return requests/.test(inclusive)) { failures++; console.log(`FAIL  summary does not frame the window as a request period: ${JSON.stringify(inclusive)}`); }
else console.log("ok    window is framed as a request period");

// No hardcoded return window or threshold anywhere in the summary path.
if (/7-day return requests"|Rs 10,000\+"/.test(block[0])) { failures++; console.log("FAIL  deliverySummaryText hardcodes a policy value"); }
else console.log("ok    no policy value hardcoded in the summary");

// The free-delivery threshold is inclusive at exactly the threshold. Assert the real function,
// not a restatement of it, at the three boundary amounts the release brief names.
const { shippingFor } = require("../shop/commerce-schema");
const CHECKOUT = { shippingFee: 250, freeShippingFrom: 10000 };
for (const [price, want] of [[9999, 250], [10000, 0], [10001, 0]]) {
  const got = shippingFor(price, CHECKOUT);
  if (got === want) console.log(`ok    shipping at Rs ${String(price).padEnd(6)} = Rs ${got}`);
  else { failures++; console.log(`FAIL  shipping at Rs ${price}: expected Rs ${want}, got Rs ${got}`); }
}

// No customer-facing label may name an exchange over a body that is the refund policy. The
// authoritative policy (checkout.returnsPolicy, merchantReturns.fees = "customer") grants a refund
// request only, so "exchanges" as a heading misstates the remedy. These are the places that bind a
// label directly to that policy text.
const labelBindings = [
  ["scripts/build-storefront.js", /replacements\.set\("Easy Returns",\s*"([^"]+)"\)/],
  ["scripts/build-storefront.js", /\["([^"]+)",\s*String\(checkout\.returnsPolicy/],
  ["lib/policy-pages.js",         /<h2 id="returns">([^<]+)<\/h2>/]
];
for (const [file, re] of labelBindings) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const m = re.exec(text);
  if (!m) { failures++; console.log(`FAIL  ${file}: policy label binding not found - the guard needs updating`); continue; }
  if (/exchange/i.test(m[1])) { failures++; console.log(`FAIL  ${file} labels the refund policy "${m[1]}"`); }
  else console.log(`ok    ${file.padEnd(30)} policy label = ${JSON.stringify(m[1])}`);
}

// Order emails may offer help, but not a remedy the policy does not grant.
const emails = fs.readFileSync(path.join(root, "lib", "email-templates.js"), "utf8");
const promise = /(?:sort out|arrange|send)\s+(?:an?\s+)?(?:exchange|replacement)/i.exec(emails);
if (promise) { failures++; console.log(`FAIL  lib/email-templates.js promises "${promise[0]}", which checkout.returnsPolicy does not grant`); }
else console.log("ok    order emails promise no exchange or replacement");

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
