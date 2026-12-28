/* Attach only after an active decision. Never read form data or search text. */
(() => {
  "use strict";
  const A = window.LCAnalytics;
  if (!A?.isEnabled()) return;
  const path = location.pathname.replace(/\/$/, "") || "/";
  const { catalogue } = window.LCMeasurement;
  const cart = window.LeatherCultureCart;
  const product = slug => catalogue.find(p => p.slug === slug);
  if (path === "/cart") A.viewCart(cart?.read());
  if (path === "/checkout" && document.querySelector("#checkout")) A.beginCheckout(cart?.read());
  const select = document.querySelector("#product-variant");
  const item = product(path.split("/")[2]);
  if (item && path.startsWith("/shop/")) {
    A.viewItem({slug:item.slug, variantId:select?.value});
    select?.addEventListener("change", () => A.behaviour("variant_selected", {slug:item.slug, variantId:select.value}));
  }
  document.addEventListener("click", e => {
    if (e.target.closest('a[href="/blog/leather-jacket-size-guide"]')) A.behaviour("size_guide_open");
  });
  window.addEventListener("lc:cart", e => A.cartDelta(...e.detail));
  window.addEventListener("lc:drawer", e => A.viewCart(e.detail));

  const home = path === "/", blog = path.startsWith("/blog/");
  const label = home ? "Homepage" : blog ? "Blog products" : path === "/shop" ? "Shop" :
    path.startsWith("/collections/") ? "Collection" : "Related products";
  const selector = home ? "[data-analytics-product]" : blog ? 'article a[href^="/shop/"]' :
    path === "/shop" ? 'a[href^="/shop/"]' : label === "Collection" ? "a[data-list-slug]" : '.product-related a[href^="/shop/"]';
  const slugOf = el => el.dataset.analyticsProduct || el.dataset.listSlug || el.pathname?.split("/")[2];
  const nodes = () => Array.from(document.querySelectorAll(selector)).filter(n => !n.closest("footer,nav,header") && product(slugOf(n)) && n.getClientRects().length);
  const list = () => {
    const unique = new Map();
    for (const el of nodes()) {
      const slug = slugOf(el);
      if (unique.has(slug)) continue;
      unique.set(slug, { slug, unitPrice: home ? Number(el.dataset.analyticsPrice) : undefined });
    }
    return [...unique.values()];
  };
  const choose = (slug, amount) => {
    const rows = list(), index = rows.findIndex(p => p.slug === slug);
    if (index >= 0) A.selectItem({slug, unitPrice:amount},label,index+1);
  };
  if (home) {
    window.addEventListener("lc:preview", e => {
      const {slug,price} = e.detail;
      if (!price) return;
      if (A.viewItem({slug, unitPrice:price})) choose(slug,price);
    });
  } else {
    document.addEventListener("click",e => {
      const link = e.target.closest(selector);
      if (link && nodes().includes(link)) choose(slugOf(link));
    },true);
  }
  // Impression when the list enters view. Storefront refresh can replace cards.
  if (!window.IntersectionObserver) return;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting && nodes().includes(e.target)) || !A.viewItemList(list(),label)) return;
    observer.disconnect();
    changes?.disconnect();
  });
  const observe = () => { observer.disconnect(); document.querySelectorAll(selector).forEach(n => observer.observe(n)); };
  const changes = path === "/shop" || home ? new MutationObserver(records => {
    if (records.some(r => r.type === "attributes" || [...r.addedNodes].some(n =>
      n.nodeType === 1 && (n.matches(selector) || n.querySelector(selector))))) observe();
  }) : null;
  changes?.observe(document.body,{childList:true,subtree:true,attributeFilter:["href","data-analytics-price"]});
  observe();
})();
