# Phase 3 initial findings and local implementation — 24 December 2026

This report records a partial audit and local work. Search Console figures provided by the owner are historical averages, not current verified rankings; the comparison periods were not supplied. Analytics property `test-6ca6e` was seen in a screenshot but has not been confirmed as the LeatherCulture web stream. No analytics or production settings were changed.

## Live checks

- Sitemap: 49 URLs (34 articles), all returned HTTP 200 and self-referencing canonicals; no robots noindex or X-Robots-Tag noindex observed. Each had one H1 and a nonempty title and description; titles were distinct. The [route-level record](phase-3-indexing-readiness.csv) records raw observations, not Google indexing status.
- Homepage-link crawl: all 49 sitemap URLs were reachable within two links using the sampled server-rendered links. This counts shared footer navigation; it does not claim every page has a contextual link. 53 distinct internal paths returned successful responses without a path-changing redirect in this sample. Fragments, external links, parameter variants and dynamic interactions were not exhaustively tested.
- Size guide: HTTP 200, index/follow, self-canonical, sitemap included, body available without JavaScript, with contextual links from collection, product pages and articles. No indexing submission was made. Search Console remains the authority on whether Google has indexed the URL.
- Homepage initial server HTML renders “Check price”; client fetches the catalogue after hydration, and add-to-cart is disabled if the price is unavailable. This is a confirmed pre-hydration limitation; replacing it with cached prices risks stale prices and hydration mismatches. It remains unresolved pending a verified shared server/client catalogue snapshot design.
- The live shop jacket lede incorrectly used the bag price (Rs 11,999) as its starting jacket price. Current API records show jacket prices Rs 18,999–19,999. The local build filters the lede to enabled jacket-category records; it does not change actual prices. This is generated copy, and historical dated article research is preserved.
- Homepage bags category and shared footer advertised bags as coming soon despite an enabled bag collection. Local homepage uses a neutral shop link; local footer conditionally links the bags collection using the category/product gate and lists jacket products under jackets. No styles or layout were changed.
- Care guide currently advises checking the material and finish before conditioning. Sampled articles still contain individual bag-care suggestions that need further owner/expert verification; no complete care audit is claimed.

## Keyword mapping, current titles and metadata

No title or meta description was changed in this batch; the before and after values are identical and are recorded for every sitemap URL in the indexing CSV.

| Search purpose | Current target |
| --- | --- |
| Brand and general leather store | / |
| Broad shopping | /shop |
| Leather jacket, leather jacket Pakistan, leather jackets in Pakistan, men's leather jackets, buy online | /collections/leather-jackets |
| Hooded black jacket | /shop/the-blade |
| Brown collared jacket | /shop/the-heritage |
| Olive stand collar | /shop/the-nomad |
| Black asymmetric / asymmetrical | /shop/the-rune |
| Black and white contrast panels | /shop/the-vibe |
| Cognac top-handle handbag | /shop/cognac-top-handle-satchel |
| Jacket price comparison | /blog/leather-jacket-price-pakistan |
| Jacket fitting and measurements | /blog/leather-jacket-size-guide |
| Jacket styles, general styling, women | /blog/mens-leather-jacket-styles-pakistan, /blog/how-to-wear-leather-jacket-men-pakistan, /blog/womens-jackets-pakistan |
| Material identification and comparison | /blog/real-leather-vs-faux-leather, /blog/pure-leather-types-pakistan |
| Jacket care | /blog/leather-jacket-care-pakistan |

Only assign genuine leather, hide or grade claims to specific products after their specifications are confirmed.

## Competitors and outreach

Existing [competitor research](competitor-analysis.md) and [backlink strategy](backlink-strategy.md) are preserved. Number 3's public homepage was accessible and displays products, prices and categories; this does not verify rankings, backlinks or material composition. The Jacket Maker site was not accessible in this browsing session; no attempt was made to bypass access controls. No outreach was sent. Public editorial contacts and current publishing guidelines still require verification before outreach.

## Suggested 30 / 60 / 90 days

- 30 days: Resolve homepage server-rendered pricing safely, confirm indexing with Search Console, verify GA4 property and consent, and fix verified remaining care-claim inconsistencies. Obtain real-user CWV and baseline Lighthouse measurements before performance changes.
- 60 days: Review actual Search Console query-to-page performance; improve high-impression low-CTR snippets only after checking intent and comparing sufficient data. Verify product material and size information with the owner. Prepare evidence-based editorial pitches for review.
- 90 days: Reassess organic clicks, conversions, indexing and referring domains from connected sources; refine guides and links based on results. Traffic and ranking goals are aspirations, not forecasts.

## Status by requirement

- Completed and verified locally: 49-route live HTTP/canonical/indexability sample; category-filtered jacket starting price; catalogue-gated footer bag link; misleading homepage bag label replacement; targeted commerce regression; account and mail fixture checks; SEO and CMS fixture checks; deployment guard checks.
- Partially completed: technical SEO crawl; internal-link checks; catalogue consistency; structured data checks; desktop pricing browser regression; competitor review; keyword strategy; editorial opportunity planning.
- Pending external access: Google Search Console indexing and detailed query evidence, real-user Core Web Vitals, GA4 ecommerce reports, Merchant Center account and verified backlink metrics, deployment platform logs.
- Requires owner confirmation: correct GA4 property/data stream, consent requirements and product material specifications; approval before production deployment.
- Not applicable: no indexing request, spam backlink, fake reviews, paid SEO tools, production database writes or new analytics tracking was used.
- Not run / incomplete: Lighthouse before-and-after, complete mobile/browser/checkout parity, full content and product-by-product audit, all redirect and external-link cases, clean dependency installation. C: had 2.5 GiB free when checked; additional disk-intensive browser work was stopped. Do not treat this as production-ready until the outstanding release checks and owner approval are completed.
