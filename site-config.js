// Unknown hosts use their own origin; a preview must never silently call the
// production API. Production storefront and backend retain their existing URL.
(() => {
  const host = window.location.hostname.toLowerCase().replace(/\.$/, "");
  const production = ["www.leatherculture.shop", "leatherculture.shop", "leatherculture.vercel.app", "leatherculture-backend.onrender.com"].includes(host);
  window.LEATHERCULTURE_API_BASE = production ? (window.LEATHERCULTURE_API_BASE || "https://leatherculture-backend.onrender.com") : "";
})();
