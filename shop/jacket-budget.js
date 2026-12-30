"use strict";

// Shared by the HTML renderer and the deferred refresh of the static collection.
(function () {
  const limit = 20000;
  const inStock = p => p.enabled !== false && (p.variants || []).some(v => v.enabled !== false && Number(v.stock) > 0);
  function selection(product) {
    if (!product || !inStock(product)) return "Currently unavailable";
    const sizes = [...new Set(product.variants
      .filter(v => v.enabled !== false && Number(v.stock) > 0 && v.size)
      .map(v => v.size))];
    return [product.price, sizes.length ? "Available in " + sizes.join(", ") : "Check sizing"].filter(Boolean).join(" · ");
  }
  function summary(products) {
    const available = products.filter(inStock);
    const names = available.filter(p => {
      const price = Number(String(p.price || "").replace(/,/g, "").replace(/^(Rs\.?|PKR)\s*/i, ""));
      return price > 0 && price < limit;
    }).map(p => p.name);
    const budget = "Rs " + limit.toLocaleString("en-US");
    return {
      count: String(available.length).padStart(2, "0") + (available.length === 1 ? " style" : " styles") + " in stock",
      budget: names.length
        ? "In stock under " + budget + " before delivery: " + names.join(", ") + "."
        : "None of these styles is currently available under " + budget + "."
    };
  }
  if (typeof module === "object" && module.exports) {
    module.exports = { summary, selection };
    return;
  }

  const line = document.querySelector("[data-jacket-budget]");
  if (!line) return;
  const cards = Array.from(document.querySelectorAll(".lc-category-products-grid [data-list-slug]"));
  async function refresh() {
    const response = await fetch((window.LEATHERCULTURE_API_BASE || "") + "/api/storefront/products", { cache: "no-store", credentials: "omit" });
    if (!response.ok) return;
    const products = await response.json();
    if (!Array.isArray(products) || !products.length || products.some(p => !p || !p.slug)) return;
    const live = new Map(products.filter(p => p.category === "leather-jackets").map(p => [p.slug, p]));
    const visible = cards.map(card => live.get(card.dataset.listSlug)).filter(Boolean);
    const current = summary(visible);
    line.textContent = current.budget;
    document.querySelectorAll(".lc-hero-meta, .lc-category-products-heading > span").forEach(el => { el.textContent = current.count; });
    for (const item of document.querySelectorAll("[data-jacket-selection]")) {
      item.textContent = selection(live.get(item.dataset.jacketSelection));
    }
    for (const card of cards) {
      const p = live.get(card.dataset.listSlug);
      card.querySelector("em").textContent = p && p.enabled !== false ? p.price : "Unavailable";
    }
  }
  refresh().catch(() => { /* Keep the server-rendered catalogue when offline. */ });
})();
