/*
 * GA4 ecommerce events for the LeatherCulture storefront.
 *
 * DISABLED BY DEFAULT. Nothing here reaches Google until window.LC_ANALYTICS_ECOMMERCE is set
 * to true, which is a deliberate owner action pending approval of the consent and measurement
 * configuration. Until then every call below is a no-op in production.
 *
 * This module never sends page_view: lib/seo.js already emits gtag("config", id), which sends
 * exactly one. Adding another here would double-count every session.
 *
 * It never transmits a customer name, email address, phone number, address, account id or any
 * private token. Outgoing parameters are filtered against an allow-list, so a future call site
 * cannot leak a field by passing the wrong object.
 *
 * Tests set window.LC_ANALYTICS_DEBUG = true, which records events to window.LC_ANALYTICS_EVENTS
 * and sends nothing over the network.
 */
(function () {
  "use strict";

  var CURRENCY = "PKR";

  // Order, review and password-reset URLs carry private tokens, and lib/seo.js already keeps
  // analytics off those pages. Refuse to run there even if a script is included by mistake.
  var PRIVATE = /^\/(account|order|review)(\/|$)/;

  // Only these reach Google. Anything else a call site passes is dropped before sending.
  var ITEM_FIELDS = ["item_id", "item_name", "item_variant", "item_category", "item_list_name", "price", "quantity", "index"];
  var EVENT_FIELDS = ["currency", "value", "items", "item_list_name", "transaction_id", "shipping", "tax", "coupon", "payment_type", "shipping_tier"];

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

  // A cart line, a catalogue product plus variant, or a plain object all become the same shape.
  function item(source, extra) {
    if (!source) return null;
    var variantId = source.variantId || (source.variant && (source.variant.id || source.variant.name)) || "";
    var variantName = source.variantName || (source.variant && source.variant.name) || "";
    var price = source.unitPrice !== undefined ? source.unitPrice
      : source.price !== undefined && typeof source.price === "number" ? source.price
      : undefined;
    var built = {
      item_id: String(variantId || source.slug || source.id || ""),
      item_name: source.name || "",
      item_variant: variantName || undefined,
      item_category: source.category || undefined,
      price: money(price),
      quantity: source.qty !== undefined ? Math.max(1, Math.round(Number(source.qty) || 1)) : 1
    };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) built[k] = extra[k];
    return built.item_id ? pick(built, ITEM_FIELDS) : null;
  }

  function items(list, extra) {
    return (list || []).map(function (line, i) {
      var built = item(line, extra);
      if (built && extra && extra.item_list_name) built.index = i + 1;
      return built;
    }).filter(Boolean);
  }

  function valueOf(list) {
    var total = (list || []).reduce(function (sum, line) {
      return sum + (Number(line.price) || 0) * (Number(line.quantity) || 1);
    }, 0);
    return money(total);
  }

  var sentOnce = Object.create(null);

  function send(name, params, onceKey) {
    if (onPrivatePage()) return false;
    if (onceKey) {
      if (sentOnce[onceKey]) return false;
      sentOnce[onceKey] = true;
    }
    var payload = pick(params || {}, EVENT_FIELDS);
    if (payload.items) payload.items = payload.items.map(function (i) { return pick(i, ITEM_FIELDS); });
    if (debug()) {
      window.LC_ANALYTICS_EVENTS = window.LC_ANALYTICS_EVENTS || [];
      window.LC_ANALYTICS_EVENTS.push({ name: name, params: payload });
      return true;
    }
    if (!live()) return false;                       // production default: nothing is sent
    if (typeof window.gtag !== "function") return false;
    window.gtag("event", name, payload);
    return true;
  }

  // A purchase must survive a refresh, a back-navigation and a second tab, so the guard is
  // written to localStorage keyed by the server-issued order id.
  var PURCHASE_KEY = "lc_ga4_purchase_v1";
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

  var api = {
    currency: CURRENCY,
    isEnabled: function () { return live() || debug(); },
    item: item,
    items: items,

    viewItemList: function (list, listName) {
      var built = items(list, { item_list_name: listName });
      if (!built.length) return false;
      return send("view_item_list", { item_list_name: listName, items: built }, "view_item_list:" + listName);
    },

    selectItem: function (line, listName, index) {
      var built = item(line, { item_list_name: listName, index: index });
      if (!built) return false;
      return send("select_item", { item_list_name: listName, items: [built] });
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
      return send("add_shipping_info", { currency: CURRENCY, value: valueOf(built), shipping_tier: shippingTier || "Standard delivery", items: built }, "add_shipping_info");
    },

    addPaymentInfo: function (lines, paymentType) {
      var built = items(lines);
      if (!built.length) return false;
      return send("add_payment_info", { currency: CURRENCY, value: valueOf(built), payment_type: paymentType || "Cash on Delivery", items: built }, "add_payment_info");
    },

    // Fired when the server has accepted the order and issued an id. For a cash-on-delivery
    // store this records an order PLACED, not money collected: the courier takes payment days
    // later and some orders are refused at the door. Reconcile GA4 purchases against orders
    // with status "delivered" before quoting revenue.
    purchase: function (order, lines) {
      var id = order && (order.id || order.orderId);
      if (!id || purchaseAlreadySent(id)) return false;
      var built = items(lines && lines.length ? lines : (order && order.items) || []);
      if (!built.length) return false;
      rememberPurchase(id);
      return send("purchase", {
        transaction_id: String(id),
        currency: CURRENCY,
        value: money(order.total !== undefined ? order.total : valueOf(built)),
        shipping: money(order.shipping),
        items: built
      });
    }
  };

  window.LCAnalytics = api;
})();
