"use strict";
// Fully intercepted, synthetic transport. No Google SDK or real collection.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require(process.env.LC_PLAYWRIGHT || "playwright");
const root = "https://www.leatherculture.shop";
const fixture = {id:"G-FIXTURE", catalogue:[{slug:"fixture", name:"Fixture",price:"Rs 50"}]};
const read = path => fs.readFileSync(require.resolve("../"+path),"utf8");
const stub = '(' + function mockTag(){
  const sent = [];
  const record = args => sent.push(fetch("/mock-collect",{method:"POST",body:JSON.stringify(Array.from(args))}));
  window.dataLayer.forEach(record);
  window.dataLayer.push = record;
  // A deliberately indiscriminate mock listener would capture these if
  // the SDK shared the parent document.
  for(const name of ["click","submit","input","hashchange"]) window.addEventListener(name,e=>{
    record([name,e.target.href,e.target.value,location.href]);
  },true);
  window.flushMock = () => Promise.all(sent);
  window.mockReady = true;
}.toString() + ')()';
(async()=>{
  const browser = await chromium.launch({channel:"chrome",args:["--disk-cache-dir="+process.env.TEMP+"/cache"]});
  try {
    const ctx = await browser.newContext({serviceWorkers:"block"});
    const seen=[], unexpected=[], errors=[];
    let scripts=0;
    await ctx.route("**/*",route=>{
      const req=route.request(), u=new URL(req.url());
      if(u.href==="https://www.googletagmanager.com/gtag/js?id=G-FIXTURE"){
        scripts++;
        assert(!req.headers().referer);
        return route.fulfill({contentType:"application/javascript",body:stub});
      }
      if(u.origin!==root){unexpected.push(u.hostname);return route.abort();}
      if(u.pathname==="/mock-collect"){
        assert(!req.headers().referer);
        seen.push(JSON.parse(req.postData()));
        return route.fulfill({status:204});
      }
      if(u.pathname==="/assets/analytics-frame.html")return route.fulfill({contentType:"text/html",body:read("assets/analytics-frame.html")});
      if(req.resourceType()==="document")return route.fulfill({contentType:"text/html",body:
        '<title>SECRET</title><link rel="canonical" href="'+root+u.pathname+'"><script type="application/json" id="lc-measurement">'+JSON.stringify(fixture)+'</script>'+
        '<script defer src="/shop/analytics-consent.js"></script><form><input><button>Submit</button></form><a href="https://wa.me/03001234567?text=SECRET">SECRET</a><footer></footer>'});
      if(["/shop/analytics-consent.js","/analytics.js","/shop/list-analytics.js"].includes(u.pathname))
        return route.fulfill({contentType:"application/javascript",body:read(u.pathname.slice(1))});
      return route.abort();
    });
    const tab=await ctx.newPage();
    tab.setDefaultTimeout(4000);
    tab.on("pageerror",e=>errors.push(e.message));
    // Simulate a normal browser only inside this fully routed test with a fake ID.
    await tab.addInitScript(()=>{
      Object.defineProperty(navigator,"webdriver",{value:false});
      window.LC_ANALYTICS_ECOMMERCE=true;
      document.addEventListener("submit",e=>e.preventDefault());
      document.addEventListener("click",e=>{if(e.target.closest("a"))e.preventDefault();});
    });
    const go=(path,referer)=>tab.goto(root+path,{referer});
    const click=name=>tab.getByRole("button",{name,exact:true}).click();
    const flush=async()=>{
      await tab.waitForFunction(()=>window.LCAnalytics && document.querySelector("iframe")?.contentWindow.mockReady);
      await tab.waitForLoadState("load");
      await tab.evaluate(()=>document.querySelector("iframe").contentWindow.flushMock().then(()=>true));
    };
    await go("/shop");assert.equal(scripts,0);await click("Reject");assert.equal(scripts,0);
    await click("Analytics preferences");await click("Accept");await flush();
    assert.equal(scripts,1);
    const cases=[
      ["","", ""],["","https://www.google.com/search?q=SECRET",""],
      ["?srsltid=SECRET","","utm_source=google"],["?gclid=SECRET","","utm_source=google"],
      ["?fbclid=SECRET","","utm_source=facebook"],["?msclkid=SECRET","","utm_source=bing"],
      ["?gbraid=SECRET","","utm_source=google"],["?wbraid=SECRET","","utm_source=google"],
      ["?utm_source=instagram&utm_medium=social&utm_campaign=winter_jackets","https://l.instagram.com/?q=SECRET","utm_campaign=winter_jackets"],
      ["?utm_source=newsletter&utm_medium=email&utm_content=banner&utm_id=bag_guide&utm_term=leather+jacket","","utm_term=leather+jacket"],
      ["#jackets","",""],["?unknown=SECRET","https://SECRET.example.com/SECRET",""],
      ["?q=SECRET&email=a%40example.com&utm_source=google&utm_content=SECRET","","utm_source=google"],
      ["?utm_term=%2553ECRET&address=%252B923001234567","",""],
      ["?utm_source=facebook&utm_source=SECRET","",""]
    ];
    for(const [query,ref,expected] of cases){
      seen.length=0;
      const path="/shop"+query;
      await go(path,ref||undefined);await flush();
      const configs=seen.filter(a=>a[0]==="config");
      assert.equal(configs.length,1,path);
      const fields=configs[0][2];
      assert.equal(fields.send_page_view,true);
      assert.equal(tab.url(),root+path);
      assert.equal(fields.page_referrer,ref.includes("google.com")||ref.includes("instagram.com")?new URL(ref).origin+"/":"");
      if(expected)assert(fields.page_location.includes(expected));
      else assert.equal(fields.page_location,root+"/shop");
      assert(!/secret|example\.com|03001234567|%25|clid|braid|srsltid|#jackets/i.test(JSON.stringify(seen)));
    }
    console.log("PASS",cases.length,"consented landing variants, safe attribution, URL unchanged, single config");
    seen.length=0;
    await go("/checkout?email=SECRET");await flush();
    await tab.fill("input","SECRET");await click("Submit");await tab.click("a");
    assert.equal(await tab.locator("a").getAttribute("href"),"https://wa.me/03001234567?text=SECRET");
    await tab.evaluate(()=>{location.hash="jackets";LCAnalytics.addToCart({slug:"fixture",name:"SECRET",phone:"SECRET",unitPrice:50});});
    await flush();
    assert.deepEqual(seen.filter(a=>a[0]==="event").map(a=>a[1]),["add_to_cart"]);
    assert.equal(seen.find(a=>a[0]==="event")[2].currency,"PKR");
    assert(!/secret|wa\.me|03001234567|link_url|link_text|search_term|hashchange|submit|input|click/i.test(JSON.stringify(seen)));
    const before=scripts;
    for(const path of ["/account","/shop?%2574oken=SECRET","/shop#access_token=SECRET","/order/private","/checkout?reset=SECRET"])await go(path);
    assert.equal(scripts,before);
    await go("/shop");await flush();await click("Analytics preferences");await click("Reject");
    await go("/shop");assert.equal(scripts,before+1);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
    console.log("PASS mock automatic listeners isolated, WhatsApp, forms, PKR, private routes, consent withdrawal, zero external dispatch");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
