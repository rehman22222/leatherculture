/* Basic consent mode. No Google script or ping while undecided or denied. */
(function initConsent() {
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
  const home = location.pathname === "/" && document.querySelector(".lc-root");
  if (home && !home.dataset.lcHydrated) {
    window.addEventListener("lc:hydrated", initConsent, {once:true});
    return;
  }
  const path = location.pathname.replace(/\/$/, "") || "/";
  if (!/^\/(?:shop(?:\/[a-z0-9-]+)?|collections\/[a-z0-9-]+|blog(?:\/[a-z0-9-]+)?|cart|checkout|about|contact|privacy-policy|terms)?$/.test(path)) return;
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  if (canonical ? ![...origins].some(host => canonical === host + path) : path.includes("/",1)) return;

  // Eligibility and attribution are independent. Never send click identifiers,
  // search terms, raw fragments, arbitrary campaign strings or user-supplied titles.
  const campaigns = {
    utm_source: ["instagram","facebook","pinterest","whatsapp","google","newsletter","bing"],
    utm_medium: ["social","referral","cpc","paid_social","email","organic","shopping"],
    utm_campaign: ["winter_jackets","jacket_fit","bag_guide","newsletter","winter_sale"],
    utm_content: ["bio","story","post","pin","banner","header","footer"],
    utm_term: ["leather jacket","leather jackets","leather bags","black leather jacket"],
    utm_id: ["winter_jackets","jacket_fit","bag_guide","newsletter"]
  };
  const initialPath = location.pathname, initialQuery = location.search;
  const query = new URLSearchParams(initialQuery);
  const decodeKey = value => {
    try { return decodeURIComponent(decodeURIComponent(value)); } catch { return value; }
  };
  const privateKey = /(?:^|[^a-z0-9])(?:t|token|auth|code|reset|password|pass|session|order|receipt|signature|secret|access|key|jwt)(?:$|[^a-z0-9])|token|password|sessionid|orderid/i;
  const safePage = () => allowed() && location.pathname === initialPath && location.search === initialQuery &&
    ![...query.keys()].some(k => privateKey.test(decodeKey(k))) &&
    (!location.hash || (path === "/collections/leather-jackets" && location.hash === "#category-products-title") ||
      /^#(?:jackets|bags|products|reviews|size-guide|faq|collection|leather-jackets|leather-bags)$/.test(location.hash));
  const sources = new Set(["google.com","google.com.pk","facebook.com","instagram.com","bing.com","pinterest.com","whatsapp.com"]);
  let referral = "", internal = false;
  try {
    const ref = new URL(document.referrer);
    internal = origins.has(ref.origin);
    const host = ref.hostname.replace(/^(www|m|l|lm|shopping)\./,"");
    if (ref.protocol === "https:" && !ref.port && sources.has(host)) referral = ref.origin + "/";
  } catch { /* direct visit */ }
  const campaign = new URLSearchParams();
  if (!internal) for (const [key,values] of Object.entries(campaigns)) {
    const value = query.get(key)?.toLowerCase();
    if (query.getAll(key).length === 1 && values.includes(value)) campaign.set(key,value);
  }
  // A click ID alone is not evidence of a campaign name or a paid
  // conversion. Preserve known sources without sending identifiers to GA.
  if (!internal && !campaign.has("utm_source")) {
    const hints = new Set();
    for (const [key,source] of Object.entries({
      fbclid:"facebook", gclid:"google", srsltid:"google", msclkid:"bing", gbraid:"google", wbraid:"google"
    })) {
      if (query.getAll(key).length === 1 && /^[a-z0-9_-]{4,256}$/i.test(query.get(key))) hints.add(source);
    }
    if (hints.size === 1 && !referral) campaign.set("utm_source", [...hints][0]);
  }
  const page = Object.freeze({
    page_location: location.origin + path + (campaign.toString() ? "?" + campaign : ""),
    page_referrer: referral, page_title: path === "/" ? "LeatherCulture" : path.slice(1).replace(/[-/]/g," ")
  });
  if (!safePage()) return;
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
  // Run automatic listeners in a separate, empty document. It has no
  // customer forms, outgoing links, storefront history or query parameters.
  let frame, tagWindow;
  const pending = [];
  function startTag() {
    frame = document.createElement("iframe");
    // A display:none frame has zero scroll range. Enhanced Measurement
    // counts that as 90% read. Keep a non-scrolling, off-layout viewport
    // smaller than its document, with no input or storefront content.
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden","true");
    frame.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;border:0;visibility:hidden;pointer-events:none";
    frame.title = "Analytics";
    frame.referrerPolicy = "no-referrer";
    frame.src = "/assets/analytics-frame.html";
    window.LCMeasurement.gtag = (...args) => {
      if (!active()) return;
      if (tagWindow) tagWindow.gtag(...args);
      else pending.push(args);
    };
    frame.onload = () => {
      if (!active() || tagWindow || !frame) return;
      const child = frame.contentWindow;
      if (!frame.contentDocument?.body) return;
      if (child.location.origin !== location.origin || !/^\/assets\/analytics-frame(?:\.html)?$/.test(child.location.pathname) ||
          child.location.search || child.location.hash || child.document.referrer || child.document.body.childElementCount) return;
      tagWindow = child;
      child.dataLayer = [];
      child.gtag = function () { child.dataLayer.push(arguments); };
      child.gtag("consent","default",denied);
      child.gtag("consent","update",{analytics_storage:"granted"});
      child.gtag("js",new Date());
      child.gtag("config",id,{...page,send_page_view:true,allow_google_signals:false,allow_ad_personalization_signals:false});
      for (const args of pending.splice(0)) child.gtag(...args);
      const script = child.document.createElement("script");
      script.src = "https://www.googletagmanager.com/gtag/js?id="+id;
      script.referrerPolicy = "no-referrer";
      child.document.head.append(script);
    };
    document.body.append(frame);
  }
  function enable() {
    if (configured || !safePage() || choice !== "yes") return;
    configured = true;
    window["ga-disable-"+id] = false;
    window.LC_ANALYTICS_ECOMMERCE = true;
    if (!debug) startTag();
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
    if (tagWindow) tagWindow["ga-disable-"+id] = true;
    pending.length = 0;
    frame?.remove();
    frame = tagWindow = null;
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
  // Shop retains hidden template footers before the visible storefront footer.
  const footer = document.querySelector("#lc-footer") || document.querySelector("footer");
  (footer || document.body).append(preferences);
  document.body.append(panel);
  window.addEventListener("storage",e=>{if(e.key===key || e.key===null) decide(e.newValue==="yes"?"yes":"no",false);});
  window.addEventListener("pageshow",e=>{
    if (e.persisted) try { if (localStorage.getItem(key)!==choice) location.reload(); } catch { /* unavailable */ }
  });
  enable();
})();
