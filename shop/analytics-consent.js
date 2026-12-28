/* Basic consent mode. No Google script or ping while undecided or denied. */
(() => {
  "use strict";
  const node = document.getElementById("lc-measurement");
  if (!node || window.LCMeasurement) return;
  const { id, catalogue } = JSON.parse(node.textContent);
  const key = "lc_analytics_choice_v1";
  const origin = "https://www.leatherculture.shop";
  const debug = window.LC_ANALYTICS_DEBUG === true;
  // Exact HTTPS origins exclude preview subdomains and development ports.
  // The explicit debug sink is memory-only, including in automated fixtures.
  const origins = new Set([origin, "https://leatherculture.shop"]);
  const allowed = () => origins.has(location.origin) && window.LC_ANALYTICS_TEST !== true &&
    (debug === (window.LC_ANALYTICS_DEBUG === true)) && (debug || !navigator.webdriver);
  if (!allowed()) return;
  const path = location.pathname.replace(/\/$/, "") || "/";
  if (!/^\/(?:shop(?:\/[a-z0-9-]+)?|collections\/[a-z0-9-]+|blog(?:\/[a-z0-9-]+)?|cart|checkout|about|contact|privacy-policy|terms)?$/.test(path)) return;
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  if (canonical ? ![...origins].some(host => canonical === host + path) : path.includes("/",1)) return;

  // Only approved external campaign values. Never copy arbitrary query strings.
  const campaigns = {
    utm_source: ["instagram","facebook","pinterest","whatsapp","google"],
    utm_medium: ["social","referral","cpc","paid_social"],
    utm_campaign: ["winter_jackets","jacket_fit","bag_guide"],
    utm_content: ["bio","story","post","pin"]
  };
  const query = new URLSearchParams(location.search);
  const safePage = () => allowed() && location.pathname === initialPath && location.search === initialQuery &&
    !location.hash && [...query].every(([k,v]) => Object.hasOwn(campaigns,k) && campaigns[k].includes(v) && query.getAll(k).length === 1);
  const initialPath = location.pathname, initialQuery = location.search;
  let referral = "", internal = false;
  try {
    const ref = new URL(document.referrer);
    internal = origins.has(ref.origin);
    if (ref.protocol === "https:" && !internal) referral = ref.origin + "/";
  } catch { /* direct visit */ }
  // No raw inbound URL, including a previous account path, in event fields.
  const page = {page_location: location.origin + path + (internal ? "" : initialQuery),
    page_referrer: referral, page_title: document.title};
  let choice = "", configured = false;
  try { choice = localStorage.getItem(key) || ""; } catch { /* session only */ }
  const denied = {ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"denied"};
  const active = () => configured && choice === "yes" && safePage() && !window["ga-disable-"+id];
  window.LCMeasurement = {active, catalogue, page};
  function load(src) {
    if (!active()) return;
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.referrerPolicy = "no-referrer";
    document.head.append(script);
  }
  function enable() {
    if (configured || !safePage() || choice !== "yes") return;
    configured = true;
    window["ga-disable-"+id] = false;
    if (!debug) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      window.gtag("consent","default",denied);
      window.gtag("consent","update",{analytics_storage:"granted"});
      window.gtag("js",new Date());
      window.gtag("config",id,{...page,send_page_view:true,allow_google_signals:false,allow_ad_personalization_signals:false});
      load("https://www.googletagmanager.com/gtag/js?id="+id);
    }
    if (debug || window.LC_ANALYTICS_ECOMMERCE === true) {
      load("/analytics.js?v=phase9");
      load("/shop/list-analytics.js?v=phase9");
    }
  }
  function decide(value, persist = true) {
    choice = value;
    if (persist) try { localStorage.setItem(key,value); } catch { /* session only */ }
    panel.hidden = true;
    if (value === "yes") { enable(); return; }
    window["ga-disable-"+id] = true;
    if (configured && !debug) window.gtag("consent","update",denied);
    try { localStorage.removeItem("lc_ga4_debug_purchase_v1"); localStorage.removeItem("lc_ga4_purchase_v1"); } catch { /* blocked */ }
    for (const pair of document.cookie.split(";")) {
      const name = pair.trim().split("=")[0];
      if (/^_ga(?:_[A-Za-z0-9]+)?$/.test(name)) for (const domain of ["", "; Domain="+location.hostname, "; Domain=leatherculture.shop"]) {
        document.cookie = name+"=; Path=/; Max-Age=0"+domain;
      }
    }
    if (configured) location.reload();
  }
  const panel = document.createElement("section");
  panel.setAttribute("aria-label","Analytics preferences");
  panel.style.cssText = "position:fixed;bottom:16px;left:16px;z-index:2147483646;box-sizing:border-box;width:min(390px,calc(100vw - 32px));background:#fff;color:#151515;padding:20px;border:1px solid #ddd;border-radius:16px;font:16px/1.5 system-ui;box-shadow:0 6px 32px #0002";
  panel.textContent = "Allow optional Google Analytics cookies to measure visits and shopping activity? You can change this choice in Analytics preferences. Shopping works either way.";
  panel.append(document.createElement("br"));
  function button(label,click) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.onclick = click;
    b.style.cssText = "font:inherit;cursor:pointer;background:transparent;color:inherit;border:1px solid currentColor;border-radius:24px;padding:8px 14px;margin:8px 6px 0 0";
    return b;
  }
  panel.append(button("Accept",()=>decide("yes")),button("Reject",()=>decide("no")));
  panel.hidden = ["yes","no"].includes(choice);
  const preferences = button("Analytics preferences",()=>{panel.hidden=false;panel.querySelector("button").focus();});
  (document.querySelector("footer") || document.body).append(preferences);
  document.body.append(panel);
  window.addEventListener("storage",e=>{if(e.key===key || e.key===null) decide(e.newValue==="yes"?"yes":"no",false);});
  window.addEventListener("pageshow",e=>{
    if (e.persisted) try { if (localStorage.getItem(key)!==choice) location.reload(); } catch { /* unavailable */ }
  });
  enable();
})();
