'use strict';
// Render-only, reviewed content improvements.
module.exports = (function priorityBlogModule() {
  function uniqueReplace(input, from, to) {
    if (input.includes(to)) return input;
    const first = input.indexOf(from);
    return first >= 0 && input.indexOf(from, first + from.length) < 0 ? input.replace(from, to) : input;
  }
  function before(body, anchor, content) {
    return uniqueReplace(body, anchor, content + '\n' + anchor);
  }
  function enabledCollection(settings, slug = 'leather-jackets') {
    return (settings.categories || []).some(c => c.slug === slug && c.enabled !== false && c.indexable !== false && (settings.products || []).some(p => p.enabled !== false && p.category === c.id));
  }
  function activeProduct(settings, slug) {
    return (settings.products || []).some(p => p.slug === slug && p.enabled !== false);
  }
  const guide = '/collections/leather-jackets';
  function applyPriorityBlogContent(post, settings = {}) {
    if (!post || typeof post.body !== 'string') return post;
    let body = post.body;
    let excerpt = post.excerpt;
    const collection = enabledCollection(settings);
    switch (post.slug) {
      case 'leather-jacket-price-pakistan': {
        // Existing dated price table is already adequate. Add a budget decision,
        // not a second current-price claim or an invented market average.
        const link = collection ? ` Compare the <a href="${guide}">current jacket collection</a>.` : '';
        body = before(body, '<h2 id="price-differences">What should you compare beyond the price?</h2>', '<p><strong>Buying a jacket under Rs 20,000:</strong> use your budget for the delivered total, not just the listed price. A jacket priced below Rs 20,000 can exceed that budget after delivery. Check the current product price and checkout total before ordering.' + link + '</p>');
        break;
      }
      case 'leather-jacket-size-guide': {
        body = before(body, '<h2>How it should feel</h2>', '<h3>Compare body measurements with finished garment measurements</h3>\n<p>Measure a jacket you already wear comfortably: close it, lay it flat, and measure chest width from underarm to underarm, shoulder seam to shoulder seam, sleeve length from shoulder seam to cuff, and back length. Compare like with like. A laid-flat chest width is not a body circumference; only double the width if the seller confirms that its chart uses the full garment circumference. Check the chart units and leave room for the layers you actually wear. If the chart does not identify the measurement method, ask the seller before ordering.</p>');
        if ((settings.blogPosts || []).some(item => item.slug === 'womens-jackets-pakistan' && item.status === 'published') && !body.includes('href="/blog/womens-jackets-pakistan"')) {
          body = before(body, '<h2>Just ask us</h2>', '<p>For more fit and outfit ideas, read our <a href="/blog/womens-jackets-pakistan">women’s jacket guide for Pakistan</a>.</p>');
        }
        if (excerpt === 'Leather does not stretch like a t-shirt. Take four measurements before you order and you will not need an exchange.') excerpt = 'Measure your body and a jacket that fits well, compare the finished garment measurements, and allow for your usual layers before ordering.';
        break;
      }
      case 'leather-jacket-shalwar-kameez-pakistan': {
        if ((settings.blogPosts || []).some(item => item.slug === 'womens-jackets-pakistan' && item.status === 'published') && !body.includes('href="/blog/womens-jackets-pakistan"')) {
          body = before(body, '<h2>Make the combination your own</h2>', '<p>For more ways to layer a jacket with a kurta, see our <a href="/blog/womens-jackets-pakistan">women’s jacket outfit ideas</a>.</p>');
        }
        break;
      }
      case 'how-to-choose-leather-jacket-pakistan': {
        const blade = activeProduct(settings, 'the-blade') ? '<a href="/shop/the-blade">The Blade</a>' : 'a hooded design';
        const nomad = activeProduct(settings, 'the-nomad') ? '<a href="/shop/the-nomad">The Nomad</a>' : 'a stand-collar design';
        body = before(body, '<h2 id="fit">How should a leather jacket fit?</h2>', '<h3>Hooded versus stand-collar jackets: a quick buying decision</h3>\n<p>For everyday jeans and casual layering, compare the hood and front closure on ' + blade + '. For a cleaner neckline with a shirt or fine knit, compare ' + nomad + '. Check the collar with the layer you normally wear, the closed front view, pocket placement and the finished garment measurements. Neither silhouette establishes material quality or weather protection.</p>');
        break;
      }
      case 'mens-leather-jacket-styles-pakistan': {
        // Five-design comparison already exists; retain its table and the product links.
        body = uniqueReplace(body, '<h2 id="compare">How the five styles compare</h2>', '<h2 id="compare">How five men\'s leather jacket designs compare</h2>');
        break;
      }
      case 'original-leather-online-pakistan-checklist': {
        body = before(body, '<h2 id="questions">Four questions worth asking before you order</h2>', '<p><strong>Cash on delivery:</strong> ask the seller and courier whether the parcel can be inspected before payment. Do not assume that cash on delivery includes opening the parcel first. Save the written material description and check the <a href="/terms">current order and return terms</a> so you know what to do if the delivered item differs from the listing.</p>');
        break;
      }
      case 'how-to-wear-leather-jacket-men-pakistan': {
        body = uniqueReplace(body, '<h3>Black</h3>', '<h3>Black jacket outfit ideas for men</h3>');
        body = uniqueReplace(body, '<h3>Brown</h3>', '<h3>Brown collared jacket outfits</h3>');
        body = uniqueReplace(body, '<h3>Olive and other colours</h3>', '<h3>Olive green jacket outfit ideas</h3>');
        break;
      }
      case 'original-leather-bags-pakistan': {
        if (enabledCollection(settings, 'leather-bags') && !body.includes('/collections/leather-bags')) {
          body = uniqueReplace(body, 'label by itself does not.</p>', 'label by itself does not. Use the photos in our <a href="/collections/leather-bags">bag collection</a> to check the edges and handle fittings, then ask for the outer material and lining in writing.</p>');
        }
        break;
      }
      case 'leather-jacket-with-chinos-pakistan': {
        if (activeProduct(settings, 'the-vibe') && !body.includes('/shop/the-vibe')) {
          body = uniqueReplace(body, 'for a relaxed outfit.', 'for a relaxed outfit. For a sharper contrast, pair <a href="/shop/the-vibe">the black and white panels of The Vibe</a> with plain beige chinos and a solid tee.');
        }
        break;
      }
      case 'leather-jacket-karachi-pakistan': {
        if (activeProduct(settings, 'the-blade') && !body.includes('/shop/the-blade')) {
          body = uniqueReplace(body, 'If you are still choosing a silhouette,', 'If you like the <a href="/shop/the-blade">hooded cut of The Blade</a> for an evening commute, ask about the lining and weight before deciding. If you are still choosing a silhouette,');
        }
        body = before(body, '<h2 id="storage">6. Store leather carefully during humid periods</h2>', '<p>For a Karachi online order, confirm delivery to your actual address, the total payable amount and the current return process. If you prefer to try on a jacket in person, verify that the seller has a visitable location before making the trip; an online listing alone does not establish a physical shop.</p>');
        break;
      }
      case 'leather-jacket-care-pakistan': {
        // Existing neutral corrections already replace the unsafe conditioner text.
        // Match the remaining misleading heading and add a useful specialist trigger.
        body = uniqueReplace(body, 'a dry cloth every couple of weeks is all it needs.', 'Check the care label before removing dust; suede, coated leather and synthetic finishes may need different handling.');
        body = uniqueReplace(body, 'Regular dry cleaners often use chemicals that strip the finish.', 'Ask the cleaner whether they work with your jacket’s material and finish.');
        body = uniqueReplace(body, 'Your jacket is going to sit in a cupboard from March to October, so store it properly.', 'When you store your jacket between wears or seasons, follow its care instructions.');
        body = uniqueReplace(body, '<h2>Conditioning, twice a year</h2>', '<h2>Conditioning depends on the material and finish</h2>');
        body = uniqueReplace(body, 'Once it cracks there is no fixing it.', 'Cracks and finish damage may require specialist assessment.');
        body = uniqueReplace(body, 'None of that ruins leather, as long as you do a few simple things.', 'Exposure can affect different materials and finishes in different ways.');
        body = before(body, '<h2>A quick word on ours</h2>', '<p>If you notice a change in texture, persistent mould, a damaged finish or a broken seam, avoid experimenting with household cleaning products. Follow the care label and consult a qualified specialist; see the <a href="/blog/leather-jacket-repair-pakistan">jacket repair guide</a> for questions to ask about repair options.</p>');
        break;
      }
      default: return post;
    }
    if (body === post.body && excerpt === post.excerpt) return post;
    return { ...post, body, ...(excerpt !== post.excerpt ? { excerpt } : {}) };
  }
  return { applyPriorityBlogContent };
})();
