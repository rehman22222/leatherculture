"use strict";
// No browser, HTTP client, cookies or external scripts. Script inserts are records only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { analyticsTags } = require("../lib/seo");
const gate = fs.readFileSync(require.resolve("../shop/analytics-consent"), "utf8");
const events = fs.readFileSync(require.resolve("../analytics"), "utf8");
const www = "https://www.leatherculture.shop", apex = "https://leatherculture.shop";
const product = { slug: "fixture", price: "Rs 50", name: "Fixture", category: "test" };
function simulate(origin, options = {}) {
  const inserted = [], buttons = [], calls = [];
  const location = new URL(origin + (options.path || "/shop"));
  location.reload = () => {};
  const localStorage = {
    value: options.choice ?? "yes",
    getItem() { return this.value; },
    setItem(k,v) { this.value=v; }, removeItem() {}
  };
  const document = {
    getElementById: () => ({ textContent: JSON.stringify({id:"G-FIXTURE",catalogue:[product]}) }),
    referrer:options.referrer || "", title:"Shop", cookie:"",
    querySelector: () => ({href:www + location.pathname, append() {}}),
    createElement(tag) {
      const el = {style:{},setAttribute(){},append(){},querySelector:()=>({focus(){}})};
      if (tag==="button") buttons.push(el);
      return el;
    },
    head:{append:el=>inserted.push(el.src)},body:{append(el){
      if (!el?.onload) return;
      el.remove=()=>{};
      el.contentWindow={location:new URL(origin+el.src),document:{...document,referrer:"",body:{childElementCount:0}}};
      el.contentDocument=el.contentWindow.document;
      el.onload();
      el.contentWindow.dataLayer.push=args=>calls.push(Array.from(args));
      calls.push(...el.contentWindow.dataLayer.map(a=>Array.from(a)));
    }}
  };
  const window = {location,localStorage,LC_ANALYTICS_TEST:options.test,
    LC_ANALYTICS_ECOMMERCE:options.sales !== false, LC_ANALYTICS_DEBUG:options.debug,
    gtag:(...args)=>calls.push(args),addEventListener(){}};
  const ctx = vm.createContext({window,document,location,localStorage,navigator:{webdriver:options.driver},URL,URLSearchParams});
  vm.runInContext(gate,ctx);
  vm.runInContext(gate,ctx);
  vm.runInContext(events,ctx);
  return {window,calls,inserted,click:label=>buttons.find(b=>b.textContent===label).onclick()};
}
function blocked(origin,opts){
  const x=simulate(origin,opts);
  assert.equal(x.window.LCAnalytics.addToCart(product),false);
  assert.deepEqual(x.inserted,[]);
  assert.deepEqual(x.calls,[]);
}
for(const origin of ["http://localhost:8080","https://localhost","https://127.0.0.1","http://[::1]:3000",
  "http://192.168.0.5","https://leatherculture-git-main.vercel.app", "https://evil.leatherculture.shop",
  "https://leatherculture.shop.example.com",www+":8443","http://www.leatherculture.shop"]) {
  blocked(origin);blocked(origin,{debug:true});
}
for(const origin of [www,apex]){
  blocked(origin,{test:true});blocked(origin,{driver:true});blocked(origin,{choice:"no"});
  for (const path of ["/account/reset","/review","/order/receipt","/shop?t=secret","/checkout#secret","/blog?access_token=secret"]) blocked(origin,{path});
  const x=simulate(origin,{choice:"",referrer:apex+"/account/?t=secret",path:"/shop?utm_source=facebook"});
  assert.equal(x.calls.length,0);assert.equal(x.inserted.length,0);
  x.click("Accept");x.click("Accept");
  assert.equal(x.inserted.filter(u=>u.startsWith("https:")).length,1);
  const configs=x.calls.filter(c=>c[0]==="config");
  assert.equal(configs.length,1);
  assert.equal(configs[0][2].send_page_view,true);
  assert.equal(configs[0][2].page_location,origin+"/shop");
  assert.equal(configs[0][2].page_referrer,"");
  assert(x.window.LCAnalytics.addToCart(product));
  assert.equal(x.calls.at(-1)[2].currency,"PKR");
  assert(!JSON.stringify(x.calls).includes("secret"));
  x.click("Reject");
  assert.equal(x.window.LCAnalytics.addToCart(product),false);
  const off=simulate(origin,{sales:false});
  assert.equal(off.inserted.length,1);assert.equal(off.window.LCAnalytics.addToCart(product),false);
  const late=simulate(origin);late.window.LC_ANALYTICS_TEST=true;
  assert.equal(late.window.LCAnalytics.addToCart(product),false);
}
for(const [key,value] of [["LC_ANALYTICS_TEST","1"],["VERCEL_ENV","preview"],["LC_ENV","staging"]]){
  const previous=process.env[key];
  try{ process.env[key]=value;assert.equal(analyticsTags({products:[product]}),""); }
  finally{ if(previous===undefined)delete process.env[key];else process.env[key]=previous; }
}
console.log("PASS both production origins, 10 disallowed origins, test and WebDriver blocks, private URLs, consent, config dedup, withdrawal, PKR and build controls");
