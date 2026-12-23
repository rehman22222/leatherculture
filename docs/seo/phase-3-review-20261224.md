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

## Earlier status by requirement (superseded by continuation below)

- Completed and verified locally: 49-route live HTTP/canonical/indexability sample; category-filtered jacket starting price; catalogue-gated footer bag link; misleading homepage bag label replacement; targeted commerce regression; account and mail fixture checks; SEO and CMS fixture checks; deployment guard checks.
- Partially completed: technical SEO crawl; internal-link checks; catalogue consistency; structured data checks; desktop pricing browser regression; competitor review; keyword strategy; editorial opportunity planning.
- Pending external access: Google Search Console indexing and detailed query evidence, real-user Core Web Vitals, GA4 ecommerce reports, Merchant Center account and verified backlink metrics, deployment platform logs.
- Requires owner confirmation: correct GA4 property/data stream, consent requirements and product material specifications; approval before production deployment.
- Not applicable: no indexing request, spam backlink, fake reviews, paid SEO tools, production database writes or new analytics tracking was used.
- Not run / incomplete: Lighthouse before-and-after, complete mobile/browser/checkout parity, full content and product-by-product audit, all redirect and external-link cases, clean dependency installation. C: had 2.5 GiB free when checked; additional disk-intensive browser work was stopped. Do not treat this as production-ready until the outstanding release checks and owner approval are completed.

## 24 December continuation — work in progress

- Owner reports the jacket size guide is now indexed. This is an owner-provided Search Console finding; no independent property access was available in this session. No new findings attachment was present with the continuation request.
- The homepage React server component now reads a build-time public catalogue snapshot and passes the same prices through the initial HTML and hydration. Client-side refresh and the existing add-to-cart revalidation remain in place. The build fails if the snapshot request fails; staging uses the existing isolated backend configuration and server-only authorization.
- Pricing browser regression now checks the initial server HTML against the catalogue. TypeScript no-emit checking, JavaScript syntax and deployment guard checks passed, but the revised build and browser regression have not yet been executed.
- C: free space remained 2.5 GiB. Per the existing storage restriction, new disk-intensive builds, visual browser tests and Lighthouse were not started. The snapshot can age between static deployments; future price changes must be reflected in the live catalogue refresh and a new static build, and that behavior still needs testing.
- This is unfinished work, not a verified release candidate. No production deployment, database write or analytics change occurred.
## 24 December continuation ? local release verification

The owner supplied Google Search Console inspection results for 49 URLs: 42 indexed, 2 discovered but not indexed, 5 unknown, and 0 confirmed crawl errors. The blog archive, jacket size and care guides and laptop-backpack guide are now indexed according to that report. These counts are owner-supplied and were not independently retrieved. The indexed/unknown labels for specific URLs are recorded in the accompanying CSV; remaining individual statuses are not inferred.

All seven reported non-indexed URLs returned HTTP 200, self-referencing canonicals, index/follow, no X-Robots-Tag restriction and sitemap inclusion when rechecked. Product pages for The Blade and The Nomad link to the hooded/stand-collar guide; the satchel page links to the bag sizing and top-handle comparison guides, conditional on publication. Bag collection, women's guide and chinos guide already had relevant contextual links. No indexing request was submitted.

Homepage React now receives a fresh public catalogue snapshot during build; initial HTML and hydration receive the same values, and the client refreshes the catalogue. It preserves the snapshot while a refresh is pending, clears it on failure, and fetches current price and stock again before cart additions. A static snapshot can be stale until refresh or the next deployment; tests validate refresh, stock unavailability, race handling and failed requests. The satchel empty-review copy now says ?product.?

Fifteen existing PNG article images have 800px WebP card renditions using the existing card-image selection logic. The original images are retained. The 34 journal-card image files totaled about 38.7 MB before versus 2.14 MB after in this build. One local Lighthouse mobile blog run measured 22.6 MB to 2.49 MB transferred, but the score stayed 65 and LCP moved 7.26s to 7.10s; these are single-run lab measurements, not field results. The shop hero is now eagerly requested with high priority; one mobile Lighthouse run showed 9.39s to 8.42s LCP and performance 64 to 63, within a single-run noise range.

### Final local Lighthouse results

Scores are single Lighthouse 12.8.2 runs against the local static HTTP server and should not be treated as production field data. Columns are performance / accessibility / best practices / SEO; LCP in seconds, TBT in milliseconds, and CLS follow. TTFB varies with local tooling and is not representative of production network latency.

| Page | Mobile scores | Mobile LCP / TBT / CLS | Desktop scores | Desktop LCP / TBT / CLS |
|---|---|---|---|---|
| Home | 80 / 99 / 96 / 100 | 5.04 / 98 / 0.000 | 99 / 99 / 96 / 100 | 0.83 / 0 / 0.000 |
| Shop | 63 / 100 / 100 / 100 | 8.42 / 52 / 0.000 | 92 / 100 / 100 / 100 | 1.75 / 0 / 0.000 |
| Jacket collection | 96 / 96 / 100 / 100 | 2.63 / 81 / 0.000 | 100 / 96 / 100 / 100 | 0.71 / 0 / 0.000 |
| The Blade | 84 / 96 / 96 / 100 | 1.92 / 619 / 0.000 | 100 / 96 / 96 / 100 | 0.48 / 62 / 0.006 |
| Blog archive | 65 / 100 / 100 / 100 | 7.10 / 196 / 0.000 | 94 / 100 / 100 / 100 | 1.60 / 0 / 0.000 |
| Size guide | 99 / 100 / 100 / 100 | 1.66 / 86 / 0.000 | 100 / 100 / 100 / 100 | 0.36 / 0 / 0.000 |

Mobile homepage, shop and blog LCP remain above the 2.5s target. Chrome field INP and CrUX data were not available. No reviews, ratings, transit times, product materials or ranking claims were fabricated.

### Verification and constraints

Production build, SEO (49 routes), commerce, homepage pricing desktop/mobile, CMS fixture (34 articles), accounts, account mail, and deployment guard passed. Pricing checks included initial HTML, hydration, price changes, slow refresh, stock-out, failed catalogue, all five jackets plus satchel, cart and checkout without orders. Before/after desktop and mobile screenshot comparisons covered homepage, shop, collection, jacket, bag, blog and size guide. Homepage images were identical on mobile and differed by a one-pixel line on desktop; the other visible differences were minor animation/font timing and the intentional text and link additions. Full visual identity across every scroll position was not proven.

Configured per-process TEMP, TMP, TMPDIR, npm cache, build output, browser profiles, browser cache and reports beneath `D:/LeatherCulture-Dev/Phase3-Release-20261224`. Next's intermediate build and export also use the existing repository on D:. Initial C:/D: free space was 2.50 / 106.58 GiB; during checks the last reading was approximately 2.49 / 105.27 GiB. No global settings or personal data were changed. Raw Lighthouse JSON and screenshots remain in that D: directory, not the repository.

Remaining: verify correct GA4 property and consent before enabling additional tracking; obtain real-user Core Web Vitals; improve mobile homepage/shop/blog performance; monitor Google indexing without claiming success in advance; and review whether build-time snapshot age is acceptable when catalogue data changes between deployments. Production deployment requires explicit owner approval; no push or production change was made.
