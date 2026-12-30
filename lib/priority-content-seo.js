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
    // Only extend a known, unique paragraph while its destination is available.
    function linkAfter(ending, href, sentence) {
      if (body.includes(href)) return;
      if (href === guide ? !collection : !activeProduct(settings, href.slice("/shop/".length))) return;
      body = uniqueReplace(body, ending + "</p>", ending + " " + sentence.replace("{url}", href) + "</p>");
    }
    switch (post.slug) {
      case 'womens-jackets-pakistan': {
        linkAfter("jeans and sneakers for a relaxed weekend.", guide, 'Compare <a href="{url}">jacket silhouettes</a> to see how a straight hem differs from a flared one.');
        linkAfter("with a jacket you already like.", "/shop/womens-tan-peplum-jacket", 'With a style like the <a href="{url}">tan peplum jacket</a>, try sitting down with the buttons fastened over your usual kurta.');
        break;
      }
      case 'minimal-street-style': {
        linkAfter("with a plain collar and a central zip.", "/shop/the-rune", 'For an all-black outfit, <a href="{url}">the Rune’s angled fastening</a> adds detail without introducing another colour.');
        break;
      }
      case 'burgundy-leather-jacket-karachi-style-guide': {
        linkAfter("rather than extreme-winter use.", "/shop/the-heritage", 'If you prefer a warmer neutral instead of burgundy, compare the <a href="{url}">chocolate-brown Heritage</a> against the same shirt in daylight.');
        break;
      }
      case 'leather-jacket-price-pakistan': {
        // Existing dated price table is already adequate. Add a budget decision,
        // not a second current-price claim or an invented market average.
        const link = collection ? ` Compare the <a href="${guide}">current jacket collection</a>.` : '';
        body = before(body, '<h2 id="price-differences">What should you compare beyond the price?</h2>', '<p><strong>Buying a jacket under Rs 20,000:</strong> use your budget for the delivered total, not just the listed price. A jacket priced below Rs 20,000 can exceed that budget after delivery. Check the current product price and checkout total before ordering.' + link + '</p>');
        break;
      }
      case 'leather-jacket-size-guide': {
        linkAfter("ask for help if a chart is unavailable.", "/shop/the-blade", 'For a <a href="{url}">hooded jacket like the Blade</a>, check that you can zip it comfortably over your usual sweatshirt.');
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
        body = before(body, '<h2 id="fit">Fit and proportion: the details that decide the look</h2>', '<h3>A winter mehndi at home</h3><p>For a family mehndi with a relaxed dress code, try a cream kurta, a brown jacket and dark Peshawari chappal. If you will leave your shoes at the door, check where the shalwar falls in socks. For an outdoor dinner, try the same outfit with ankle boots and walk a few steps to see whether the fabric catches on the boot tops.</p>');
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
        body = before(body, '<h2 id="fit">Fit, colour and layering checks that affect every style</h2>', '<h3>Choose a cut around the shoes you wear most</h3><p>If your weekday pair is a slim loafer, try a collared jacket over a tucked shirt and straight trousers. For a leather jacket with Chelsea boots, choose an asymmetric cut that ends near the waistband and dark jeans that skim the boot shaft. Check the side view in a mirror. If the jeans bunch above the boot, try a wider leg opening before changing jackets.</p>');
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
        body = before(body, '<h3>Shoes</h3>', '<h3>Can you wear a black leather jacket with brown shoes?</h3><p>Try dark brown loafers with navy chinos, a pale blue shirt and a black jacket for a casual Friday. A brown belt picks up the shoes. For a brown jacket, try espresso shoes against stone trousers so the two browns sit apart.</p><p>When wearing a leather jacket with formal shoes, keep the trousers pressed and the shirt plain. If the invitation calls for a suit, treat the jacket as outerwear. For a family gathering, see <a href="/blog/leather-jacket-shalwar-kameez-pakistan">how to pair a jacket with shalwar kameez</a>.</p>');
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
        body = before(body, '<h2>Before buying a jacket online</h2>', '<h3>How should chinos sit over loafers?</h3><p>Try a leather jacket with chinos and loafers for a Friday lunch. Start with a cream shirt, navy chinos and dark brown loafers. Pin one trouser leg so the hem just touches the top of the shoe. Leave the other at its usual length and compare them standing and seated before paying for alterations.</p>');
        break;
      }
      case 'leather-jacket-karachi-pakistan': {
        if (activeProduct(settings, 'the-blade') && !body.includes('/shop/the-blade')) {
          body = uniqueReplace(body, 'If you are still choosing a silhouette,', 'If you like the <a href="/shop/the-blade">hooded cut of The Blade</a> for an evening commute, ask about the lining and weight before deciding. If you are still choosing a silhouette,');
        }
        body = before(body, '<h2 id="storage">6. Store leather carefully during humid periods</h2>', '<p>For a Karachi online order, confirm delivery to your actual address, the total payable amount and the current return process. If you prefer to try on a jacket in person, verify that the seller has a visitable location before making the trip; an online listing alone does not establish a physical shop.</p>');
        const collar = activeProduct(settings, 'the-heritage') ? '<a href="/shop/the-heritage">The Heritage brown collared jacket</a>' : 'a brown collared jacket';
        body = before(body, '<h2 id="faq">Frequently asked questions</h2>', '<h3>From a Karachi office to an evening dinner</h3><p>For a cool evening after work, start with a light shirt and stone trousers. Pair ' + collar + ' with dark brown loafers for dinner, or wear low sneakers if the plan includes a long walk along the seafront. Carry the jacket until the air cools. See <a href="/blog/leather-jacket-with-chinos-pakistan">how to check the trouser hem with loafers</a> before choosing a length.</p>');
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
