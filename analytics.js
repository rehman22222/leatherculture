/*
 * GA4 ecommerce events for the LeatherCulture storefront.
 *
 * DISABLED BY DEFAULT. Nothing here reaches Google until window.LC_ANALYTICS_ECOMMERCE is set
 * to true, which is a deliberate owner action pending approval of the consent and measurement
 * configuration. Until then every call below is a no-op in production.
 *
 * Consent and pageviews belong to shop/analytics-consent.js. Order receipts
 * supply quantities and prices. Labels come only from public catalogue data.
 *
 * Tests set window.LC_ANALYTICS_DEBUG = true, which records events to window.LC_ANALYTICS_EVENTS
 * and sends nothing over the network.
 */
(function () {
  "use strict";

  if (window.LCAnalytics) return;
  var measurement = window.LCMeasurement;
  var CURRENCY = "PKR";

  // Order, review and password-reset URLs carry private tokens, and lib/seo.js already keeps
  // analytics off those pages. Refuse to run there even if a script is included by mistake.
  var PRIVATE = /^\/(account|order|review|admin|password-reset|reset-password)(\/|$)/;

  // Only these reach Google. Anything else a call site passes is dropped before sending.
  var ITEM_FIELDS = ["item_id", "item_name", "item_brand", "item_list_id", "item_variant", "item_category", "item_list_name", "price", "quantity", "index"];
  var EVENT_FIELDS = ["currency", "value", "items", "item_list_id", "item_list_name", "transaction_id", "shipping", "tax", "coupon", "payment_type", "shipping_tier"];

  function debug() { return typeof window !== "undefined" && window.LC_ANALYTICS_DEBUG === true; }
  function live() { return typeof window !== "undefined" && window.LC_ANALYTICS_ECOMMERCE === true; }
  function onPrivatePage() { return PRIVATE.test(String(window.location && window.location.pathname || "")); }

  function pick(source, allowed) {
    var out = {};
    for (var i = 0; i < allowed.length; i++) {
      var key = allowed[i], value = source[key];
      if (value === undefined || value === null || value === "") continue;
      out[key] = value;
    }
    return out;
  }

  function money(value) {
    var n = Number(value);
    return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
  }

  function enabled() {
    return !!measurement && !onPrivatePage() && measurement.active() &&
      (debug() || (live() && typeof measurement.gtag === "function"));
  }

  function item(source, extra) {
    if (!source || !measurement || !source.slug) return null;
    const product = measurement.catalogue.find(p => p.slug === source.slug);
    if (!product) return null;
    const variants = product.variants || [];
    const variant = source.variantId ? variants.find(v => v.id === source.variantId) : variants[0];
    if (source.variantId && !variant && variants.length) return null;
    const price = money(source.unitPrice ?? Number(String(product.price).replace(/[^0-9.]/g, "")));
    const qty = Number(source.qty ?? 1);
    if (!price || !Number.isInteger(qty) || qty < 1 || qty > 20) return null;
    return pick({
      item_id: variant?.id || product.slug, item_name: product.name,
      item_brand: "LeatherCulture", item_variant: variant?.name,
      item_category: product.category, price, quantity: qty, ...extra
    }, ITEM_FIELDS);
  }

  function items(list, extra) {
    const result = (list || []).map(function (line, i) {
      var built = item(line, extra);
      if (built && extra && extra.item_list_name) built.index = i + 1;
      return built;
    });
    return result.every(Boolean) ? result : [];
  }

  function valueOf(list) {
    var total = (list || []).reduce(function (sum, line) {
      return sum + (Number(line.price) || 0) * (Number(line.quantity) || 1);
    }, 0);
    return money(total);
  }

  var sentOnce = Object.create(null);

  function send(name, params, onceKey) {
    if (!enabled() || (onceKey && sentOnce[onceKey])) return false;
    if (onceKey) sentOnce[onceKey] = true;
    var payload = pick(params || {}, EVENT_FIELDS);
    if (payload.items) payload.items = payload.items.map(function (i) { return pick(i, ITEM_FIELDS); });
    if (debug()) {
      window.LC_ANALYTICS_EVENTS = window.LC_ANALYTICS_EVENTS || [];
      window.LC_ANALYTICS_EVENTS.push({ name: name, params: payload });
      return true;
    }
    if (!live()) return false;                       // production default: nothing is sent
    if (typeof measurement.gtag !== "function") return false;
    try { measurement.gtag("event", name, { ...measurement.page, ...payload }); }
    catch { if (onceKey) delete sentOnce[onceKey]; return false; }
    return true;
  }

  // A purchase must survive a refresh, a back-navigation and a second tab, so the guard is
  // written to localStorage keyed by the server-issued order id.
  var PURCHASE_KEY = debug() ? "lc_ga4_debug_purchase_v1" : "lc_ga4_purchase_v1";
  function purchaseAlreadySent(id) {
    if (!id) return true;
    if (sentOnce["purchase:" + id]) return true;
    try {
      var seen = JSON.parse(window.localStorage.getItem(PURCHASE_KEY) || "[]");
      return Array.isArray(seen) && seen.indexOf(id) !== -1;
    } catch (e) { return false; }
  }
  function rememberPurchase(id) {
    sentOnce["purchase:" + id] = true;
    try {
      var seen = JSON.parse(window.localStorage.getItem(PURCHASE_KEY) || "[]");
      if (!Array.isArray(seen)) seen = [];
      seen.push(id);
      window.localStorage.setItem(PURCHASE_KEY, JSON.stringify(seen.slice(-50)));
    } catch (e) { /* a full or blocked store must not break checkout */ }
  }

  function listFields(name) {
    const names = ["Homepage", "Shop", "Collection", "Related products", "Blog products", "Leather Jackets"];
    const label = names.includes(name) ? name : "Collection";
    return { item_list_name: label, item_list_id: label.toLowerCase().replace(/ /g, "_") };
  }

  var api = {
    currency: CURRENCY,
    isEnabled: enabled,
    cartDelta: function (before, after) {
      if (!enabled()) return;
      const key = row => window.location.pathname === "/" ? row.slug : row.slug + "::" + (row.variantId || "");
      const previous = new Map(before.map(row => [key(row), row]));
      const current = new Map(after.map(row => [key(row), row]));
      for (const id of new Set([...previous.keys(), ...current.keys()])) {
        const diff = Number(current.get(id)?.qty || 0) - Number(previous.get(id)?.qty || 0);
        if (diff > 0) api.addToCart({ ...current.get(id), qty: diff });
        if (diff < 0) api.removeFromCart({ ...previous.get(id), qty: -diff });
      }
    },
    behaviour: function (name, line) {
      if (name === "variant_selected") {
        const variant = item(line);
        return !!variant && send(name, {items:[variant]});
      }
      return ["size_guide_open", "checkout_validation_error"].includes(name) && send(name, {});
    },
    item: item,
    items: items,

    viewItemList: function (list, listName) {
      var built = items(list, { ...listFields(listName) });
      if (!built.length) return false;
      return send("view_item_list", { ...listFields(listName), items: built }, "view_item_list:" + listName);
    },

    selectItem: function (line, listName, index) {
      var built = item(line, { ...listFields(listName), index: Number(index) });
      if (!built) return false;
      return send("select_item", { ...listFields(listName), items: [built] });
    },

    viewItem: function (line) {
      var built = item(line);
      if (!built) return false;
      return send("view_item", { currency: CURRENCY, value: valueOf([built]), items: [built] }, "view_item:" + built.item_id);
    },

    addToCart: function (line) {
      var built = item(line);
      if (!built) return false;
      return send("add_to_cart", { currency: CURRENCY, value: valueOf([built]), items: [built] });
    },

    removeFromCart: function (line) {
      var built = item(line);
      if (!built) return false;
      return send("remove_from_cart", { currency: CURRENCY, value: valueOf([built]), items: [built] });
    },

    viewCart: function (lines) {
      var built = items(lines);
      if (!built.length) return false;
      return send("view_cart", { currency: CURRENCY, value: valueOf(built), items: built }, "view_cart");
    },

    beginCheckout: function (lines) {
      var built = items(lines);
      if (!built.length) return false;
      return send("begin_checkout", { currency: CURRENCY, value: valueOf(built), items: built }, "begin_checkout");
    },

    // This store has no shipping or payment selection step: delivery is one standard courier
    // service and payment is cash on delivery. Both events therefore describe the single
    // option the shopper accepted, not a choice they made.
    addShippingInfo: function (lines, shippingTier) {
      var built = items(lines);
      if (!built.length) return false;
      return send("add_shipping_info", { currency: CURRENCY, value: valueOf(built), shipping_tier: "Standard delivery", items: built }, "add_shipping_info");
    },

    addPaymentInfo: function (lines, paymentType) {
      var built = items(lines);
      if (!built.length) return false;
      return send("add_payment_info", { currency: CURRENCY, value: valueOf(built), payment_type: "Cash on Delivery", items: built }, "add_payment_info");
    },

    // Fired when the server has accepted the order and issued an id. For a cash-on-delivery
    // store this records an order PLACED, not money collected: the courier takes payment days
    // later and some orders are refused at the door. Reconcile GA4 purchases against orders
    // with status "delivered" before quoting revenue.
    purchase: function (order) {
      const id = order?.id;
      if (!enabled() || typeof id !== "string" || !/^LC-[A-Z0-9]{5}[A-F0-9]{4}$/.test(id) || order.test || order.isTest ||
          (order.status && order.status !== "new") || (order.payment && order.payment !== "cod") || !Array.isArray(order.items)) return false;
      const built = items(order.items);
      const value = valueOf(built), shipping = money(order.shipping);
      if (!built.length || shipping === undefined || order.subtotal !== value ||
          money(value + shipping) !== order.total || order.items.some(i => !Number.isFinite(i.unitPrice))) return false;
      const dispatch = () => {
        if (!enabled() || purchaseAlreadySent(id)) return false;
        const sent = send("purchase", { transaction_id: id, currency: CURRENCY, value, shipping, items: built });
        if (sent) rememberPurchase(id);
        return sent;
      };
      // Serialize across tabs where supported, including the bounded storage write.
      if (window.navigator?.locks) {
        return window.navigator.locks.request("lc-purchase", dispatch).catch(() => false);
      }
      return dispatch();
    }
  };

  window.LCAnalytics = api;
})();
