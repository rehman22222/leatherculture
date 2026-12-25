/*
 * view_item_list and select_item for product listings.
 * Reads the catalogue snapshot the page already embeds; sends nothing unless
 * window.LC_ANALYTICS_ECOMMERCE is on, or a test has set window.LC_ANALYTICS_DEBUG.
 */
(function () {
  "use strict";
  var node = document.getElementById("lc-list-data");
  var A = window.LCAnalytics;
  if (!node || !A) return;
  var data;
  try { data = JSON.parse(node.textContent); } catch (e) { return; }
  var products = (data && data.products) || [];
  var listName = (data && data.listName) || "Product list";
  if (!products.length) return;

  A.viewItemList(products, listName);

  document.querySelectorAll("a[data-list-slug]").forEach(function (link) {
    link.addEventListener("click", function () {
      var slug = link.getAttribute("data-list-slug");
      var index = products.findIndex(function (p) { return p.slug === slug; });
      if (index >= 0) A.selectItem(products[index], listName, index + 1);
    });
  });
})();
