# LeatherCulture: competitor and internal-link gap analysis

Research date: 15 December 2026. This is a local working analysis, not a ranking report or a promise of traffic. It reuses the existing 29-article individual audit and page mapping instead of redoing their editorial research.

## Scope and evidence

- The live LeatherCulture sitemap contained 42 URLs, including 29 articles; all returned HTTP 200 during the static HTML crawl. All 42 appeared in the existing page mapping. Three additional mapping records cover non-indexable or redirected routes.
- Every sitemap page was inspected for its title, description, headings, image attributes, structured data and crawlable HTML links. The static link graph found no sitemap URL without an inbound link from another sitemap page. This is a bounded crawl, not proof that search engines discover every route. All 42 sitemap URLs returned HTTP 200 to direct HEAD requests; two distinct non-sitemap path targets also returned 200. The crawl found no missing fragment targets among the linked sitemap pages and no missing image `alt` attributes. It recorded 29 intentionally empty alt attributes on homepage image layers; empty alt is not automatically an accessibility error. Browser-only navigation and unlisted URLs remain outside this static graph.
- The existing `blog-content-audit.csv` contains 29 completed individual audit records. `blog-audit-synthesis.csv` cross-references all 29 against the current live article HTML and in-article product/collection links. Those historical audit entries may describe issues subsequently corrected; the synthesis does not assert that every older recommendation is still outstanding.
- The competitor's public sitemap index returned HTTP 200. Its pages sitemap listed 146 URLs, collections sitemap 574 URLs and four product sitemaps 811, 109, 35 and 31 URLs respectively. These are sitemap entries, not a count of indexed or available products. Direct product and collection HTML requests returned HTTP 429. Indexed web renderings were used for the limited page observations in `competitor-pages.csv`; do not infer complete page metadata, schema, canonical or image attributes from those renderings.
- No competitor Search Console or query-level rank-tracking export was available. **Zero competitor ranking keywords are verified.** Page associations in `competitor-keywords.csv` are inferred or explicitly unverified; selected exact queries now include owner-provided third-party volume estimates, identified as such. An indexed search result does not establish a stable ranking position.

## Observed competitor patterns

- The [men's jacket collection](https://www.thejacketmaker.pk/collections/mens-leather-jackets) exposes links to style collections and individual product cards. Its [brown collection](https://www.thejacketmaker.pk/collections/mens-brown-leather-jackets) illustrates colour-led navigation. This site's wider assortment does not justify creating empty LeatherCulture collections.
- The [Highschool product page](https://www.thejacketmaker.pk/products/highschool-black-leather-jacket) shows a size-guide control, structured specification list, shipping-policy links and related product links. These are observations about the competitor only: its claimed materials, returns and manufacturing details must not be applied to LeatherCulture.
- The competitor's [softening article](https://blog.thejacketmaker.com/how-to-soften-a-leather-jacket/) links care information to related content. Its suggested treatments have not been independently validated and should not be copied. LeatherCulture should retain finish-specific caution and seek specialist input where necessary.
- Competitor title and heading examples are transcribed only where visible in indexed results. Meta descriptions, canonical URLs, structured data and most image-alt attributes remain **not independently extracted**, rather than assumed absent.

## Intent allocation

1. `/collections/leather-jackets` owns broad transactional intent around leather jackets in Pakistan, subject to the owner's confirmation of each product's material. Its current title already targets the collection and Pakistan.
2. `/` supports brand discovery; `/shop` is the broad LeatherCulture store directory. Do not add repeated sitewide generic-keyword links.
3. Products own visible differentiators: Blade (black hood), Heritage (brown collar), Vibe (black-and-white contrast), Nomad (olive stand collar) and Rune (black asymmetric closure). Existing product descriptions, gallery alt text, related-product anchors, size/care/buying links and Product/BreadcrumbList schema are already present. No material, lining, grade, fit guarantee or sales claim should be added without evidence.
4. Existing price, size, buying, care, leather-identification and styling articles serve supporting informational intents. The 50-row roadmap is a list of proposed **sections within existing articles**, not an instruction to publish 50 overlapping pages. Bag and wallet guides should not be forced to advertise jacket products.

## Verified link gaps to implement

In five jacket-related articles, an existing contextual `/shop` link already describes the current jacket collection. One such link per article now points locally to `/collections/leather-jackets`, preserving surrounding visible text and confining the change to article rendering. The route was checked as HTTP 200. The affected sources are the Karachi jacket guide, manufacturing guide, workshop guide, repair guide and shalwar-kameez styling guide. The last already links the Heritage, Nomad, Blade and Rune contextually. Product pages already expose crawlable related products and useful size, buying and care links, so no additional sitewide links were added.

The link changes use the shared static/backend article renderer, are idempotent, depend on an enabled nonempty collection and leave custom CMS wording alone. `internal-link-matrix.csv` distinguishes observed live links from locally implemented changes. The export records static anchors by source, destination and context; it does not count JavaScript-only controls as crawlable links. The changes are not deployed.

## Prioritized plan

1. Completed locally: implement and verify the five contextual collection-link changes above. The catalogue, products, price, layout and content sources are unchanged.
2. Obtain written owner confirmation of materials, lining, construction and garment measurements before adding product specifications. Keep buyer guidance and links to size/care guides factual in the meantime.
3. Review the existing price, fit, buying, care and styling articles using `editorial-roadmap.csv`; consolidate ideas into existing articles before considering a genuinely distinct new page. No new articles or local city pages are authorized by this analysis alone.
4. Use `backlink-opportunities.csv` as a prospect list, not as evidence of current backlinks or guaranteed placement. Confirm eligibility and relevance before outreach; no messages were sent.
5. Completed locally: recheck the five link changes, Product/BreadcrumbList schema, catalogue prices, build and SEO/commerce checks. The deployment safety guard remains unchanged and no production data was modified. See `verification-report.md` for evidence and limits.

## Owner-provided third-party research update

The owner supplied OpenSEO Pakistan monthly estimates for 15 exact queries, now recorded in `competitor-keywords.csv`. These estimates were not independently checked against an export, reporting date or methodology and must not be added together for overlapping searches. The owner also reported a third-party count of 1,762 organic keyword records and 104 referring domains for the competitor. The underlying export and date are unavailable, so these figures are unverified third-party aggregate claims, not a list of verified competitor rankings or backlinks. Zero competitor ranking keywords are independently verified. See `next-content-and-outreach.md` for a ten-item content queue and prospect qualification plan.
