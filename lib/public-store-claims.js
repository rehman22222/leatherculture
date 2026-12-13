'use strict';

// Only known unverified blanket copy is replaced. Different owner-provided copy
// is left untouched so legitimate updates are not silently overwritten.
const known = {
  c6f683ca7a: ['Genuine leather jackets, heavyweight hoodies, shirts and trousers built for daily wear and made to last for years.', 'Explore current jacket designs and ask our team about the material and construction of each item.'],
  d1fe76475f: ['Explore genuine leather jackets, coats, hoodies, shirts and trousers, crafted with care and delivered nationwide.', 'Explore current jacket designs, compare prices and ask our team about materials before ordering.'],
  '6fdef98b49': ["LeatherCulture is a Pakistani brand built on one promise: genuine leather, honest craftsmanship and designs that stay relevant season after season. From our first jacket to today's full collection, every piece is made to be worn, loved and passed on.", 'LeatherCulture offers jacket designs for everyday wear. Ask our team for the material and construction details of the item you are considering.'],
  '0a30b7e698': ['How to style, wear and care for genuine leather, plus a look behind the scenes at how our pieces are made.', 'Explore jacket styling, buying and care guides, and ask for product-specific material details.']
};

function clarifyPublicStoreClaims(settings) {
  const result = structuredClone(settings);
  for (const [key, [oldText, neutral]] of Object.entries(known)) {
    if (result.content?.values?.[key] === oldText) result.content.values[key] = neutral;
  }
  if (result.hero?.subtitle === 'Genuine leather jackets, coats and modern wear from LeatherCulture, handcrafted in Pakistan and delivered to your door with cash on delivery.') result.hero.subtitle = 'Explore LeatherCulture jacket designs and ask for the material details of each item before ordering.';
  if (result.footer?.description === 'Genuine leather jackets and modern wear, handcrafted in Pakistan and delivered nationwide.') result.footer.description = 'Modern jackets delivered nationwide.';
  return result;
}

module.exports = { clarifyPublicStoreClaims };
