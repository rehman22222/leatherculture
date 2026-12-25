// Store content for the homepage. Copy, prices and URLs match the design hand-off exactly.
const isStaging = process.env.NEXT_PUBLIC_LC_ENV === 'staging';
const stagingSite = process.env.NEXT_PUBLIC_LC_SITE_ORIGIN;
if (isStaging) {
  if (!stagingSite) throw new Error('NEXT_PUBLIC_LC_SITE_ORIGIN is required for staging');
  const url = new URL(stagingSite);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash || host === 'leatherculture.shop' || host.endsWith('.leatherculture.shop') || host === 'leatherculture.vercel.app' || host === 'leatherculture-backend.onrender.com') throw new Error('Staging site must use a separate HTTPS origin');
}
export const SITE = isStaging ? stagingSite!.replace(/\/$/, '') : "https://www.leatherculture.shop";
export const J = `${SITE}/assets/jackets/`;
export const I = `${SITE}/assets/cdn/images/`;
export const LOGO_WHITE = `${SITE}/assets/brand/leather-culture-logo-white.webp`;
/** Same key and line shape as the live store's cart.js, so carts carry over. */
export const CART_KEY = "lc_cart_v1";

export const NAV: [string, string][] = [
  ["Home", `${SITE}/`],
  ["About", `${SITE}/about`],
  ["Shop", `${SITE}/shop`],
  ["Blog", `${SITE}/blog`],
  ["Contact", `${SITE}/contact`]
];

export const ANNOUNCEMENT = "Free delivery on orders over Rs 10,000";

/** Hero photo, then the four frames the card flips through while it walks off. */
export const HERO_FRAMES: { src: string; alt: string }[] = [
  { src: `${I}g813yVl0fq2gEobS7kOZx537SY-c7c1d86f.webp`, alt: "Man in an oversized black double-breasted leather jacket, white T-shirt and blue jeans" },
  { src: `${I}6nknFZTNUtU9BA1FnqLy7dPrtmE-90eed7eb.webp`, alt: "" },
  { src: `${I}XY7DXjHvJ7qxI2SulzDqvBiRbvw-32c8f2d0.webp`, alt: "" },
  { src: `${I}DKGh82SyvtbMKZ4jbKtsf3cq42c-48d27376.webp`, alt: "" },
  { src: `${I}Uv4VM4rvpvfRnmB5e1YXaDJXQ-8f307ce1.webp`, alt: "" }
];

// The hero frames are full-bleed, so on a phone the 1600w original is far
// larger than the device needs. Every frame has a 1080w variant beside it;
// `sizes` resolves to 1080w on phones and 1600w on desktop. The thumbnails
// below the hero deliberately reuse the same srcSet/sizes so they always
// resolve to the URL the frame already fetched instead of adding a download.
export const HERO_SIZES = "(max-width: 900px) 540px, max(100vw, 100vh)";
const heroSrcSet = (id: string) => `${I}${id}-1080.webp 1080w, ${I}${id}.webp 1600w`;

export const HERO_THUMBS: { src: string; srcSet: string; label: string; active?: boolean }[] = [
  ["Or4CSjqekPU2Ug6V0zSDTbgtg-f50a0e76", "Jackets"],
  ["YI6OX1Ix0QFPJHufS272fscYaI-5b149320", "New arrivals"],
  ["HaLbFMQL3UBYnLDE5V1KjUjLbU-71889a3f", "Premium leather"],
  ["g813yVl0fq2gEobS7kOZx537SY-c7c1d86f", "Winter layers"],
  ["UqbagK5Zf6G91yyijIvdScOQDI-6c06c0de", "Everyday wear"],
  ["7dwU69CcPP5QPRAcGcQvWaJXm3c-6f65afbb", "Signature"],
  ["xXRw7s77WdhR0P4zOTGGkDW2qs-8830e3a5", "Limited"]
].map(([id, label], i) => ({ src: `${I}${id}.webp`, srcSet: heroSrcSet(id), label, active: i === 3 }));

// The frame the motion engine shows on its first tick. Server HTML, the first
// React render and the preload all key off this one value so they cannot drift.
export const HERO_INITIAL_FRAME = Math.max(0, HERO_THUMBS.findIndex(frame => frame.active));

export const HERO_WORDS = ["Premium", "leather", "jackets", "for", "modern", "living"];

/* ---------- products (the five live jackets) ---------- */
export type Product = {
  slug: string;
  word: string;
  full: string;
  colour: string;
  img: string;
  alt: string;
  cut: string;
  sideR: string;
  back: string;
  sideL: string;
  url: string;
};
const local = (name: string) => `/assets/${name}.webp`;
export const PRODUCTS: Product[] = [
  ["the-blade", "The Blade Hooded Jacket", "Black", "the-blade-black-hooded-jacket-front-card.webp", "The Blade black hooded jacket, front view with a zip fastening and angular chest panels"],
  ["the-heritage", "The Heritage Collared Jacket", "Chocolate Brown", "the-heritage-brown-collared-jacket-front.webp", "The Heritage chocolate-brown collared jacket, front view with a point collar, centre zip and side pockets"],
  ["the-vibe", "The Vibe Contrast Panel Jacket", "Black / White", "the-vibe-black-white-contrast-jacket-front-card.webp", "The Vibe black-and-white contrast panel jacket, front view with white shoulder and sleeve panels"],
  ["the-nomad", "The Nomad Stand Collar Jacket", "Olive Green", "the-nomad-olive-stand-collar-jacket-front-card.webp", "The Nomad olive-green stand collar jacket, front view with snap collar, centre zip and sleeve pocket"],
  ["the-rune", "The Rune Asymmetric Jacket", "Black", "the-rune-black-asymmetric-jacket-front-card.webp", "The Rune black asymmetric jacket, front view with an asymmetric closure and snap stand collar"]
].map(([slug, full, colour, img, alt]) => {
  const k = slug.slice(4);
  return {
    slug, full, colour, alt, img: J + img,
    word: k[0].toUpperCase() + k.slice(1),
    cut: local(`cut-${k}`), sideR: local(`cut-${k}-sideR`), back: local(`cut-${k}-back`), sideL: local(`cut-${k}-sideL`),
    url: `${SITE}/shop/${slug}`
  };
});

/* ---------- brand story video (the owner's hanging reel) ---------- */
export const REEL = { src: "/assets/hanging-reel-web-current.mp4", light: "/assets/hanging-reel-720-current.mp4", poster: "/assets/hanging-reel-poster-current.webp" };

/* ---------- categories ---------- */
export const CATEGORIES = [
  { name: "Leather Jackets", sub: "5 pieces", img: local("cat-jackets"), alt: "Brown leather jacket on a wooden hanger in a shop", href: `${SITE}/shop`, live: true },
  { name: "Leather Bags", sub: "Explore bags", img: local("cat-bags"), alt: "Brown leather tote bag on a wooden counter", href: `${SITE}/shop`, live: true },
  { name: "Leather Shoes", sub: "Coming soon", img: local("cat-shoes"), alt: "Leather loafers and boots on wooden shelves", href: "#categories", live: false },
  { name: "Leather Accessories", sub: "Coming soon", img: local("cat-accessories"), alt: "Leather wallets, belts and keyrings on a wooden table", href: "#categories", live: false }
];

/* ---------- practical buying reminders ---------- */
export const REVIEWS = [
  { q: "Compare the shoulders, chest and sleeve measurements with a jacket that fits over the layers you usually wear.", name: "Fit", city: "Buying checklist", ph: false },
  { q: "Ask the team to confirm the exact outer material, lining and finish for the design you are considering.", name: "Material", city: "Buying checklist", ph: false },
  { q: "Check the care label and ask for material-specific advice before applying a cleaner or conditioner.", name: "Care", city: "Buying checklist", ph: false },
  { q: "Check the current price, delivery estimate and return terms before placing your order.", name: "Ordering", city: "Buying checklist", ph: false }
];

/* ---------- journal ---------- */
export const JOURNAL = {
  feature: {
    href: `${SITE}/blog`, img: J + "the-vibe-black-white-contrast-jacket-front-card.webp", alt: "The Vibe black-and-white contrast panel jacket",
    tag: "Style guide", title: "How to wear a leather jacket: outfit ideas for men in Pakistan",
    excerpt: "Keep the rest of the outfit simple and let the jacket lead. Match the jacket's shape to the occasion, pair black with almost anything and brown with warm neutrals, layer thin knits underneath in winter, and let your shoes set the tone: trainers for casual, boots for cold days, leather shoes for evenings.",
    read: "9 min read", date: "Oct 24, 2026"
  },
  cards: [
    { href: `${SITE}/blog/how-to-choose-leather-jacket-pakistan`, img: J + "the-heritage-brown-collared-jacket-front.webp", alt: "The Heritage chocolate-brown collared jacket", fit: "cover", tag: "Buying guide", title: "How to choose a leather jacket in Pakistan: types, fit, care and quality checks", meta: "◷ 12 min read · Oct 22, 2026" },
    { href: `${SITE}/blog/leather-jacket-price-pakistan`, img: J + "the-heritage-brown-collared-jacket-front.webp", alt: "The Heritage brown collared jacket with a front zip and two side pockets", fit: "contain", tag: "Buying guide", title: "Leather jacket price in Pakistan: what to check before you buy", meta: "◷ 7 min read · Oct 19, 2026" }
  ]
};

/* ---------- short answers ---------- */
export const FACTS: [string, string][] = [
  ["Delivery area", "Anywhere in Pakistan"],
  ["Delivery time", "5-7 days"],
  ["Delivery fee", "Rs 250, free on orders of Rs 10,000 or more"],
  ["Payment", "Cash on delivery"],
  ["Prices", "Check each product page for current prices"],
  ["Returns and exchanges", "You can request a refund within 7 days of receiving your order, provided the product is undamaged. Customers arrange and pay for the return courier. To request a return, email contact@leatherculture.shop with your order details before sending your item."]
];
export const FAQ: [string, string][] = [
  ["Does LeatherCulture deliver across Pakistan?", "Yes. LeatherCulture delivers anywhere in Pakistan with cash on delivery. Orders arrive in 5-7 days. Delivery costs Rs 250, and it is free on orders of Rs 10,000 or more."],
  ["How do I pay for my order?", "Cash on delivery. You pay the courier in cash when the parcel reaches you. Nothing is charged before the order is in your hands."],
  ["How much does delivery cost?", "Delivery is Rs 250 anywhere in Pakistan and free on orders of Rs 10,000 or more. Orders arrive in 5-7 days."],
  ["Is the leather genuine?", "Check the individual product details and ask our team to confirm the shell material, lining and construction before ordering."],
  ["Can I exchange an item if the size is wrong?", "You can request a refund within 7 days of receiving your order, provided the product is undamaged. Customers arrange and pay for the return courier. To request a return, email contact@leatherculture.shop with your order details before sending your item."],
  ["How do I choose the right size?", "Compare measurements with a jacket that fits and contact the team if you need help with the available size."],
  ["How should I care for a leather jacket?", "Follow the care label for the exact material and finish, or ask the seller or a qualified specialist before applying a product."],
  ["How can I tell real leather from imitation leather?", "Grain, edges and photographs offer clues but do not prove composition. Ask the seller for a written description of the exact outer material."]
];

/* ---------- cart ---------- */
export const FREE_DELIVERY_FROM = 10000;
export const DELIVERY_FEE = 250;
export const money = (n: number) => `Rs ${n.toLocaleString("en-US")}`;
