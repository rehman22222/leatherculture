"use strict";
// Offline guard for the GA4 ecommerce layer. Loads analytics.js into a stub window,
// exercises every event, and asserts shape, currency, deduplication, privacy and the
// production-off default. Sends nothing anywhere. Run: node scripts/verify-analytics-events.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "analytics.js"), "utf8");

function makeWindow(opts = {}) {
  const store = new Map();
  const win = {
    location: { pathname: opts.pathname || "/shop/the-blade" },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    gtagCalls: []
  };
  win.LCMeasurement = { active: () => true, catalogue: [LINE, LINE2].map(l => ({
    slug: l.slug, name: l.name, category: l.category, price: l.unitPrice, variants: [{id:l.variantId,name:l.variantName}]
  })) };
  if (opts.debug) win.LC_ANALYTICS_DEBUG = true;
  if (opts.live) win.LC_ANALYTICS_ECOMMERCE = true;
  if (opts.gtag !== false) win.LCMeasurement.gtag = (...args) => win.gtagCalls.push(args);
  const ctx = vm.createContext({ window: win, document: undefined, console });
  vm.runInContext(SRC, ctx);
  return win;
}

const LINE = { slug: "the-blade", name: "The Blade Hooded Jacket", category: "leather-jackets", variantId: "the-blade-main", variantName: "Black / L", unitPrice: 18999, qty: 1 };
const LINE2 = { slug: "the-vibe", name: "The Vibe Jacket", category: "leather-jackets", variantId: "the-vibe-main", variantName: "Black / White / L", unitPrice: 19999, qty: 2 };

let failures = 0;
const ok = (name, extra = "") => console.log(`ok    ${name.padEnd(52)}${extra}`);
const fail = (name, detail) => { failures++; console.log(`FAIL  ${name}\n        ${detail}`); };
const assert = (cond, name, detail) => cond ? ok(name) : fail(name, detail);

// ---- 1. every required event fires with the right name -------------------------------------
{
  const w = makeWindow({ debug: true });
  const A = w.LCAnalytics;
  A.viewItemList([LINE, LINE2], "Leather Jackets");
  A.selectItem(LINE, "Leather Jackets", 1);
  A.viewItem(LINE);
  A.addToCart(LINE);
  A.removeFromCart(LINE);
  A.viewCart([LINE, LINE2]);
  A.beginCheckout([LINE, LINE2]);
  A.addShippingInfo([LINE, LINE2], "Cash on delivery courier");
  A.addPaymentInfo([LINE, LINE2], "Cash on Delivery");
  A.purchase({ id: "LC-MOCK10001", total: 58997, subtotal: 58997, shipping: 0, items:[LINE, LINE2] }, [LINE, LINE2]);
  const names = w.LC_ANALYTICS_EVENTS.map(e => e.name);
  const required = ["view_item_list", "select_item", "view_item", "add_to_cart", "remove_from_cart", "view_cart", "begin_checkout", "add_shipping_info", "add_payment_info", "purchase"];
  const missing = required.filter(n => !names.includes(n));
  assert(!missing.length, `all 10 required events fire`, `missing: ${missing.join(", ")}`);

  // currency and value
  const priced = w.LC_ANALYTICS_EVENTS.filter(e => e.params.currency !== undefined);
  assert(priced.every(e => e.params.currency === "PKR"), "every priced event uses PKR", JSON.stringify(priced.map(e => e.params.currency)));
  const vi = w.LC_ANALYTICS_EVENTS.find(e => e.name === "view_item");
  assert(vi.params.value === 18999 && vi.params.items[0].price === 18999, "catalogue price carried through", JSON.stringify(vi.params));
  const vc = w.LC_ANALYTICS_EVENTS.find(e => e.name === "view_cart");
  assert(vc.params.value === 18999 + 19999 * 2, "quantity is multiplied into value", `got ${vc.params.value}`);

  // item identity
  assert(vi.params.items[0].item_id === "the-blade-main" && vi.params.items[0].item_variant === "Black / L",
    "item_id is the variant and item_variant its name", JSON.stringify(vi.params.items[0]));
  const vil = w.LC_ANALYTICS_EVENTS.find(e => e.name === "view_item_list");
  assert(vil.params.items.every((i, n) => i.index === n + 1) && vil.params.item_list_name === "Leather Jackets",
    "list events carry item_list_name and 1-based index", JSON.stringify(vil.params));
  const pur = w.LC_ANALYTICS_EVENTS.find(e => e.name === "purchase");
  assert(pur.params.transaction_id === "LC-MOCK10001", "purchase carries the server order id", JSON.stringify(pur.params));
  assert(w.LC_ANALYTICS_EVENTS.find(e => e.name === "add_payment_info").params.payment_type === "Cash on Delivery",
    "payment_type records cash on delivery", "");
}

// ---- 2. no page_view is ever emitted --------------------------------------------------------
{
  const w = makeWindow({ debug: true });
  const A = w.LCAnalytics;
  A.viewItem(LINE); A.viewCart([LINE]); A.beginCheckout([LINE]);
  assert(!w.LC_ANALYTICS_EVENTS.some(e => e.name === "page_view"), "never emits page_view (gtag config already does)", "");
  // Only a real call counts; the file explains in a comment why it never sends one.
  const stripped = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert(!/page_view/.test(stripped), "analytics.js contains no page_view call", "");
}

// ---- 3. deduplication -----------------------------------------------------------------------
{
  const w = makeWindow({ debug: true });
  const A = w.LCAnalytics;
  A.viewItem(LINE); A.viewItem(LINE);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "view_item").length === 1, "view_item fires once per item per page", "");
  A.viewCart([LINE]); A.viewCart([LINE]);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "view_cart").length === 1, "view_cart fires once per page", "");
  A.beginCheckout([LINE]); A.beginCheckout([LINE]);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "begin_checkout").length === 1, "begin_checkout fires once per page", "");
  A.addShippingInfo([LINE]); A.addShippingInfo([LINE]);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "add_shipping_info").length === 1, "add_shipping_info fires once per page", "");
  // add_to_cart must NOT be deduped: a shopper can add twice on purpose
  A.addToCart(LINE); A.addToCart(LINE);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "add_to_cart").length === 2, "add_to_cart is not deduped", "");
}

// ---- 4. purchase survives a refresh and a second tab -----------------------------------------
{
  const w = makeWindow({ debug: true });
  w.LCAnalytics.purchase({ id: "LC-MOCK20002", total: 18999, subtotal: 18999, shipping: 0, items:[LINE] }, [LINE]);
  w.LCAnalytics.purchase({ id: "LC-MOCK20002", total: 18999, subtotal: 18999, shipping: 0, items:[LINE] }, [LINE]);
  assert(w.LC_ANALYTICS_EVENTS.filter(e => e.name === "purchase").length === 1, "purchase deduped within a page", "");
  const stored = JSON.parse(w.localStorage.getItem("lc_ga4_debug_purchase_v1"));
  assert(stored.includes("LC-MOCK20002"), "purchase id persisted to localStorage", JSON.stringify(stored));

  // simulate a refresh: fresh module, same storage
  const w2 = makeWindow({ debug: true });
  w2.localStorage.setItem("lc_ga4_debug_purchase_v1", JSON.stringify(["LC-MOCK20002"]));
  w2.LCAnalytics.purchase({ id: "LC-MOCK20002", total: 18999, subtotal: 18999, shipping: 0, items:[LINE] }, [LINE]);
  assert(!(w2.LC_ANALYTICS_EVENTS || []).some(e => e.name === "purchase"), "purchase not repeated after a refresh", "");
  w2.LCAnalytics.purchase({ id: "LC-MOCK30003", total: 18999, subtotal: 18999, shipping: 0, items:[LINE] }, [LINE]);
  assert((w2.LC_ANALYTICS_EVENTS || []).some(e => e.params.transaction_id === "LC-MOCK30003"), "a different order still fires", "");
  assert(!w2.LCAnalytics.purchase({ id: "", total: 1 }, [LINE]), "an order with no id never fires", "");
}

// ---- 5. privacy: no customer field can leak ---------------------------------------------------
{
  const w = makeWindow({ debug: true });
  const poisoned = Object.assign({}, LINE, {
    customer: { name: "Test Person", email: "someone@example.com", phone: "03001234567" },
    email: "someone@example.com", phone: "03001234567", address: "12 Example Road", city: "Karachi",
    customerId: "cust_123", token: "secret-token", name_on_order: "Test Person"
  });
  w.LCAnalytics.addToCart(poisoned);
  w.LCAnalytics.purchase({ id: "LC-MOCK40004", total: 18999, subtotal: 18999, shipping: 0, items:[LINE], customer: { email: "someone@example.com", phone: "03001234567", address: "12 Example Road" } }, [poisoned]);
  const blob = JSON.stringify(w.LC_ANALYTICS_EVENTS);
  const leaks = ["someone@example.com", "03001234567", "12 Example Road", "Karachi", "cust_123", "secret-token", "Test Person"].filter(v => blob.includes(v));
  assert(!leaks.length, "no customer value reaches a payload", `leaked: ${leaks.join(", ")}`);
  const allowed = new Set(["item_id", "item_name", "item_list_id", "item_brand", "item_variant", "item_category", "item_list_name", "price", "quantity", "index"]);
  const strayItem = w.LC_ANALYTICS_EVENTS.flatMap(e => e.params.items || []).flatMap(i => Object.keys(i)).filter(k => !allowed.has(k));
  assert(!strayItem.length, "item objects carry only allow-listed keys", `stray: ${[...new Set(strayItem)].join(", ")}`);
}

// ---- 6. private pages stay untracked ----------------------------------------------------------
for (const p of ["/account", "/account/orders", "/order/LC-ABC123", "/review/LC-ABC123"]) {
  const w = makeWindow({ debug: true, pathname: p });
  w.LCAnalytics.viewItem(LINE);
  w.LCAnalytics.purchase({ id: "LC-PRIV1", total: 1 }, [LINE]);
  assert(!(w.LC_ANALYTICS_EVENTS || []).length, `no event on the private page ${p}`, JSON.stringify(w.LC_ANALYTICS_EVENTS));
}

// ---- 7. production default is OFF --------------------------------------------------------------
{
  const w = makeWindow({});                     // neither debug nor the live flag
  const sent = w.LCAnalytics.viewItem(LINE) || w.LCAnalytics.addToCart(LINE) || w.LCAnalytics.purchase({ id: "LC-OFF01", total: 1 }, [LINE]);
  assert(sent === false, "disabled by default: no event is sent", "");
  assert(w.gtagCalls.length === 0, "disabled by default: gtag is never called", JSON.stringify(w.gtagCalls));
  assert(w.LCAnalytics.isEnabled() === false, "isEnabled() reports false by default", "");
}

// ---- 8. when enabled, it uses the existing gtag and nothing else --------------------------------
{
  const w = makeWindow({ live: true });
  w.LCAnalytics.addToCart(LINE);
  assert(w.gtagCalls.length === 1 && w.gtagCalls[0][0] === "event" && w.gtagCalls[0][1] === "add_to_cart",
    "enabled: routes through the existing gtag", JSON.stringify(w.gtagCalls));
  assert(!/googletagmanager|google-analytics|fetch\(|XMLHttpRequest|navigator\.sendBeacon/.test(SRC),
    "no second analytics transport is introduced", "");
  const w2 = makeWindow({ live: true, gtag: false });
  assert(w2.LCAnalytics.addToCart(LINE) === false, "enabled but no gtag present: fails closed", "");
}

// ---- 9. consent is not weakened ------------------------------------------------------------------
{
  assert(!/gtag\(\s*["']consent["']/.test(SRC), "analytics.js does not change consent state", "");
  const seo = fs.readFileSync(path.join(__dirname, "..", "shop", "analytics-consent.js"), "utf8");
  assert(/gtag\("config"/.test(seo), "existing gtag initialisation is preserved in the consent gate", "");
}

console.log(`\n${failures ? failures + " FAILURE(S)" : "all analytics checks passed"}`);
process.exit(failures ? 1 : 0);
