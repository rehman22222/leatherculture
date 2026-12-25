(function () {
  const data = JSON.parse(document.getElementById("lc-product-data").textContent);
  document.querySelectorAll("[data-gallery-target]").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll("[data-gallery-panel]").forEach(panel => { panel.hidden = panel.id !== button.dataset.galleryTarget; });
    document.querySelectorAll("[data-gallery-target]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  }));
  const cart = window.LeatherCultureCart;
  const select = document.getElementById("product-variant"), add = document.getElementById("product-add"), status = document.getElementById("product-message");
  const variants = data.product.variants.filter(v => v.enabled !== false);
  // Catalogue facts only. No customer field ever reaches an analytics call.
  const analyticsLine = (variant, qty) => variant && ({
    slug: data.product.slug, name: data.product.name, category: data.product.category,
    variantId: variant.id, variantName: variant.name,
    unitPrice: cart.parsePrice(data.product.price), qty
  });
  /* lc:size-block:start */
  // Mirrors lib/product-sizes.js so the hydrated page states exactly what the server rendered.
  // Sizes come only from variant data: never hardcoded, never invented, never assumed in stock.
  const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];
  const sizeRank = size => { const i = SIZE_ORDER.indexOf(String(size).toUpperCase()); return i < 0 ? SIZE_ORDER.length : i; };
  const uniqueSizes = list => [...new Set(list.map(v => String(v.size).trim()))].sort((a, b) => sizeRank(a) - sizeRank(b) || String(a).localeCompare(String(b)));
  function sizeLine() {
    const sized = variants.filter(v => String(v.size || "").trim());
    if (!sized.length) return "";
    const inStock = uniqueSizes(sized.filter(v => Number(v.stock) > 0));
    if (!inStock.length) { const listed = uniqueSizes(sized); return `Currently sold out. Listed ${listed.length === 1 ? "size" : "sizes"}: ${listed.join(", ")}`; }
    return inStock.length === 1 ? `Available size: ${inStock[0]}` : `Available sizes: ${inStock.join(", ")}`;
  }
  /* lc:size-block:end */
  cart.configure({ checkout: data.checkout });
  const first = variants.find(v => Number(v.stock) > 0);
  if (first) select.value = first.id;
  function update() {
    const variant = variants.find(v => v.id === select.value);
    const stock = Number(variant?.stock) || 0;
    document.getElementById("product-stock").textContent = stock > 0 ? `${stock} available in this option` : "Currently sold out";
    // Re-state size availability from the same data, so a stock change cannot leave a stale claim.
    const sizeNode = document.getElementById("product-size"), line = sizeLine();
    if (sizeNode) { if (line) sizeNode.textContent = line; else sizeNode.remove(); }
    add.disabled = stock < 1;
  }
  select.addEventListener("change", update);
  add.addEventListener("click", () => {
    const variant = variants.find(v => v.id === select.value);
    if (!variant || Number(variant.stock) < 1) return;
    const count = cart.read().find(item => item.slug === data.product.slug && item.variantId === variant.id)?.qty || 0;
    if (count >= Number(variant.stock)) { status.textContent = "Your cart already contains the available quantity for this option."; return; }
    cart.add(data.product, variant, 1);
    status.textContent = "Added to your cart.";
    // Only after the stock check passed and the line is in the cart.
    window.LCAnalytics?.addToCart(analyticsLine(variant, 1));
  });
  update();
  window.LCAnalytics?.viewItem(analyticsLine(variants.find(v => v.id === select.value) || variants[0], 1));
  // Static reviews are readable without JavaScript. Refresh both visible reviews and their schema
  // together so newly approved or hidden reviews are reflected without waiting for a rebuild.
  (async () => {
    const reviews = window.LeatherCultureReviews, section = document.getElementById("product-reviews");
    if (!reviews || !section) return;
    try {
      const base = String(window.LEATHERCULTURE_API_BASE || "").replace(/\/$/, "");
      const response = await fetch(`${base}/api/storefront/reviews?product=${encodeURIComponent(data.product.slug)}`, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) return;
      const rows = await response.json();
      if (!Array.isArray(rows)) return;
      section.innerHTML = reviews.render(rows, data.product.slug);
      document.querySelectorAll("script[type='application/ld+json']").forEach(script => {
        const schema = JSON.parse(script.textContent);
        for (const node of schema["@graph"] || [schema]) {
          if (node["@type"] !== "Product") continue;
          delete node.review; delete node.aggregateRating;
          Object.assign(node, reviews.markup(rows, data.product.slug));
        }
        script.textContent = JSON.stringify(schema).replace(/</g, "\\u003c");
      });
    } catch (_) { /* Keep the last published reviews during an API outage. */ }
  })();
})();
