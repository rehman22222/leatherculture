require("dotenv").config({ quiet: true });
require('./lib/deployment-guard').assertDeploymentSafety(process.env, 'backend');

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { MongoClient } = require("mongodb");
const { createMailer } = require("./lib/mailer");
const { renderBlogPost } = require("./lib/blog-renderer");
const { resolvePublishedArticle, resolvePublishedArticles } = require("./lib/published-blog-content");
const { clarifyPublicStoreClaims } = require("./lib/public-store-claims");
const { publicProduct, publicSettingsPayload, storefrontBlogPost } = require("./lib/public-product-fields");
const staticBlogOverrides = require("./content/static-blog-overrides");
const { renderPolicyPage, policyPaths } = require("./lib/policy-pages");
const { CATEGORY_CATALOG, normalizeStoreCategories, categoryIsIndexable } = require("./lib/category-catalog");
const { renderCategoryPage } = require("./lib/category-renderer");
const { siteUrl: canonicalSite } = require("./lib/seo");
const { createCustomerAccounts } = require("./lib/customers");
const jacketCollection = require("./lib/jacket-collection");
const { clientIp, peerIp } = require("./lib/client-ip");
const { URL } = require("url");
const zlib = require("zlib");

const root = __dirname;
const staging = process.env.LC_ENV === 'staging';
const stagingConfig = staging ? require('./lib/staging-backend-safety').loadStagingBackendConfig() : null;
const adminCookieName = staging ? 'lc_staging_admin_session' : 'lc_admin_session';
const uploadDir = path.join(root, "assets", "uploads");
const port = Number(process.env.PORT || 8000);
const isProduction = Boolean(process.env.RENDER) || process.env.NODE_ENV === "production";
// The development fallback is published in the README, so it is never accepted in production.
const adminPassword = staging ? stagingConfig.adminPassword : (process.env.ADMIN_PASSWORD || (isProduction ? "" : "leatherculture123"));
if (!adminPassword) console.error("ADMIN_PASSWORD is not set: admin login is disabled.");
const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
const mongoUri = cleanEnv(staging ? stagingConfig.mongoUri : process.env.MONGODB_URI);
const mongoDbName = staging ? stagingConfig.mongoDbName : (cleanEnv(process.env.MONGODB_DB_NAME) || "Leater-store");
const allowedOrigins = new Set(
  (staging ? [stagingConfig.siteOrigin] : [
    // the storefront's own domains are always allowed; CORS_ORIGINS adds more (e.g. preview deployments)
    "https://leatherculture.shop",
    "https://www.leatherculture.shop",
    "https://leatherculture.vercel.app",
    "http://localhost:8000",
    "http://localhost:8001",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:8001",
    ...String(process.env.CORS_ORIGINS || "").split(",")
  ])
    .map((origin) => origin.trim())
    .filter(Boolean)
);
const crossSiteCookies = process.env.CROSS_SITE_COOKIES === "true" || Boolean(process.env.RENDER);
const collectionNames = {
  settings: process.env.MONGODB_SETTINGS_COLLECTION || process.env.MONGODB_COLLECTION || "leater store",
  products: process.env.MONGODB_PRODUCTS_COLLECTION || "products",
  categories: process.env.MONGODB_CATEGORIES_COLLECTION || "categories",
  banners: process.env.MONGODB_BANNERS_COLLECTION || "banners",
  blogs: process.env.MONGODB_BLOGS_COLLECTION || "blogs",
  pages: process.env.MONGODB_PAGES_COLLECTION || "pages",
  orders: process.env.MONGODB_ORDERS_COLLECTION || "orders",
  mail: process.env.MONGODB_MAIL_COLLECTION || "mail",
  mailConfig: process.env.MONGODB_MAIL_CONFIG_COLLECTION || "mail_config",
  reviews: process.env.MONGODB_REVIEWS_COLLECTION || "reviews",
  customers: "customers",
  customerSessions: "customer_sessions",
  customerRateLimits: "customer_rate_limits"
};
const settingsDocumentId = "storefront-settings";
const sessions = new Map();
const collections = {};
let dbReady = null;
let dbError = null;

function cleanEnv(value) {
  return String(value || "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

function startDbConnection() {
  dbError = null;
  dbReady = connectDb()
    .then(() => {
      dbError = null;
      console.log(`MongoDB: ${mongoDbName}`);
      console.log(`Collections: ${Object.values(collectionNames).join(", ")}`);
    })
    .catch((error) => {
      dbError = error;
      console.error(`MongoDB connection failed: ${error.message}`);
    });
  return dbReady;
}

async function ensureDbReady() {
  if (!dbReady || dbError) startDbConnection();
  await dbReady;
  if (dbError) throw dbError;
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".avif": "image/avif",
  ".json": "application/json; charset=utf-8",
  ".framercms": "application/octet-stream",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4"
};

// Editable page text. Keys are stable hashes of the original template string; values live in the settings document.
const contentGroups = [
  {
    "id": "shared",
    "label": "Header & Footer (all pages)",
    "match": "all",
    "items": [
      {
        "key": "34e80a799d",
        "original": "Reviews"
      },
      {
        "key": "4c1c7d945f",
        "original": "Styles"
      },
      {
        "key": "55f015a0c5",
        "original": "Instagram"
      },
      {
        "key": "ff47f96514",
        "original": "Dribbble"
      },
      {
        "key": "d85544fce4",
        "original": "Facebook"
      },
      {
        "key": "2491bc9c7d",
        "original": "Twitter"
      },
      {
        "key": "970cfba66b",
        "original": "Youtube"
      },
      {
        "key": "95d3fa6b9e",
        "original": "Enter your email"
      },
      {
        "key": "c63bff7931",
        "original": "Connect with us on social media for a daily dose of fresh style, featuring exclusive looks from our community."
      },
      {
        "key": "4c6d274e55",
        "original": "See collections"
      },
      {
        "key": "0005f78117",
        "original": "Stay connected"
      }
    ]
  },
  {
    "id": "home",
    "label": "Home page",
    "match": "/",
    "items": [
      {
        "key": "8615658315",
        "original": "Urban"
      },
      {
        "key": "cd118d21c3",
        "original": "Latest"
      },
      {
        "key": "8d5e7e72f1",
        "original": "Premium"
      },
      {
        "key": "443531f5f0",
        "original": "Arctic"
      },
      {
        "key": "28d5d53226",
        "original": "Casual"
      },
      {
        "key": "b611bdd463",
        "original": "Iconic"
      },
      {
        "key": "d019979a29",
        "original": "Unique"
      },
      {
        "key": "01f7ac959c",
        "original": "Best sellers"
      },
      {
        "key": "34b5e3cde7",
        "original": "Best seller"
      },
      {
        "key": "66cc173fc2",
        "original": "Since 2014"
      },
      {
        "key": "3bd32ddc06",
        "original": "A decade ago, we set out to redefine the modern silhouette. Today, we merge urban utility with high-end aesthetics in a resilient, beautiful collection."
      },
      {
        "key": "997d8c85e7",
        "original": "More about us"
      },
      {
        "key": "1267031ac2",
        "original": "Our Collections"
      },
      {
        "key": "03c2e7e41f",
        "original": "New"
      },
      {
        "key": "5113789698",
        "original": "Mens's wear"
      },
      {
        "key": "06b63c0aa1",
        "original": "Premium modern collection for men"
      },
      {
        "key": "c6f683ca7a",
        "original": "Upgrade your daily look with our crafted pieces made from the finest fabrics for lasting comfort and timeless style."
      },
      {
        "key": "f444c76c25",
        "original": "Pricing start from:"
      },
      {
        "key": "de20253201",
        "original": "All collections"
      },
      {
        "key": "3c8ef50877",
        "original": "Women's wear"
      },
      {
        "key": "56dd1459c4",
        "original": "Modern daily wear for women"
      },
      {
        "key": "7f99e12635",
        "original": "Elevate your style with our signature soft pieces designed to make every single day feel truly fresh and special."
      },
      {
        "key": "7449432039",
        "original": "$35.00"
      },
      {
        "key": "45e46c84ff",
        "original": "$150.00"
      },
      {
        "key": "c92a103243",
        "original": "2026"
      },
      {
        "key": "8380411ba3",
        "original": "Children's wear"
      },
      {
        "key": "3dcb85ac85",
        "original": "Modern easy styles for children"
      },
      {
        "key": "70c2143eb1",
        "original": "Provide your children with the best soft touch gear made for play & long lasting wear throughout every single busy day."
      },
      {
        "key": "c18676ceb7",
        "original": "$25.00"
      },
      {
        "key": "580606daf1",
        "original": "Customer reviews"
      },
      {
        "key": "ba2f793616",
        "original": "Experience the difference through the words of customers who value premium fabrics and timeless design."
      },
      {
        "key": "9f3ba3723d",
        "original": "The premium quality of the men's collection is truly unmatched lately. The fabrics feel incredibly premium and soft. This specific tailored fit is perfect for my busy office. A very sharp look. I love it every day."
      },
      {
        "key": "cd445c0f4b",
        "original": "James Carter"
      },
      {
        "key": "6901e85410",
        "original": "Creative Director"
      },
      {
        "key": "40bdad82a0",
        "original": "4.9/5 from 1k+ reviews"
      },
      {
        "key": "90e9aee824",
        "original": "LeatherCulture Voice"
      },
      {
        "key": "3a5c25d6f6",
        "original": "Read all blogs"
      },
      {
        "key": "aec7b47248",
        "original": "Style Guide"
      },
      {
        "key": "1eabdc7fcc",
        "original": "How to master the art of minimal street style"
      },
      {
        "key": "eb55f9110c",
        "original": "Build a timeless, comfortable wardrobe with high-quality fabrics, muted tones, and effortless oversized fits."
      },
      {
        "key": "01a9edbc37",
        "original": "Fashion Tips"
      },
      {
        "key": "3f439d4262",
        "original": "Elevate everyday outfits using modern minimalist styling"
      },
      {
        "key": "51d4e1a476",
        "original": "Build a capsule wardrobe that works year round"
      }
    ]
  },
  {
    "id": "shop",
    "label": "Shop page",
    "match": "/shop",
    "items": [
      {
        "key": "92b6e6ddf1",
        "original": "The new season"
      },
      {
        "key": "bc18ec4c5b",
        "original": "Elevate your daily wardrobe with ease"
      },
      {
        "key": "d1fe76475f",
        "original": "Explore our handpicked modern silhouettes crafted from the world's most sustainable fabrics."
      },
      {
        "key": "e3f261695e",
        "original": "Explore stories"
      },
      {
        "key": "cf23ee2798",
        "original": "About us"
      }
    ]
  },
  {
    "id": "about",
    "label": "About page",
    "match": "/about",
    "items": [
      {
        "key": "1278166ebd",
        "original": "Know about LeatherCulture"
      },
      {
        "key": "bbbe6da011",
        "original": "Timeless design, modern wearability"
      },
      {
        "key": "553ddfe257",
        "original": "We focus on creating essential garments that remain relevant, functional, and refined across seasons."
      },
      {
        "key": "0b9e9037d5",
        "original": "Browse collections"
      },
      {
        "key": "cf23ee2798",
        "original": "About us"
      },
      {
        "key": "8823b9751c",
        "original": "4.9/5 rating"
      },
      {
        "key": "c45bc9e4f1",
        "original": "Trusted by 1k+ businesses"
      },
      {
        "key": "a3a0349bb9",
        "original": "About LeatherCulture"
      },
      {
        "key": "6fdef98b49",
        "original": "More than fashion, LeatherCulture is a commitment to intentional design. Our curated collections focus on sleek silhouettes, empowering your unique and personal journey with modern ease."
      },
      {
        "key": "5f3940e0d1",
        "original": "10M+"
      },
      {
        "key": "79e77f001d",
        "original": "Pieces worn daily"
      },
      {
        "key": "2f2a93e35c",
        "original": "98%"
      },
      {
        "key": "c2af71c447",
        "original": "Customer Satisfaction"
      },
      {
        "key": "f79134598f",
        "original": "300+"
      },
      {
        "key": "a9c5b0c97d",
        "original": "Essential Styles"
      },
      {
        "key": "fd7f9240e2",
        "original": "500K+"
      },
      {
        "key": "ea9889f0eb",
        "original": "Community worldwide"
      }
    ]
  },
  {
    "id": "blog",
    "label": "Blog page",
    "match": "/blog",
    "items": [
      {
        "key": "45217aeda3",
        "original": "Read our stories"
      },
      {
        "key": "9888185425",
        "original": "The craft behind every single stitch"
      },
      {
        "key": "0a30b7e698",
        "original": "Discover the detailed process of creating premium garments from our sustainable materials."
      },
      {
        "key": "0b9e9037d5",
        "original": "Browse collections"
      },
      {
        "key": "cf23ee2798",
        "original": "About us"
      },
      {
        "key": "3a40393678",
        "original": "All Blogs"
      },
      {
        "key": "aec7b47248",
        "original": "Style Guide"
      },
      {
        "key": "01a9edbc37",
        "original": "Fashion Tips"
      },
      {
        "key": "031d4abe04",
        "original": "Brand Stories"
      },
      {
        "key": "1eabdc7fcc",
        "original": "How to master the art of minimal street style"
      },
      {
        "key": "eb55f9110c",
        "original": "Build a timeless, comfortable wardrobe with high-quality fabrics, muted tones, and effortless oversized fits."
      },
      {
        "key": "3f439d4262",
        "original": "Elevate everyday outfits using modern minimalist styling"
      },
      {
        "key": "51d4e1a476",
        "original": "Build a capsule wardrobe that works year round"
      },
      {
        "key": "363b47feb7",
        "original": "Refine casual streetwear with thoughtful styling choices"
      },
      {
        "key": "c6374a4e3f",
        "original": "Style outfits confidently using seasonal color palettes"
      },
      {
        "key": "d8f28afdb0",
        "original": "Discover timeless essentials that shape modern wardrobes"
      },
      {
        "key": "0fbbe73d2a",
        "original": "Build a strong fashion identity through consistency"
      },
      {
        "key": "971cd34432",
        "original": "Design intentional outfits that feel effortless daily"
      },
      {
        "key": "17c94bfc18",
        "original": "Use texture to elevate everyday outfit styling"
      }
    ]
  },
  {
    "id": "contact",
    "label": "Contact page",
    "match": "/contact",
    "items": [
      {
        "key": "5d5d07bda3",
        "original": "Here to help you"
      },
      {
        "key": "f55d05e629",
        "original": "Helping you define your personal style"
      },
      {
        "key": "ce876a6ea1",
        "original": "Contact us today for refined service designed for our discerning LeatherCulture fashion community."
      },
      {
        "key": "0b9e9037d5",
        "original": "Browse collections"
      },
      {
        "key": "cf23ee2798",
        "original": "About us"
      },
      {
        "key": "643a860f99",
        "original": "Email Address"
      },
      {
        "key": "1e4dbc7eaa",
        "original": "Phone Number"
      },
      {
        "key": "b3551febf4",
        "original": "England, London"
      },
      {
        "key": "ce5bf55137",
        "original": "Location"
      },
      {
        "key": "bc910f8bdf",
        "original": "First Name"
      },
      {
        "key": "77587239bf",
        "original": "Last Name"
      },
      {
        "key": "ce8ae9da5b",
        "original": "Email"
      },
      {
        "key": "57887c3861",
        "original": "Phone No"
      },
      {
        "key": "c7892ebbb1",
        "original": "Subject"
      },
      {
        "key": "4c2a8fe7ea",
        "original": "Message"
      },
      {
        "key": "1432f32780",
        "original": "Send Message"
      },
      {
        "key": "d61d599737",
        "original": "Nasir"
      },
      {
        "key": "689b095728",
        "original": "Nawaz"
      },
      {
        "key": "86a1f4d3c7",
        "original": "+123 456 789 00"
      },
      {
        "key": "3aa676c63e",
        "original": "Enquiry ...."
      },
      {
        "key": "b1ca38fadc",
        "original": "Enter message here..."
      }
    ]
  },
  {
    "id": "product",
    "label": "Product page (template)",
    "match": "/shop/*",
    "items": [
      {
        "key": "03c2e7e41f",
        "original": "New"
      },
      {
        "key": "ceda7c15d4",
        "original": "Order Now"
      },
      {
        "key": "d92a8333dd",
        "original": "Material"
      },
      {
        "key": "6bc43cc153",
        "original": "Care"
      },
      {
        "key": "b10f0c75b7",
        "original": "Warranty"
      },
      {
        "key": "6f2c3442a7",
        "original": "Trusted Quality"
      },
      {
        "key": "aa4a627f41",
        "original": "very piece is checked to ensure it meets our standards."
      },
      {
        "key": "f948050d6e",
        "original": "Real Time Tracking"
      },
      {
        "key": "b824694988",
        "original": "Get live updates from our warehouse to your doorstep."
      },
      {
        "key": "d4df78f9eb",
        "original": "Secure Payments"
      },
      {
        "key": "c6560072ea",
        "original": "Shop confidently with our secure, encrypted checkout."
      },
      {
        "key": "c7e3c65d0e",
        "original": "Easy Returns"
      },
      {
        "key": "a496f4bd68",
        "original": "Change your mind? Return any item easily within thirty days."
      }
    ]
  }
];

const defaultSettings = {
  content: { groups: contentGroups, values: {} },
  checkout: {
    currency: "Rs",
    shippingFee: 250,
    freeShippingFrom: 10000,
    codEnabled: true,
    codNote: "Pay in cash when your order arrives. Delivery across Pakistan takes 5-7 days. We will keep you updated on your order.",
    whatsapp: "",
    notifyEmail: "",
    returnsPolicy: "",
    cartButton: "Add to cart",
    addedButton: "Added - view cart"
  },
  brand: {
    name: "LeatherCulture",
    title: "LeatherCulture - Premium Leather Store",
    description: "Premium leather and modern clothing storefront for refined everyday style."
  },
  announcement: {
    enabled: true,
    text: "Black friday sale 50% off"
  },
  header: {
    shopButton: "Shop all items",
    nav: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
      { label: "Shop", href: "/shop" },
      { label: "Blog", href: "/blog" },
      { label: "Contact", href: "/contact" }
    ]
  },
  hero: {
    tag: "Soft",
    eyebrow: "Warm Winter Layers",
    title: "Premium wear for modern living",
    subtitle: "Discover our new range of soft clothes made for your daily look and your best days with the finest fabrics.",
    primaryCta: "See all collections",
    secondaryCta: "Contact us",
    backgroundImage: "",
    backgroundAlt: "Model wearing a black leather coat",
    images: [
      {
        id: "hero-main",
        label: "Main hero image",
        image: "/assets/images/premium-wear-for-modern-living-3.jpg",
        alt: "Model wearing a black leather jacket",
        enabled: true
      },
      {
        id: "hero-thumb-women",
        label: "Women style thumbnail",
        image: "/assets/images/woman-in-greenish-shirt-3.jpg",
        alt: "Woman wearing a green shirt",
        enabled: true
      },
      {
        id: "hero-thumb-blue",
        label: "Blue shirt thumbnail",
        image: "/assets/images/blue-t-shirt-3.png",
        alt: "Blue shirt product styling",
        enabled: true
      },
      {
        id: "hero-thumb-hoodie",
        label: "Hoodie thumbnail",
        image: "/assets/images/boy-in-black-hoodie-1.png",
        alt: "Model wearing a black hoodie",
        enabled: true
      },
      {
        id: "hero-thumb-puffer",
        label: "Puffer thumbnail",
        image: "/assets/images/hooded-puffer-vest-1.png",
        alt: "Puffer vest product styling",
        enabled: true
      },
      {
        id: "hero-thumb-shirt",
        label: "Black shirt thumbnail",
        image: "/assets/images/man-having-tatto-on-neck.png",
        alt: "Man wearing a black shirt",
        enabled: true
      },
      {
        id: "hero-thumb-brown",
        label: "Brown jacket thumbnail",
        image: "/assets/images/shot-of-the-person-s-legs-wearing-the-brownish-pai-1.png",
        alt: "Brown leather styling detail",
        enabled: true
      }
    ]
  },
  sections: {
    bestSellers: {
      kicker: "New Collection",
      title: "Our signature best selling pieces",
      button: "View all items"
    },
    video: {
      tag: "Style video",
      title: "Defining modern style",
      subtitle: "Minimal layers, confident proportions, and tactile textures made for daily luxury.",
      primaryCta: "Shop this look",
      secondaryCta: "Our story"
    },
    collections: {
      kicker: "Collection",
      title: "Modern collections defined by simplicity",
      button: "View all"
    },
    testimonials: {
      kicker: "Testimonials",
      title: "The voice of quality",
      subtitle: "Real words from customers, stylists, and buyers who trust LeatherCulture."
    },
    blogs: {
      kicker: "Our Journal",
      title: "Elevating your daily style journey",
      button: "All blogs"
    },
    community: {
      kicker: "Our community",
      title: "See our community in modern silhouettes",
      button: "Explore community"
    }
  },
  footer: {
    newsletterHeading: "Subscribe to our news letter",
    newsletterPlaceholder: "Enter your email",
    newsletterButton: "Subscribe",
    description: "A sophisticated e-commerce template designed for modern and minimalist brands.",
    contactButton: "Contact LeatherCulture",
    quickLinksTitle: "Quick Links",
    followTitle: "Follow us:",
    getInTouchTitle: "Get in touch",
    email: "hello@leatherculture.com",
    phone: "+001 234 567 890",
    address: "London, England",
    socials: {
      instagram: "https://instagram.com",
      facebook: "https://facebook.com",
      twitter: "https://x.com",
      youtube: "https://youtube.com"
    }
  },
  seo: {
    googleAnalyticsId: "",
    googleSiteVerification: "",
    bingSiteVerification: "",
    sameAs: ""
  },
  pages: [
    {
      id: "home",
      name: "Home",
      slug: "",
      path: "/",
      heading: "Premium wear for modern living",
      excerpt: "Premium leather jackets, coats, and modern wardrobe pieces in Pakistan.",
      metaTitle: "LeatherCulture Pakistan | Premium Leather Jackets & Modern Wear",
      metaDescription: "Shop premium leather jackets, coats, and modern men's and women's wear in Pakistan from LeatherCulture.",
      keywords: "leather jackets Pakistan, premium leather wear, men's leather jackets, women's leather jackets",
      canonicalPath: "/",
      enabled: true
    },
    {
      id: "shop",
      name: "Shop",
      slug: "shop",
      path: "/shop",
      heading: "Shop LeatherCulture",
      excerpt: "Explore premium leather and modern wear for men and women.",
      metaTitle: "Shop Leather Jackets & Modern Wear in Pakistan | LeatherCulture",
      metaDescription: "Browse LeatherCulture products including leather jackets, coats, shirts, tees, and trousers for Pakistan.",
      keywords: "buy leather jackets online Pakistan, leather coats Pakistan, modern clothing Pakistan",
      canonicalPath: "/shop",
      enabled: true
    },
    {
      id: "about",
      name: "About",
      slug: "about",
      path: "/about",
      heading: "About LeatherCulture",
      excerpt: "A Pakistan-focused premium leather and lifestyle store.",
      metaTitle: "About LeatherCulture | Premium Leather Store Pakistan",
      metaDescription: "Learn about LeatherCulture, a premium leather and modern clothing store for customers in Pakistan.",
      keywords: "LeatherCulture Pakistan, leather store Pakistan, premium clothing Pakistan",
      canonicalPath: "/about",
      enabled: true
    },
    {
      id: "blog",
      name: "Blog",
      slug: "blog",
      path: "/blog",
      heading: "LeatherCulture Journal",
      excerpt: "Style guides, leather care tips, and outfit ideas for Pakistan.",
      metaTitle: "Leather Style Blog Pakistan | LeatherCulture Journal",
      metaDescription: "Read LeatherCulture style guides, leather care tips, and modern outfit ideas for Pakistan.",
      keywords: "leather care Pakistan, leather jacket style, Pakistan fashion blog",
      canonicalPath: "/blog",
      enabled: true
    },
    {
      id: "contact",
      name: "Contact",
      slug: "contact",
      path: "/contact",
      heading: "Contact LeatherCulture",
      excerpt: "Get support, product information, and order help.",
      metaTitle: "Contact LeatherCulture Pakistan",
      metaDescription: "Contact LeatherCulture for product details, leather jacket sizing, and order support in Pakistan.",
      keywords: "LeatherCulture contact, leather jacket support Pakistan",
      canonicalPath: "/contact",
      enabled: true
    }
  ],
  banners: [
    {
      id: "main-sale",
      label: "Main Sale Banner",
      title: "Black friday sale 50% off",
      image: "",
      alt: "LeatherCulture promotional banner",
      href: "/shop",
      enabled: true
    }
  ],
  categories: [
    {
      id: "men",
      name: "Men's Wear",
      slug: "mens-wear",
      description: "Modern pieces for men.",
      metaTitle: "Men's Leather Jackets & Modern Wear Pakistan | LeatherCulture",
      metaDescription: "Shop men's leather jackets, shirts, hoodies, and modern wardrobe pieces in Pakistan.",
      keywords: "men leather jackets Pakistan, men's wear Pakistan, leather fashion Pakistan",
      image: "/assets/images/young-man-in-black-leather-double-breasted-jacket--1.png",
      alt: "Man wearing a black leather jacket",
      enabled: true
    },
    {
      id: "women",
      name: "Women's Wear",
      slug: "womens-wear",
      description: "Modern pieces for women.",
      metaTitle: "Women's Leather Jackets & Modern Wear Pakistan | LeatherCulture",
      metaDescription: "Shop women's leather jackets, coats, trousers, and modern clothing in Pakistan.",
      keywords: "women leather jackets Pakistan, women's wear Pakistan, leather coats Pakistan",
      image: "/assets/images/woman-in-black-jacket-1.png",
      alt: "Woman wearing a black jacket",
      enabled: true
    }
  ],
  products: [
    {
      id: "structured-trench-coat",
      name: "Structured Trench Coat",
      slug: "structured-trench-coat",
      category: "women",
      price: "$220.00",
      badge: "Best seller",
      description: "A refined structured trench coat for premium everyday layering in Pakistan.",
      metaTitle: "Structured Trench Coat Pakistan | LeatherCulture",
      metaDescription: "Buy the Structured Trench Coat from LeatherCulture Pakistan, designed for refined everyday layering.",
      keywords: "structured trench coat Pakistan, women's trench coat, LeatherCulture coat",
      image: "/assets/images/structured-trench-coat-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Structured trench coat product photo",
      enabled: true,
      variants: [
        { id: "black", name: "Black", color: "#111111", sku: "LC-STC-BLK", stock: 12, image: "/assets/images/structured-trench-coat-1.jpg", alt: "Black structured trench coat", enabled: true },
        { id: "sand", name: "Sand", color: "#c5aa86", sku: "LC-STC-SND", stock: 8, image: "/assets/images/structured-trench-coat-2.jpg", alt: "Sand structured trench coat", enabled: true }
      ]
    },
    {
      id: "heavyweight-oversized-hoodie",
      name: "Heavyweight Oversized Hoodie",
      slug: "heavyweight-oversized-hoodie",
      category: "men",
      price: "$180.00",
      badge: "Best seller",
      description: "A heavyweight oversized hoodie with a premium relaxed silhouette.",
      metaTitle: "Heavyweight Oversized Hoodie Pakistan | LeatherCulture",
      metaDescription: "Shop a premium heavyweight oversized hoodie for men in Pakistan from LeatherCulture.",
      keywords: "oversized hoodie Pakistan, heavyweight hoodie, men's hoodie Pakistan",
      image: "/assets/images/heavyweight-oversized-hoodie-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Heavyweight oversized hoodie product photo",
      enabled: true,
      variants: [
        { id: "black", name: "Black", color: "#111111", sku: "LC-HOH-BLK", stock: 15, image: "/assets/images/heavyweight-oversized-hoodie-1.jpg", alt: "Black heavyweight oversized hoodie", enabled: true },
        { id: "grey", name: "Grey", color: "#8b8c8f", sku: "LC-HOH-GRY", stock: 10, image: "/assets/images/heavyweight-oversized-hoodie-2.jpg", alt: "Grey heavyweight oversized hoodie", enabled: true }
      ]
    },
    {
      id: "pleated-smart-trousers",
      name: "Pleated Smart Trousers",
      slug: "pleated-smart-trousers",
      category: "women",
      price: "$160.00",
      badge: "New",
      description: "Pleated smart trousers with clean tailoring for daily styling.",
      metaTitle: "Pleated Smart Trousers Pakistan | LeatherCulture",
      metaDescription: "Shop pleated smart trousers in Pakistan from LeatherCulture for polished everyday looks.",
      keywords: "pleated trousers Pakistan, smart trousers women, LeatherCulture trousers",
      image: "/assets/images/pleated-smart-trousers-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Pleated smart trousers product photo",
      enabled: true,
      variants: [
        { id: "black", name: "Black", color: "#111111", sku: "LC-PST-BLK", stock: 9, image: "/assets/images/pleated-smart-trousers-1.jpg", alt: "Black pleated smart trousers", enabled: true },
        { id: "stone", name: "Stone", color: "#d6cab7", sku: "LC-PST-STN", stock: 11, image: "/assets/images/pleated-smart-trousers-2.jpg", alt: "Stone pleated smart trousers", enabled: true }
      ]
    },
    {
      id: "riviera-collar-shirt",
      name: "Riviera Collar Shirt",
      slug: "riviera-collar-shirt",
      category: "men",
      price: "$145.00",
      badge: "New",
      description: "A riviera collar shirt with soft texture and refined casual styling.",
      metaTitle: "Riviera Collar Shirt Pakistan | LeatherCulture",
      metaDescription: "Buy the Riviera Collar Shirt in Pakistan from LeatherCulture, a refined casual shirt for men.",
      keywords: "riviera collar shirt Pakistan, men's summer shirt, premium shirt Pakistan",
      image: "/assets/images/riviera-collar-shirt-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Riviera collar shirt product photo",
      enabled: true,
      variants: [
        { id: "sand", name: "Sand", color: "#d2b783", sku: "LC-RCS-SND", stock: 18, image: "/assets/images/riviera-collar-shirt-1.jpg", alt: "Sand riviera collar shirt", enabled: true },
        { id: "blue", name: "Blue", color: "#64748b", sku: "LC-RCS-BLU", stock: 7, image: "/assets/images/riviera-collar-shirt-2.jpg", alt: "Blue riviera collar shirt", enabled: true }
      ]
    },
    {
      id: "classic-boxy-tee",
      name: "Classic Boxy Tee",
      slug: "classic-boxy-tee",
      category: "men",
      price: "$90.00",
      badge: "New",
      description: "A clean classic boxy tee made for effortless daily wear.",
      metaTitle: "Classic Boxy Tee Pakistan | LeatherCulture",
      metaDescription: "Shop the Classic Boxy Tee in Pakistan from LeatherCulture for clean everyday styling.",
      keywords: "boxy tee Pakistan, classic t shirt Pakistan, men's tee Pakistan",
      image: "/assets/images/classic-boxy-tee-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Classic boxy tee product photo",
      enabled: true,
      variants: [
        { id: "white", name: "White", color: "#f5f3ee", sku: "LC-CBT-WHT", stock: 22, image: "/assets/images/classic-boxy-tee-1.jpg", alt: "White classic boxy tee", enabled: true },
        { id: "black", name: "Black", color: "#111111", sku: "LC-CBT-BLK", stock: 16, image: "/assets/images/classic-boxy-tee-2.jpg", alt: "Black classic boxy tee", enabled: true }
      ]
    },
    {
      id: "stretch-jersey-tee",
      name: "Stretch Jersey Tee",
      slug: "stretch-jersey-tee",
      category: "men",
      price: "$85.00",
      badge: "",
      description: "A soft stretch jersey tee for comfortable daily movement.",
      metaTitle: "Stretch Jersey Tee Pakistan | LeatherCulture",
      metaDescription: "Buy a premium stretch jersey tee in Pakistan from LeatherCulture.",
      keywords: "stretch jersey tee Pakistan, premium t shirt Pakistan",
      image: "/assets/images/stretch-jersey-tee-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Stretch jersey tee product photo",
      enabled: true,
      variants: [
        { id: "white", name: "White", color: "#f7f7f5", sku: "LC-SJT-WHT", stock: 14, image: "/assets/images/stretch-jersey-tee-1.jpg", alt: "White stretch jersey tee", enabled: true },
        { id: "charcoal", name: "Charcoal", color: "#333333", sku: "LC-SJT-CHR", stock: 13, image: "/assets/images/stretch-jersey-tee-2.jpg", alt: "Charcoal stretch jersey tee", enabled: true }
      ]
    },
    {
      id: "urban-utility-cargo",
      name: "Urban Utility Cargo",
      slug: "urban-utility-cargo",
      category: "men",
      price: "$135.00",
      badge: "",
      description: "Utility cargo styling with a modern relaxed fit.",
      metaTitle: "Urban Utility Cargo Pakistan | LeatherCulture",
      metaDescription: "Shop Urban Utility Cargo pants in Pakistan from LeatherCulture for modern daily style.",
      keywords: "cargo pants Pakistan, utility cargo Pakistan, men's cargo pants",
      image: "/assets/images/urban-utility-cargo-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Urban utility cargo product photo",
      enabled: true,
      variants: [
        { id: "olive", name: "Olive", color: "#55604b", sku: "LC-UUC-OLV", stock: 12, image: "/assets/images/urban-utility-cargo-1.jpg", alt: "Olive urban utility cargo", enabled: true },
        { id: "black", name: "Black", color: "#111111", sku: "LC-UUC-BLK", stock: 8, image: "/assets/images/urban-utility-cargo-2.jpg", alt: "Black urban utility cargo", enabled: true }
      ]
    },
    {
      id: "textured-knitted-shirt",
      name: "Textured Knitted Shirt",
      slug: "textured-knitted-shirt",
      category: "women",
      price: "$115.00",
      badge: "",
      description: "A textured knitted shirt with a soft hand feel and easy styling.",
      metaTitle: "Textured Knitted Shirt Pakistan | LeatherCulture",
      metaDescription: "Shop the Textured Knitted Shirt in Pakistan from LeatherCulture for refined everyday wear.",
      keywords: "knitted shirt Pakistan, textured shirt women, premium shirt Pakistan",
      image: "/assets/images/textured-knitted-shirt-1.jpg",
      compareAtPrice: "",
      material: "",
      care: "",
      warranty: "",
      alt: "Textured knitted shirt product photo",
      enabled: true,
      variants: [
        { id: "cream", name: "Cream", color: "#e5d8c1", sku: "LC-TKS-CRM", stock: 10, image: "/assets/images/textured-knitted-shirt-1.jpg", alt: "Cream textured knitted shirt", enabled: true },
        { id: "black", name: "Black", color: "#111111", sku: "LC-TKS-BLK", stock: 6, image: "/assets/images/textured-knitted-shirt-2.jpg", alt: "Black textured knitted shirt", enabled: true }
      ]
    }
  ],
  blogPosts: [
    {
      id: "minimal-street-style",
      title: "How to master the art of minimal street style",
      slug: "minimal-street-style",
      excerpt: "Clean silhouettes, leather textures, and daily styling notes.",
      metaTitle: "Minimal Street Style Guide Pakistan | LeatherCulture",
      metaDescription: "Learn how to style minimal leather and modern outfits in Pakistan with LeatherCulture.",
      keywords: "minimal street style Pakistan, leather jacket styling, Pakistan fashion tips",
      body: "<p>Write your full blog post here. Use headings, lists, and formatted text from the editor.</p>",
      author: "LeatherCulture",
      date: "2026-09-14",
      coverImage: "/assets/images/woman-in-minimalist-setting.jpeg",
      coverAlt: "Minimal street style outfit",
      status: "published"
    }
  ]
};

// The live collection is intentionally limited to the five owner-approved
// jacket designs. Keeping this assignment next to the defaults also makes a
// new database start with the same catalogue as the deployed store.
defaultSettings.products = jacketCollection;
// New deployments start with the product-led collection structure. Existing MongoDB records are
// normalised in readSettings below without silently writing or deleting the owner's data.
defaultSettings.categories = CATEGORY_CATALOG.map(category => ({ ...category }));

function mergeDefaults(source, defaults) {
  if (Array.isArray(defaults)) return Array.isArray(source) ? source : defaults;
  if (!defaults || typeof defaults !== "object") return source ?? defaults;
  const output = { ...defaults, ...(source && typeof source === "object" ? source : {}) };
  for (const key of Object.keys(defaults)) {
    output[key] = mergeDefaults(output[key], defaults[key]);
  }
  return output;
}

function publicSettings(document) {
  const { _id, createdAt, updatedAt, order, ...settings } = document || {};
  const merged = mergeDefaults(settings, defaultSettings);
  merged.content = { groups: contentGroups, values: (settings.content && settings.content.values) || {} };
  return merged;
}

function publicRecord(document) {
  const { _id, createdAt, updatedAt, order, ...record } = document || {};
  return record;
}

function settingsOnly(source) {
  const { pages, banners, categories, products, blogPosts, _id, createdAt, updatedAt, ...settings } = source || {};
  return settings;
}

async function readSettings() {
  const document = await collections.settings.findOne({ _id: settingsDocumentId });
  const settings = publicSettings(document);
  const [pages, banners, categories, products, blogPosts] = await Promise.all([
    collections.pages.find({}).sort({ order: 1, name: 1 }).toArray(),
    collections.banners.find({}).sort({ order: 1, title: 1 }).toArray(),
    collections.categories.find({}).sort({ order: 1, name: 1 }).toArray(),
    collections.products.find({}).sort({ order: 1, name: 1 }).toArray(),
    collections.blogs.find({}).sort({ order: 1, date: -1 }).toArray()
  ]);

  return normalizeStoreCategories({
    ...settingsOnly(settings),
    revision: Number(document && document.revision) || 0,
    pages: pages.map(publicRecord),
    banners: banners.map(publicRecord),
    categories: categories.map(publicRecord),
    products: products.map(publicRecord),
    blogPosts: blogPosts.map(publicRecord)
  });
}

/**
 * Saves the whole store. With expectedRevision (the revision the admin page loaded), the save is
 * refused with 409 if anything changed since, such as another admin's save or an order taking stock.
 */
async function writeSettings(next, expectedRevision) {
  const { revision, ...incoming } = next || {};
  const merged = normalizeStoreData(mergeDefaults(incoming, defaultSettings));
  merged.content = { values: Object.fromEntries(Object.entries((merged.content && merged.content.values) || {}).filter(([, value]) => String(value || "").trim())) };
  const checked = expectedRevision !== undefined;
  const result = await collections.settings.updateOne(
    { _id: settingsDocumentId, ...(checked ? { revision: expectedRevision || { $in: [0, null] } } : {}) },
    { $set: { ...settingsOnly(merged), updatedAt: new Date() }, $inc: { revision: 1 } },
    { upsert: !checked }
  );
  if (checked && !result.matchedCount) {
    throw Object.assign(new Error("The store changed after you opened the admin (for example, a new order updated stock, or another admin saved). Nothing was saved."), { status: 409 });
  }
  await Promise.all([
    replaceCollection("pages", merged.pages || []),
    replaceCollection("banners", merged.banners || []),
    replaceCollection("categories", merged.categories || []),
    replaceCollection("products", merged.products || []),
    replaceCollection("blogs", merged.blogPosts || [])
  ]);
  return readSettings();
}

function recordId(item, fallbackPrefix, index) {
  return item.id || item.slug || `${fallbackPrefix}-${index + 1}`;
}

function normalizeSeo(item, type) {
  const normalized = { ...item };
  const name = normalized.name || normalized.title || normalized.heading || "LeatherCulture";
  const pathPrefix = type === "product" ? "/shop/" : type === "blog" ? "/blog/" : type === "category" ? "/collections/" : "/";

  if (type !== "page") normalized.slug = slugify(normalized.slug || name);
  if (type === "page") {
    normalized.slug = normalized.slug ? slugify(normalized.slug) : "";
    normalized.path = normalized.path || (normalized.slug ? `/${normalized.slug}` : "/");
    normalized.canonicalPath = normalized.canonicalPath || normalized.path;
  } else {
    normalized.canonicalPath = normalized.canonicalPath || `${pathPrefix}${normalized.slug}`;
  }

  normalized.metaTitle = normalized.metaTitle || `${name} Pakistan | LeatherCulture`;
  normalized.metaDescription = normalized.metaDescription || normalized.description || normalized.excerpt || `Explore ${name} at LeatherCulture Pakistan.`;
  normalized.keywords = normalized.keywords || `${name}, LeatherCulture Pakistan, leather fashion Pakistan`;
  return normalized;
}

// Orders take stock with a numeric comparison, so a stock typed into the admin is stored as a whole number.
function withNumericStock(variant) {
  return { ...variant, stock: Math.max(0, Math.floor(Number(variant && variant.stock) || 0)) };
}

function normalizeStoreData(data) {
  const normalized = normalizeStoreCategories(data);
  normalized.pages = (normalized.pages || []).map((item) => normalizeSeo(item, "page"));
  normalized.categories = (normalized.categories || []).map((item) => normalizeSeo(item, "category"));
  normalized.products = (normalized.products || []).map((item) => normalizeSeo(Array.isArray(item.variants) ? { ...item, variants: item.variants.map(withNumericStock) } : item, "product"));
  normalized.blogPosts = (normalized.blogPosts || []).map((item) => normalizeSeo(item, "blog"));
  normalized.banners = (normalized.banners || []).map((item, index) => ({ ...item, id: item.id || slugify(item.label || item.title || `banner-${index + 1}`) }));
  return normalized;
}

async function replaceCollection(name, items) {
  const collection = collections[name];
  const now = new Date();
  const ids = items.map((item, index) => recordId(item, name, index));

  if (items.length) {
    await collection.bulkWrite(
      items.map((item, index) => {
        const id = recordId(item, name, index);
        // Records inserted by scripts can carry a generated _id, so match on either key.
        return {
          updateOne: {
            filter: { $or: [{ _id: id }, { id }] },
            update: {
              $set: {
                ...item,
                id,
                order: index,
                updatedAt: now
              },
              $setOnInsert: { _id: id, createdAt: now }
            },
            upsert: true
          }
        };
      })
    );
  }

  await collection.deleteMany({ _id: { $nin: ids }, id: { $nin: ids } });
}

async function seedCollection(name, items) {
  if (await collections[name].estimatedDocumentCount()) return;
  await replaceCollection(name, items);
}

async function ensureDefaultRecords(name, items) {
  if (!items.length) return;
  const now = new Date();
  await collections[name].bulkWrite(
    items.map((item, index) => {
      const id = recordId(item, name, index);
      return {
        updateOne: {
          filter: { _id: id },
          update: {
            $setOnInsert: {
              ...item,
              id,
              order: index,
              createdAt: now,
              updatedAt: now
            }
          },
          upsert: true
        }
      };
    })
  );
}

async function backfillProductVariants() {
  const defaultsById = new Map(defaultSettings.products.map((product) => [product.id, product]));
  const products = await collections.products.find({}).toArray();
  const writes = products
    .map((product) => {
      const fallback = defaultsById.get(product.id) || defaultsById.get(product.slug);
      if (product.variants && product.variants.length) {
        // older saves stored stock as typed text
        if (product.variants.every((variant) => Number.isInteger(variant.stock) && variant.stock >= 0)) return null;
        return { updateOne: { filter: { _id: product._id }, update: { $set: { variants: product.variants.map(withNumericStock) } } } };
      }
      return {
        updateOne: {
          filter: { _id: product._id },
          update: {
            $set: {
              variants: fallback?.variants || [
                {
                  id: "default",
                  name: "Default",
                  color: "#111111",
                  sku: `${String(product.slug || product.id || "product").toUpperCase()}-DEFAULT`,
                  stock: 0,
                  image: product.image || "",
                  alt: product.alt || product.name || "",
                  enabled: true
                }
              ],
              updatedAt: new Date()
            }
          }
        }
      };
    })
    .filter(Boolean);
  if (writes.length) await collections.products.bulkWrite(writes);
}

async function backfillSeoFields() {
  const jobs = [
    ["pages", defaultSettings.pages, "page"],
    ["categories", defaultSettings.categories, "category"],
    ["products", defaultSettings.products, "product"],
    ["blogs", defaultSettings.blogPosts, "blog"]
  ];

  for (const [name, defaults, type] of jobs) {
    const defaultsById = new Map(defaults.map((item) => [item.id, item]));
    const records = await collections[name].find({}).toArray();
    const writes = records.map((record) => {
      const fallback = defaultsById.get(record.id) || defaultsById.get(record.slug) || {};
      const normalized = normalizeSeo({ ...fallback, ...record }, type);
      const set = Object.fromEntries(
        Object.entries({
          slug: normalized.slug,
          path: normalized.path,
          canonicalPath: normalized.canonicalPath,
          metaTitle: normalized.metaTitle,
          metaDescription: normalized.metaDescription,
          keywords: normalized.keywords,
          description: normalized.description,
          excerpt: normalized.excerpt,
          updatedAt: new Date()
        }).filter(([, value]) => value !== undefined)
      );
      return {
        updateOne: {
          filter: { _id: record._id },
          update: { $set: set }
        }
      };
    });
    if (writes.length) await collections[name].bulkWrite(writes);
  }
}

async function publicRecords(name, filter = {}) {
  return (await collections[name].find(filter).sort({ order: 1, name: 1, title: 1 }).toArray()).map(publicRecord);
}

async function connectDb() {
  if (!mongoUri) throw new Error("MONGODB_URI is missing in .env");

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 20, maxConnecting: 2, waitQueueTimeoutMS: 5000 });
  let lastError = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      await client.connect();
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  if (lastError) throw lastError;
  const db = client.db(mongoDbName);
  collections.settings = db.collection(collectionNames.settings);
  collections.products = db.collection(collectionNames.products);
  collections.categories = db.collection(collectionNames.categories);
  collections.banners = db.collection(collectionNames.banners);
  collections.blogs = db.collection(collectionNames.blogs);
  collections.pages = db.collection(collectionNames.pages);
  collections.orders = db.collection(collectionNames.orders);
  collections.mail = db.collection(collectionNames.mail);
  collections.mailConfig = db.collection(collectionNames.mailConfig);
  collections.reviews = db.collection(collectionNames.reviews);
  collections.customers = db.collection(collectionNames.customers);
  collections.customerSessions = db.collection(collectionNames.customerSessions);
  collections.customerRateLimits = db.collection(collectionNames.customerRateLimits);
  await customerAccounts.initialize();
  await collections.orders.createIndex({ createdAt: -1 });
  await collections.orders.createIndex({ id: 1 }, { unique: true });
  await Promise.all([
    collections.mail.createIndex({ id: 1 }, { unique: true }),
    // the outbox key is what stops a second "delivered" click sending a second email
    collections.mail.createIndex({ dedupeKey: 1 }, { unique: true }),
    collections.mail.createIndex({ status: 1, nextAttemptAt: 1 }),
    collections.mail.createIndex({ createdAt: -1 }),
    collections.reviews.createIndex({ id: 1 }, { unique: true }),
    collections.reviews.createIndex({ orderId: 1 }, { unique: true, sparse: true }),
    collections.reviews.createIndex({ status: 1, createdAt: -1 })
  ]);

  await Promise.all([
    collections.pages.createIndex({ path: 1 }, { unique: true }),
    collections.pages.createIndex({ slug: 1 }),
    collections.products.createIndex({ slug: 1 }, { unique: true }),
    collections.categories.createIndex({ slug: 1 }, { unique: true }),
    collections.blogs.createIndex({ slug: 1 }, { unique: true }),
    collections.banners.createIndex({ id: 1 }),
    collections.products.createIndex({ category: 1 }),
    collections.blogs.createIndex({ status: 1, date: -1 })
  ]);

  const existing = await collections.settings.findOne({ _id: settingsDocumentId });
  if (!existing) {
    await writeSettings(defaultSettings);
    await ensureDefaultRecords("products", require("./lib/jacket-collection"));
    return;
  }

  // revision is only ever incremented, never rewritten
  const { revision, ...legacy } = publicSettings(existing);
  await collections.settings.updateOne(
    { _id: settingsDocumentId },
    { $set: { ...settingsOnly(legacy), updatedAt: new Date() }, $unset: { banners: "", categories: "", products: "", blogPosts: "" } }
  );

  await Promise.all([
    seedCollection("pages", legacy.pages || defaultSettings.pages),
    seedCollection("banners", legacy.banners || defaultSettings.banners),
    seedCollection("categories", legacy.categories || defaultSettings.categories),
    seedCollection("products", legacy.products || defaultSettings.products),
    seedCollection("blogs", legacy.blogPosts || defaultSettings.blogPosts)
  ]);

  await Promise.all([
    ensureDefaultRecords("pages", defaultSettings.pages),
    ensureDefaultRecords("banners", defaultSettings.banners),
    ensureDefaultRecords("categories", defaultSettings.categories),
    ensureDefaultRecords("products", defaultSettings.products),
    ensureDefaultRecords("products", require("./lib/jacket-collection")),
    ensureDefaultRecords("blogs", defaultSettings.blogPosts)
  ]);

  await backfillProductVariants();
  await backfillSeoFields();
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (!origin) return;
  if (allowedOrigins.has(origin) || allowedOrigins.has("*")) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-credentials", "true");
    res.setHeader("access-control-allow-methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader("access-control-allow-headers", "Content-Type");
    res.setHeader("vary", "Origin");
  }
}

function writeJson(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex"
  });
  res.end(JSON.stringify(payload, null, 2));
}

function readBody(req, maxBytes = 15_000_000) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > maxBytes) {
        req.destroy();
        reject(new Error("Body too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        return index === -1 ? [part, ""] : [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
      })
  );
}

// sessions maps a token to its expiry time
function isAdmin(req) {
  const token = parseCookies(req)[adminCookieName];
  const expiresAt = token && sessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt > Date.now()) return true;
  sessions.delete(token);
  return false;
}

function pruneAdminSessions() {
  const now = Date.now();
  for (const [token, expiresAt] of sessions) if (expiresAt <= now) sessions.delete(token);
}

function passwordMatches(candidate) {
  if (!adminPassword || typeof candidate !== "string") return false;
  const digestOf = (value) => crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(digestOf(candidate), digestOf(adminPassword));
}

// Fixed-window counters kept in memory; a window is dropped once it has ended.
function windowCounter(windowMs) {
  const windows = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of windows) if (entry.resetAt <= now) windows.delete(key);
  }, windowMs).unref();
  function current(key) {
    const now = Date.now();
    let entry = windows.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      windows.set(key, entry);
    }
    return entry;
  }
  return { hit: (key) => ++current(key).count, count: (key) => current(key).count };
}

// Failed admin logins: per connecting address, plus a global ceiling against distributed guessing.
const adminLoginFailures = windowCounter(15 * 60 * 1000);
function adminLoginBlocked(req) {
  return adminLoginFailures.count(`peer:${peerIp(req)}`) >= 10 || adminLoginFailures.count("all") >= 100;
}
function recordAdminLoginFailure(req) {
  adminLoginFailures.hit(`peer:${peerIp(req)}`);
  adminLoginFailures.hit("all");
}

// Admin calls come from the admin page itself or a storefront domain. Browsers always send Origin on
// cross-site POST/PUT/DELETE, so forms and scripts on other sites cannot use the admin cookie.
function trustedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  try {
    return new URL(origin).host === String(req.headers["x-forwarded-host"] || req.headers.host || "");
  } catch (error) {
    return false;
  }
}

function setSessionCookie(res, token) {
  const attributes = crossSiteCookies ? "HttpOnly; Secure; SameSite=None; Path=/; Max-Age=28800" : "HttpOnly; SameSite=Lax; Path=/; Max-Age=28800";
  res.setHeader("set-cookie", `${adminCookieName}=${encodeURIComponent(token)}; ${attributes}`);
}

function clearSessionCookie(res) {
  const attributes = crossSiteCookies ? "HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0" : "HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
  res.setHeader("set-cookie", `${adminCookieName}=; ${attributes}`);
}

function jsonWithCookie(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(payload, null, 2));
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function saveUpload(payload) {
  const { filename, dataUrl } = payload || {};
  if (!dataUrl || !dataUrl.startsWith("data:")) throw new Error("Invalid image upload");

  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,(.+)$/);
  if (!match) throw new Error("Only png, jpg, webp, and svg images are allowed");

  const ext = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/svg+xml": ".svg"
  }[match[1]];

  fs.mkdirSync(uploadDir, { recursive: true });
  const base = slugify(path.basename(filename || "upload", path.extname(filename || ""))) || "upload";
  const storedName = `${Date.now()}-${base}${ext}`;
  const storedPath = path.join(uploadDir, storedName);
  fs.writeFileSync(storedPath, Buffer.from(match[2], "base64"));
  return `/assets/uploads/${storedName}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function originFor(req) {
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return process.env.SITE_URL || `${protocol}://${host}`;
}

function absoluteUrl(req, pathname) {
  return new URL(pathname || "/", originFor(req)).toString();
}

// Canonical links, sitemap entries and social tags always name the public storefront, even when the
// page is rendered by this backend on its own hostname.
function canonicalUrl(pathname) {
  return new URL(pathname || "/", canonicalSite()).toString();
}

// Render also serves this app on *.onrender.com. Pages there would compete with the real storefront in
// search, so page requests on any other hostname are sent to the public site with a permanent redirect.
const redirectForeignHosts = !staging && (Boolean(process.env.RENDER) || process.env.REDIRECT_TO_PUBLIC_SITE === "true");
function isForeignHost(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase().split(":")[0];
  const publicHost = new URL(canonicalSite()).hostname.toLowerCase();
  return Boolean(host) && host !== publicHost && host !== publicHost.replace(/^www\./, "");
}
function isPageRequest(pathname) {
  if (pathname === "/llms.txt") return true;
  return !/^\/(api|admin|assets|health)(\/|$)/.test(pathname) && !/\.(?:m?js|css|json|png|jpe?g|webp|gif|svg|ico|avif|woff2|mp4|framercms|txt)$/i.test(pathname);
}

function metaTags({ title, description, keywords, canonicalPath, image }, req) {
  const canonical = canonicalUrl(canonicalPath || "/");
  return `
    <meta name="description" content="${escapeHtml(description || "")}">
    <meta name="keywords" content="${escapeHtml(keywords || "")}">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <meta property="og:title" content="${escapeHtml(title || "")}">
    <meta property="og:description" content="${escapeHtml(description || "")}">
    <meta property="og:url" content="${escapeHtml(canonical)}">
    ${image ? `<meta property="og:image" content="${escapeHtml(canonicalUrl(image))}">` : ""}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title || "")}">
    <meta name="twitter:description" content="${escapeHtml(description || "")}">
  `;
}

async function sitemap(req) {
  const [settings, blogs] = await Promise.all([
    readSettings(),
    publicRecords("blogs", { status: "published" })
  ]);
  const products = (settings.products || []).filter(product => product.enabled !== false);
  // Only list routes that this application actually serves. Admin page settings can contain
  // drafts or legacy paths, neither of which belongs in a public sitemap.
  const publicPages = ["/", "/about", "/shop", "/blog", "/contact"];
  const validSlug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value || ""));
  const date = value => {
    const parsed = new Date(value || "");
    return Number.isNaN(parsed.valueOf()) ? "" : parsed.toISOString().slice(0, 10);
  };
  const entries = [
    ...publicPages.map(pathname => [pathname]),
    ...(settings.categories || []).filter(category => categoryIsIndexable(settings, category)).map(category => [`/collections/${category.slug}`]),
    ...products.filter(product => validSlug(product.slug)).map(product => [`/shop/${product.slug}`, date(product.updatedAt || product.createdAt)]),
    ...blogs.filter(blog => validSlug(blog.slug)).map(blog => [`/blog/${blog.slug}`, date(blog.dateModified || blog.date || blog.updatedAt || blog.createdAt)]),
    ...Object.values(policyPaths).map(pathname => [pathname])
  ];
  const seen = new Set();
  const urls = entries.filter(([pathname]) => !seen.has(pathname) && seen.add(pathname));

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([pathname, lastmod]) => `  <url><loc>${escapeHtml(canonicalUrl(pathname))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`;
}

function pageForPath(settings, pathname) {
  const clean = (pathname || "/").replace(/\/$/, "") || "/";
  return (settings.pages || []).find((page) => {
    const pagePath = (page.path || page.canonicalPath || "/").replace(/\/$/, "") || "/";
    return pagePath === clean;
  });
}

function injectStaticMeta(html, page, req) {
  if (!page) return html;
  const title = page.metaTitle || page.heading || page.name;
  const meta = metaTags(
    {
      title,
      description: page.metaDescription || page.excerpt,
      keywords: page.keywords,
      canonicalPath: page.canonicalPath || page.path
    },
    req
  );
  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/\s*<meta (?:name|property)="(?:description|keywords|og:title|og:description|og:url|twitter:card|twitter:title|twitter:description)"[^>]*>/gi, "")
    .replace(/\s*<link rel="canonical"[^>]*>/i, "")
    .replace(/<head>/i, `<head>${meta}`);
}


const { renderProductPage } = require("./lib/product-renderer");

function parsePrice(value) {
  const match = String(value || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function publicOrder(document) {
  const { _id, stockReserved, stockReleased, ...order } = document || {};
  return order;
}

function orderId() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `LC-${stamp}${rand}`;
}

// 20 an hour per shopper, and 200 per connecting hop so a forged X-Forwarded-For cannot lift the cap.
const orderAttempts = windowCounter(60 * 60 * 1000);
function orderRateLimited(req) {
  const perClient = orderAttempts.hit(`client:${clientIp(req)}`);
  const perPeer = orderAttempts.hit(`peer:${peerIp(req)}`);
  return perClient > 20 || perPeer > 200;
}

/* ---------- stock ---------- */

// The admin edits stock through whole-settings saves, so every stock change also bumps the settings
// revision; a save from a page loaded before the change is then refused instead of restoring old stock.
async function bumpSettingsRevision() {
  await collections.settings.updateOne({ _id: settingsDocumentId }, { $inc: { revision: 1 } });
}

function stockError(line) {
  const label = `${line.name}${line.variantName ? ` (${line.variantName})` : ""}`;
  return Object.assign(new Error(`Sorry, ${label} does not have enough stock for this quantity. Please update your cart.`), { status: 409 });
}

/** Takes each line out of stock atomically; if any line is short, the ones already taken are put back. */
async function reserveStock(lines) {
  const taken = [];
  try {
    for (const line of lines) {
      const result = await collections.products.updateOne(
        { id: line.productId, variants: { $elemMatch: { id: line.variantId, stock: { $gte: line.qty } } } },
        { $inc: { "variants.$.stock": -line.qty } }
      );
      if (!result.modifiedCount) throw stockError(line);
      taken.push(line);
    }
  } catch (error) {
    await releaseStock(taken);
    throw error;
  }
  if (taken.length) await bumpSettingsRevision();
}

async function releaseStock(lines) {
  for (const line of lines) {
    await collections.products.updateOne({ id: line.productId, "variants.id": line.variantId }, { $inc: { "variants.$.stock": line.qty } });
  }
  if (lines.length) await bumpSettingsRevision();
}

/** Cancelling returns an order's stock once; reopening a cancelled order takes it again. */
async function syncOrderStock(order, nextStatus) {
  const lines = order.stockReserved || [];
  if (!lines.length || nextStatus === order.status) return;
  if (nextStatus === "cancelled") {
    const claimed = await collections.orders.updateOne({ id: order.id, stockReleased: { $ne: true } }, { $set: { stockReleased: true } });
    if (claimed.modifiedCount) await releaseStock(lines);
  } else if (order.status === "cancelled") {
    const claimed = await collections.orders.updateOne({ id: order.id, stockReleased: true }, { $set: { stockReleased: false } });
    if (!claimed.modifiedCount) return;
    try {
      await reserveStock(lines);
    } catch (error) {
      await collections.orders.updateOne({ id: order.id }, { $set: { stockReleased: true } });
      if (error.status === 409) error.message = `Not enough stock to reopen this order. ${error.message.replace(/ Please update your cart\.$/, "")}`;
      throw error;
    }
  }
}

function cleanText(value, max = 200) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

async function createOrder(body, account = null) {
  const settings = await readSettings();
  const checkout = settings.checkout || {};
  const customer = {
    name: cleanText(body.customer && body.customer.name, 80),
    phone: cleanText(body.customer && body.customer.phone, 30),
    email: account ? account.email : cleanText(body.customer && body.customer.email, 120).toLowerCase(),
    address: cleanText(body.customer && body.customer.address, 300),
    city: cleanText(body.customer && body.customer.city, 60),
    notes: cleanText(body.customer && body.customer.notes, 500)
  };
  if (customer.name.length < 2) throw Object.assign(new Error("Please enter your name."), { status: 400 });
  if (!/\d{7,}/.test(customer.phone.replace(/[^\d]/g, ""))) throw Object.assign(new Error("Please enter a valid phone number."), { status: 400 });
  if (customer.address.length < 6) throw Object.assign(new Error("Please enter your delivery address."), { status: 400 });
  if (customer.city.length < 2) throw Object.assign(new Error("Please enter your city."), { status: 400 });
  if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw Object.assign(new Error("Please enter a valid email address."), { status: 400 });

  const requested = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  if (!requested.length) throw Object.assign(new Error("Your cart is empty."), { status: 400 });
  const items = [];
  const stockLines = [];
  for (const line of requested) {
    const slug = cleanText(line.slug, 120);
    const product = (settings.products || []).find((item) => item.enabled !== false && (item.slug === slug || item.id === slug));
    if (!product) continue;
    const variant = (product.variants || []).find((item) => item.id === line.variantId || item.name === line.variantId);
    const qty = Math.min(20, Math.max(1, Math.round(Number(line.qty) || 1)));
    const unitPrice = parsePrice(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw Object.assign(new Error("This product is not ready to order yet."), { status: 400 });
    if ((product.variants || []).length && (!variant || variant.enabled === false)) throw Object.assign(new Error("Please choose an available product option."), { status: 400 });
    items.push({
      slug: product.slug || product.id,
      name: product.name,
      variantId: variant ? variant.id : "",
      variantName: variant ? variant.name : "",
      sku: variant ? variant.sku || "" : "",
      image: (variant && variant.image) || product.image || "",
      qty,
      unitPrice,
      lineTotal: unitPrice * qty
    });
    if (variant) stockLines.push({ productId: product.id, variantId: variant.id, qty, name: product.name, variantName: variant.name });
  }
  if (!items.length) throw Object.assign(new Error("These products are no longer available."), { status: 400 });

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const freeFrom = Number(checkout.freeShippingFrom) || 0;
  const shipping = freeFrom && subtotal >= freeFrom ? 0 : Number(checkout.shippingFee) || 0;
  const order = {
    ...(account ? { customerId: account.id } : {}),
    id: orderId(),
    status: "new",
    payment: "cod",
    currency: checkout.currency || "Rs",
    customer,
    items,
    subtotal,
    shipping,
    total: subtotal + shipping,
    stockReserved: stockLines,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  await reserveStock(stockLines);
  try {
    await collections.orders.insertOne(order);
  } catch (error) {
    await releaseStock(stockLines);
    throw error;
  }
  // Queued, never awaited: a slow SMTP host must not hold up the customer's checkout.
  queueOrderEmails(order).catch((error) => console.error("mail: order emails failed to queue", error && error.message));
  return publicOrder(order);
}

/* ---------- transactional email ---------- */

function publicSiteUrl() {
  return String(staging ? stagingConfig.siteOrigin : (process.env.PUBLIC_SITE_URL || "https://www.leatherculture.shop")).replace(/\/$/, "");
}

// getters, because the collections only exist once the Mongo connection is up
const mailer = createMailer({
  collection: {
    get outbox() { return collections.mail; },
    get config() { return collections.mailConfig; }
  },
  getSettings: () => readSettings(),
  siteUrl: publicSiteUrl,
  log: console
});

const customerAccounts = createCustomerAccounts({ collections, readBody, json: writeJson, parseCookies, origins: allowedOrigins, siteUrl: publicSiteUrl, mailer });

/** Confirmation to the customer and a heads-up to the shop. Never awaited by checkout. */
async function queueOrderEmails(order) {
  const config = await mailer.readConfig();
  const jobs = [];
  if (order.customer && order.customer.email) {
    jobs.push(mailer.queue({ template: "order_confirmation", to: order.customer.email, order }));
  }
  const settings = await readSettings();
  const admins = [...(config.adminRecipients || []), settings.checkout && settings.checkout.notifyEmail].filter(Boolean);
  if (admins.length) jobs.push(mailer.queue({ template: "order_admin", to: admins, order }));
  const results = await Promise.allSettled(jobs);
  results.forEach((result) => {
    if (result.status === "rejected") console.error("mail: could not queue order email", result.reason && result.reason.message);
  });
}

const STATUS_TEMPLATE = { shipped: "order_shipped", delivered: "order_delivered", cancelled: "order_cancelled" };

/** Fires when an admin moves an order forward. Delivered also schedules the review request. */
async function queueStatusEmails(order, previousStatus) {
  if (!order || order.status === previousStatus) return;
  const email = order.customer && order.customer.email;
  if (!email) return;
  const template = STATUS_TEMPLATE[order.status];
  try {
    if (template) await mailer.queue({ template, to: email, order });
    if (order.status === "delivered") {
      const config = await mailer.readConfig();
      const delayDays = Number(config.reviewDelayDays) || 0;
      await mailer.queue({
        template: "order_review",
        to: email,
        order,
        sendAt: new Date(Date.now() + delayDays * 24 * 60 * 60 * 1000)
      });
    }
  } catch (error) {
    console.error("mail: could not queue status email", error && error.message);
  }
}

/* ---------- customer reviews ---------- */

const { reviewProducts, reviewSelection, storefrontReview } = require("./lib/review-input");

function publicReview(document) {
  const { _id, email, ip, token, ...review } = document || {};
  return review;
}

async function createReview(body) {
  const orderId = cleanText(body.order, 40);
  const token = cleanText(body.token, 64);
  if (!orderId || token !== mailer.reviewToken(orderId)) {
    throw Object.assign(new Error("This review link is not valid. Please use the link from your email."), { status: 403 });
  }
  const order = await collections.orders.findOne({ id: orderId });
  if (!order) throw Object.assign(new Error("We could not find that order."), { status: 404 });

  const selected = reviewSelection(order, body);
  const text = cleanText(body.text, 1200);
  if (text.length < 15) throw Object.assign(new Error("Please write a few words about your order."), { status: 400 });

  const customer = order.customer || {};
  const review = {
    id: `RV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    orderId,
    rating: selected.rating,
    text,
    name: cleanText(body.name, 60) || String(customer.name || "Customer").trim().split(/\s+/)[0],
    city: cleanText(body.city, 60) || customer.city || "",
    email: customer.email || "",
    product: selected.product,
    productSlug: selected.productSlug,
    status: "pending",
    verified: true,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  try {
    await collections.reviews.insertOne(review);
  } catch (error) {
    if (error && error.code === 11000) {
      throw Object.assign(new Error("Thanks - we already have your review for this order."), { status: 409 });
    }
    throw error;
  }
  return publicReview(review);
}

// The app root also holds server code, scripts and .env, so only these top-level entries are served.
const publicEntries = new Set([
  "index.html", "404.html", "llms.txt", "analytics.js", "cart.js", "site-config.js", "store-override.js", "store.css", "brand-override.css", "_next",
  "about", "account", "admin", "assets", "blog", "cart", "checkout", "contact", "order", "review", "shop"
]);

function safeFileFor(urlPath) {
  let requestPath = decodeURIComponent(urlPath);
  if (requestPath === "/admin") requestPath = "/admin/";
  if (requestPath.endsWith("/")) requestPath += "index.html";

  let file = path.normalize(path.join(root, requestPath));
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null;
  const parts = relative.split(path.sep);
  if (!publicEntries.has(parts[0]) || parts.some((part) => part.startsWith("."))) return null;
  // Clean URLs: /shop/slug -> /shop/slug/index.html
  if (!path.extname(file) && fs.existsSync(path.join(file, "index.html"))) file = path.join(file, "index.html");
  return file;
}

async function requestHandler(req, res) {
  try {
    if (staging) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store');
      if (!require('./lib/staging-backend-safety').authorizedStagingRequest(req.headers.authorization, stagingConfig)) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Staging"');
        res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Staging authentication required.');
        return;
      }
    }
    setCorsHeaders(req, res);
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    if (redirectForeignHosts && (req.method === "GET" || req.method === "HEAD") && isForeignHost(req) && isPageRequest(url.pathname)) {
      res.writeHead(301, { location: canonicalUrl(`${url.pathname}${url.search}`), "cache-control": "public, max-age=86400" });
      res.end();
      return;
    }

    const adminWrite = !["GET", "HEAD"].includes(req.method) && (url.pathname.startsWith("/api/admin/") || url.pathname === "/api/storefront/settings");
    if (adminWrite) {
      if (!trustedOrigin(req)) return writeJson(res, 403, { message: "This request is not allowed." });
      const hasBody = Number(req.headers["content-length"] || 0) > 0 || Boolean(req.headers["transfer-encoding"]);
      if (hasBody && !String(req.headers["content-type"] || "").startsWith("application/json")) return writeJson(res, 415, { message: "Use a JSON request." });
    }

    if (url.pathname.startsWith("/api/account/")) {
      await ensureDbReady();
      await customerAccounts.handle(req, res, url);
      return;
    }

    if (url.pathname === "/health" && req.method === "GET") {
      return writeJson(res, 200, {
        ok: true,
        ...(staging ? { environment: 'staging' } : {}),
        database: dbError ? "error" : collections.settings ? "connected" : "connecting",
        message: dbError ? dbError.message : "Service is running"
      });
    }

    if (url.pathname === "/api/storefront/settings" && req.method === "GET") {
      await ensureDbReady();
      const settings = await readSettings();
      // Admin must receive the unmodified records for safe whole-settings edits.
      if (isAdmin(req)) return writeJson(res, 200, settings);
      const result = publicSettingsPayload(clarifyPublicStoreClaims(settings));
      const candidates = new Set([...(settings.blogPosts || []).filter(item => item.status === "published").map(item => item.slug), ...staticBlogOverrides]);
      const conflicts = [];
      result.blogPosts = [];
      for (const slug of candidates) {
        // The storefront only needs article metadata here; full bodies stay on
        // /api/storefront/blogs and on each article page.
        try { const post = resolvePublishedArticle(settings.blogPosts || [], slug); if (post) result.blogPosts.push(storefrontBlogPost(post)); }
        catch (error) { conflicts.push(slug); console.error(`Public blog ${slug} excluded due to conflict: ${error.message}`); }
      }
      if (conflicts.length) res.setHeader("x-lc-blog-conflicts", conflicts.join(","));
      return writeJson(res, 200, result);
    }

    if (url.pathname === "/robots.txt" && req.method === "GET") {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      // The backend hostname only answers with redirects, the admin and the API; the storefront's own
      // robots.txt and sitemap live on the public site.
      if (redirectForeignHosts && isForeignHost(req)) return res.end("User-agent: *\nDisallow: /api/\nDisallow: /admin\n");
      res.end(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /account/\nAllow: /account/nav.css\nDisallow: /cart/\nDisallow: /checkout/\nDisallow: /order/\nDisallow: /review/\n\nSitemap: ${canonicalUrl("/sitemap.xml")}\n`);
      return;
    }

    const policy = Object.entries(policyPaths).find(([, pathname]) => pathname === url.pathname);
    if (policy && req.method === "GET") {
      await ensureDbReady();
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" });
      res.end(renderPolicyPage(policy[0], await readSettings()));
      return;
    }

    if (url.pathname === "/sitemap.xml" && req.method === "GET") {
      await ensureDbReady();
      res.writeHead(200, { "content-type": "application/xml; charset=utf-8" });
      res.end(await sitemap(req));
      return;
    }

    if (url.pathname === "/api/storefront/pages" && req.method === "GET") {
      await ensureDbReady();
      return writeJson(res, 200, await publicRecords("pages", { enabled: { $ne: false } }));
    }

    if (url.pathname === "/api/storefront/products" && req.method === "GET") {
      await ensureDbReady();
      return writeJson(res, 200, (await publicRecords("products", { enabled: { $ne: false } })).map(publicProduct));
    }

    if (url.pathname === "/api/storefront/categories" && req.method === "GET") {
      await ensureDbReady();
      const settings = await readSettings();
      return writeJson(res, 200, (settings.categories || []).filter(category => category.enabled !== false));
    }

    if (url.pathname === "/api/storefront/banners" && req.method === "GET") {
      await ensureDbReady();
      return writeJson(res, 200, await publicRecords("banners", { enabled: { $ne: false } }));
    }

    if (url.pathname === "/api/storefront/blogs" && req.method === "GET") {
      await ensureDbReady();
      return writeJson(res, 200, resolvePublishedArticles(await publicRecords("blogs", { status: "published" })));
    }

    if (url.pathname.startsWith("/blog/") && req.method === "GET") {
      await ensureDbReady();
      const slug = url.pathname.split("/").filter(Boolean)[1];
      const settings = await readSettings();
      const sourcePosts = settings.blogPosts || [];
      // An unrelated article's CMS conflict must not take this article offline.
      // The requested article still fails closed on its own conflict.
      const post = resolvePublishedArticle(sourcePosts, slug);
      if (post) {
        const candidates = new Set([...sourcePosts.filter(item => item.status === "published").map(item => item.slug), ...staticBlogOverrides]);
        settings.blogPosts = [];
        for (const candidate of candidates) {
          try {
            const item = candidate === slug ? post : resolvePublishedArticle(sourcePosts, candidate);
            if (item) settings.blogPosts.push(item);
          } catch (error) {
            console.error(`Blog article ${candidate} excluded from related content: ${error.message}`);
          }
        }
      }
      if (post) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" });
        res.end(renderBlogPost(post, settings, req));
        return;
      }
    }

    if (url.pathname.startsWith("/collections/") && req.method === "GET") {
      await ensureDbReady();
      const collectionPath = url.pathname.split("/").filter(Boolean);
      const slug = collectionPath.length === 2 && collectionPath[0] === "collections" ? collectionPath[1] : "";
      const settings = await readSettings();
      const category = (settings.categories || []).find(item => item.enabled !== false && item.slug === slug);
      if (category) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" });
        res.end(renderCategoryPage(category, settings));
        return;
      }
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Collection not found");
      return;
    }

    // "/shop/" has no slug and falls through to the static shop page
    const slug = url.pathname.startsWith("/shop/") && req.method === "GET" ? url.pathname.split("/").filter(Boolean)[1] : "";
    if (slug) {
      await ensureDbReady();
      const product = await collections.products.findOne({ slug, enabled: { $ne: false } });
      if (product) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" });
        const settings = await readSettings();
        settings.productReviews = (await collections.reviews.find({ status: "approved", verified: true, productSlug: slug }).sort({ createdAt: -1 }).toArray()).map(storefrontReview);
        res.end(renderProductPage(publicProduct(publicRecord(product)), settings, req));
        return;
      }
      // Retired source templates must never make an unavailable product page
      // visible again on the backend host.
      res.writeHead(302, { location: "/shop" });
      res.end();
      return;
    }

    if (url.pathname === "/api/admin/login" && req.method === "POST") {
      if (!adminPassword) return writeJson(res, 503, { message: "Admin login is disabled until ADMIN_PASSWORD is set on the server." });
      if (adminLoginBlocked(req)) return writeJson(res, 429, { message: "Too many failed attempts. Please try again in 15 minutes." });
      const body = JSON.parse(await readBody(req, 16384) || "{}");
      if (!passwordMatches(body.password)) {
        recordAdminLoginFailure(req);
        return writeJson(res, 401, { message: "Invalid password" });
      }
      pruneAdminSessions();
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, Date.now() + ADMIN_SESSION_MS);
      setSessionCookie(res, token);
      return jsonWithCookie(res, 200, { ok: true });
    }

    if (url.pathname === "/api/admin/logout" && req.method === "POST") {
      await ensureDbReady();
      const token = parseCookies(req)[adminCookieName];
      if (token) sessions.delete(token);
      clearSessionCookie(res);
      return jsonWithCookie(res, 200, { ok: true });
    }

    if (url.pathname === "/api/admin/me" && req.method === "GET") {
      await ensureDbReady();
      return writeJson(res, isAdmin(req) ? 200 : 401, { authenticated: isAdmin(req) });
    }

    if (url.pathname === "/api/orders" && req.method === "POST") {
      if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) return writeJson(res, 403, { message: "This request is not allowed." });
      if (!String(req.headers["content-type"] || "").startsWith("application/json")) return writeJson(res, 415, { message: "Use a JSON request." });
      await ensureDbReady();
      if (orderRateLimited(req)) return writeJson(res, 429, { message: "Too many orders from this connection. Please try again later." });
      try {
        const body = JSON.parse(await readBody(req) || "{}");
        return writeJson(res, 201, { ok: true, order: await createOrder(body, await customerAccounts.authenticated(req)) });
      } catch (error) {
        return writeJson(res, error.status || 500, { message: error.message || "Could not place the order." });
      }
    }

    if (url.pathname === "/api/admin/orders" && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const orders = await collections.orders.find({}).sort({ createdAt: -1 }).limit(500).toArray();
      return writeJson(res, 200, orders.map(publicOrder));
    }
    if (url.pathname === "/api/admin/customers" && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const customers = await collections.customers.find({}, { projection: { passwordHash: 0, verification: 0, reset: 0 } }).sort({ createdAt: -1 }).limit(500).toArray();
      return writeJson(res, 200, customers.map(({ _id, ...customer }) => customer));
    }

    const customerResend = url.pathname.match(/^\/api\/admin\/customers\/([A-Za-z0-9-]+)\/resend-verification$/);
    if (customerResend && req.method === "POST") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      try {
        const result = await customerAccounts.resendVerification(customerResend[1]);
        if (result.reason === "already-verified") return writeJson(res, 200, { ok: true, message: "That address is already verified." });
        if (!result.sent) return writeJson(res, 503, { message: "Email delivery is switched off, so no code was sent." });
        return writeJson(res, 200, { ok: true, message: `A new code is on its way to ${result.email}.` });
      } catch (error) {
        return writeJson(res, error.status || 500, { message: error.message || "Could not send the code." });
      }
    }

    const orderMatch = url.pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)$/);
    if (orderMatch && req.method === "PUT") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      const allowed = ["new", "confirmed", "shipped", "delivered", "cancelled"];
      const previous = await collections.orders.findOne({ id: orderMatch[1] });
      if (!previous) return writeJson(res, 404, { message: "Order not found" });
      const update = { updatedAt: new Date() };
      if (allowed.includes(body.status)) update.status = body.status;
      if (typeof body.adminNote === "string") update.adminNote = cleanText(body.adminNote, 1000);
      if (typeof body.courier === "string") update.courier = cleanText(body.courier, 60);
      if (typeof body.trackingNumber === "string") update.trackingNumber = cleanText(body.trackingNumber, 60);
      if (typeof body.trackingUrl === "string") update.trackingUrl = cleanText(body.trackingUrl, 300);
      if (typeof body.deliveryEstimate === "string") update.deliveryEstimate = cleanText(body.deliveryEstimate, 80);
      if (update.status && update.status !== previous.status) {
        try {
          await syncOrderStock(previous, update.status);
        } catch (error) {
          return writeJson(res, error.status || 500, { message: error.message || "Could not update stock for this order." });
        }
        update.history = [...(previous.history || []), { status: update.status, at: new Date() }].slice(-30);
      }
      await collections.orders.updateOne({ id: orderMatch[1] }, { $set: update });
      const order = await collections.orders.findOne({ id: orderMatch[1] });
      if (order && body.sendEmail !== false) {
        queueStatusEmails(order, previous.status).catch((error) => console.error("mail: status email failed", error && error.message));
      }
      return writeJson(res, order ? 200 : 404, order ? publicOrder(order) : { message: "Order not found" });
    }

    if (orderMatch && req.method === "DELETE") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const result = await collections.orders.deleteOne({ id: orderMatch[1] });
      return writeJson(res, result.deletedCount ? 200 : 404, { ok: Boolean(result.deletedCount) });
    }

    /* ---------- email settings, outbox and previews ---------- */

    if (url.pathname === "/api/admin/mail" && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      return writeJson(res, 200, {
        config: mailer.publicConfig(await mailer.readConfig(true)),
        health: await mailer.health(),
        defaults: require("./lib/email-templates").DEFAULT_COPY
      });
    }

    if (url.pathname === "/api/admin/mail" && req.method === "PUT") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      return writeJson(res, 200, { config: await mailer.writeConfig(body) });
    }

    if (url.pathname === "/api/admin/mail/verify" && req.method === "POST") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      return writeJson(res, 200, await mailer.verify());
    }

    if (url.pathname === "/api/admin/mail/test" && req.method === "POST") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      try {
        return writeJson(res, 200, await mailer.sendTest(body.to));
      } catch (error) {
        return writeJson(res, error.status || 502, { message: error.message || "Could not send the test email." });
      }
    }

    if (url.pathname === "/api/admin/mail/log" && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      return writeJson(res, 200, await mailer.list({ status: url.searchParams.get("status") || "", limit: 200 }));
    }

    const mailRetry = url.pathname.match(/^\/api\/admin\/mail\/([A-Za-z0-9-]+)\/retry$/);
    if (mailRetry && req.method === "POST") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      return writeJson(res, 200, await mailer.retry(mailRetry[1]));
    }

    const mailPreview = url.pathname.match(/^\/api\/admin\/mail\/preview\/([a-z_]+)$/);
    if (mailPreview && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const { html } = await mailer.preview(mailPreview[1]);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(html);
    }

    /* ---------- customer reviews ---------- */

    if (url.pathname === "/api/reviews/products" && req.method === "GET") {
      await ensureDbReady();
      res.setHeader("cache-control", "no-store");
      const orderId = cleanText(url.searchParams.get("order"), 40);
      if (!orderId || url.searchParams.get("t") !== mailer.reviewToken(orderId)) return writeJson(res, 403, { message: "Please use the review link from your email." });
      const order = await collections.orders.findOne({ id: orderId });
      if (!order) return writeJson(res, 404, { message: "Order not found" });
      if (order.status !== "delivered") return writeJson(res, 400, { message: "Reviews open after your order has been delivered." });
      return writeJson(res, 200, reviewProducts(order));
    }

    if (url.pathname === "/api/reviews" && req.method === "POST") {
      await ensureDbReady();
      if (orderRateLimited(req)) return writeJson(res, 429, { message: "Too many attempts. Please try again later." });
      try {
        const body = JSON.parse(await readBody(req) || "{}");
        return writeJson(res, 201, { ok: true, review: await createReview(body) });
      } catch (error) {
        return writeJson(res, error.status || 500, { message: error.message || "Could not save your review." });
      }
    }

    const orderLookup = url.pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
    if (orderLookup && req.method === "GET") {
      await ensureDbReady();
      const id = orderLookup[1];
      // the emailed link carries a signature, so an order number alone reveals nothing
      if (url.searchParams.get("t") !== mailer.orderToken(id)) {
        return writeJson(res, 403, { message: "This link is not valid. Please use the link from your email." });
      }
      const order = await collections.orders.findOne({ id });
      if (!order) return writeJson(res, 404, { message: "Order not found" });
      const { adminNote, ...rest } = publicOrder(order);
      return writeJson(res, 200, rest);
    }

    if (url.pathname === "/api/storefront/reviews" && req.method === "GET") {
      await ensureDbReady();
      const product = url.searchParams.get("product");
      const productsOnly = url.searchParams.get("scope") === "products";
      if (product !== null && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product)) return writeJson(res, 400, { message: "Invalid product" });
      const query = { status: "approved", ...(product ? { verified: true, productSlug: product } : productsOnly ? { verified: true, productSlug: { $type: "string", $ne: "" } } : {}) };
      const cursor = collections.reviews.find(query).sort({ createdAt: -1 });
      // Product averages use every approved review; the home-page carousel uses the latest 24.
      const rows = await (product || productsOnly ? cursor : cursor.limit(24)).toArray();
      res.setHeader("cache-control", "public, max-age=120");
      return writeJson(res, 200, rows.map(storefrontReview));
    }

    if (url.pathname === "/api/admin/reviews" && req.method === "GET") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const rows = await collections.reviews.find({}).sort({ createdAt: -1 }).limit(300).toArray();
      return writeJson(res, 200, rows.map(publicReview));
    }

    const reviewMatch = url.pathname.match(/^\/api\/admin\/reviews\/([A-Za-z0-9-]+)$/);
    if (reviewMatch && req.method === "PUT") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      const update = { updatedAt: new Date() };
      if (["pending", "approved", "hidden"].includes(body.status)) update.status = body.status;
      if (typeof body.text === "string") update.text = cleanText(body.text, 1200);
      if (typeof body.name === "string") update.name = cleanText(body.name, 60);
      if (typeof body.city === "string") update.city = cleanText(body.city, 60);
      if (typeof body.featured === "boolean") update.featured = body.featured;
      await collections.reviews.updateOne({ id: reviewMatch[1] }, { $set: update });
      const review = await collections.reviews.findOne({ id: reviewMatch[1] });
      return writeJson(res, review ? 200 : 404, review ? publicReview(review) : { message: "Review not found" });
    }

    if (reviewMatch && req.method === "DELETE") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const result = await collections.reviews.deleteOne({ id: reviewMatch[1] });
      return writeJson(res, result.deletedCount ? 200 : 404, { ok: Boolean(result.deletedCount) });
    }

    if (url.pathname === "/api/admin/upload" && req.method === "POST") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      return writeJson(res, 200, { url: absoluteUrl(req, saveUpload(body)) });
    }

    if (url.pathname === "/api/storefront/settings" && req.method === "PUT") {
      await ensureDbReady();
      if (!isAdmin(req)) return writeJson(res, 401, { message: "Please login again" });
      const body = JSON.parse(await readBody(req) || "{}");
      try {
        return writeJson(res, 200, await writeSettings(body, Number.isInteger(body.revision) ? body.revision : undefined));
      } catch (error) {
        if (error.status === 409) return writeJson(res, 409, { message: error.message });
        throw error;
      }
    }

    const file = safeFileFor(url.pathname);

    try {
      if (!file) throw new Error("Not a public file");
      let data = await fs.promises.readFile(file);
      const ext = path.extname(file).toLowerCase();
      if (ext === ".html") {
        try {
          await ensureDbReady();
          const settings = await readSettings();
          data = Buffer.from(injectStaticMeta(data.toString("utf8"), pageForPath(settings, url.pathname), req));
        } catch (error) {
          console.error(`Static HTML served without DB metadata: ${error.message}`);
        }
      }
      const cacheable = url.pathname.startsWith("/assets/") && ext !== ".html";
      const headers = {
        "content-type": mime[ext] || "application/octet-stream",
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
        "referrer-policy": "strict-origin-when-cross-origin",
        "cache-control": cacheable ? "public, max-age=31536000, immutable" : ext === ".html" ? "no-cache" : "public, max-age=86400",
        vary: "accept-encoding",
        ...(/^\/(?:admin|account|cart|checkout|order|review)(?:\/|$)/.test(url.pathname) ? { "x-robots-tag": "noindex, nofollow" } : {}),
        // Uploaded SVGs share this origin with the admin; opened directly they must not run script.
        ...(url.pathname.startsWith("/assets/uploads/") ? { "content-security-policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" } : {})
      };
      const compressible = /^(text\/|application\/(json|javascript|xml)|image\/svg)/.test(headers["content-type"]) || ext === ".framercms";
      const accepts = String(req.headers["accept-encoding"] || "").split(",").map((value) => value.trim().split(";")[0]);
      if (compressible && data.length > 1024 && accepts.includes("br")) {
        data = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
        headers["content-encoding"] = "br";
      } else if (compressible && data.length > 1024 && accepts.includes("gzip")) {
        data = zlib.gzipSync(data, { level: 6 });
        headers["content-encoding"] = "gzip";
      }
      res.writeHead(200, headers);
      res.end(data);
    } catch (error) {
      let body = "Not found";
      try {
        body = await fs.promises.readFile(path.join(root, "404.html"), "utf8");
      } catch (missing) {
        /* fall back to plain text */
      }
      res.writeHead(404, { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, follow" });
      res.end(body);
    }
  } catch (error) {
    writeJson(res, 500, { message: error.message || "Server error" });
  }
}

startDbConnection();

// The outbox worker only starts once Mongo is reachable, and stays idle until then.
ensureDbReady()
  .then(() => mailer.start())
  .catch((error) => console.error("mail: worker not started -", error && error.message));

if (process.env.VERCEL) {
  module.exports = requestHandler;
} else {
  const server = http.createServer(requestHandler);
  server.listen(port, () => {
    console.log(`LeatherCulture store: http://localhost:${port}`);
    console.log(`Admin panel: http://localhost:${port}/admin`);
  });
}
