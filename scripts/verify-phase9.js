"use strict";
// Isolated browser verification. Every request is fulfilled locally or blocked.
const fs = require("fs"), assert = require("node:assert/strict");
const { chromium } = require(process.env.LC_PLAYWRIGHT || "playwright");
const { analyticsTags } = require("../lib/seo");
const { renderProductPage } = require("../lib/product-renderer");
const { renderCategoryPage } = require("../lib/category-renderer");
const products = JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
products.forEach(p => { p.image ||= p.variants[0].image || "/assets/fixture.webp"; });
const settings = { products, categories:[{id:"leather-jackets",slug:"leather-jackets",name:"Leather Jackets",enabled:true}] };
const root = "https://www.leatherculture.shop";
const lines = products.map(p => ({slug:p.slug, variantId:p.variants[0].id, name:p.name, variantName:p.variants[0].name,
  unitPrice:Number(p.price.replace(/[^0-9.]/g,"")), qty:1}));
const bag = lines.find(l => l.slug.includes("satchel")), jacket = lines[0];
const mixed = [jacket,{...bag,qty:2}];
const subtotal = mixed.reduce((s,l)=>s+l.unitPrice*l.qty,0);
const order = {id:"LC-MOCK1AB12", status:"new", payment:"cod", customer:{name:"Private Person",phone:"03001234567"},
  items:mixed, subtotal, shipping:240, total:subtotal+240, token:"secret-value"};
function html(path) {
  const p = products.find(x=>path==="/shop/"+x.slug);
  if (p) return renderProductPage(p,settings);
  if (path.startsWith("/collections/")) return renderCategoryPage(settings.categories[0],settings);
  if (["/cart","/checkout"].includes(path)) return fs.readFileSync("."+path+"/index.html","utf8").replace("</head>",analyticsTags(settings)+"</head>");
  const anchor = '<a href="/shop/'+jacket.slug+'">View</a>';
  return '<!doctype html><head><title>Fixture</title><link rel="canonical" href="'+root+path+'">'+analyticsTags(settings)+'</head><body><article>'+
    (path==="/"?'<button data-analytics-price="'+jacket.unitPrice+'" data-analytics-product="'+jacket.slug+'">View</button>':anchor)+'</article><footer></footer></body>';
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",args:["--disk-cache-dir="+process.env.TEMP+"/cache"]});
  try {
    const context=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}});
    const page=await context.newPage();
    page.setDefaultTimeout(5500);
    const errors=[], requests=[], samples=[];
    page.on("pageerror",e=>errors.push(e.message));
    let mode="off", result=409;
    await context.route("**/*",route=>{
      const req=route.request(),u=new URL(req.url()),p=u.pathname;
      if(u.origin!==root){requests.push(u.hostname);return route.abort();}
      if(req.resourceType()==="document")return route.fulfill({contentType:"text/html",body:html(p).replace("<head>",'<head><script>window.LC_ANALYTICS_ECOMMERCE='+String(mode==="live")+';window.LC_ANALYTICS_DEBUG='+String(mode==="debug")+'</script>')});
      if(p==="/site-config.js")return route.fulfill({contentType:"application/javascript",body:""}); if(p==="/api/orders")return result===0?route.abort():route.fulfill({status:result,json:result===201?{ok:true,order}:{message:"Rejected"}});
      if(p.startsWith("/api/"))return route.fulfill({json:p.endsWith("settings")?settings:{}});
      if(/^\/(shop\/|cart\/|checkout\/)?[a-z-]+\.js$/.test(p)&&fs.existsSync("."+p))return route.fulfill({path:"."+p});
      return route.fulfill({status:204});
    });
    const go=async path=>{await page.goto(root+path);};
    const events=()=>page.evaluate(()=>window.LC_ANALYTICS_EVENTS||[]);
    const ready=()=>page.waitForFunction(()=>!!window.LCAnalytics);
    const count=async name=>(await events()).filter(x=>x.name===name).length;
    const press=label=>page.getByRole("button",{name:label,exact:true}).click();
    await go("/shop");
    await page.screenshot({path:process.env.TEMP+"/consent.png"});
    assert.equal(requests.length,0);
    await press("Reject");await go("/cart");assert.equal(requests.length,0);
    await press("Analytics preferences");await press("Accept");
    await page.waitForFunction(()=>window.dataLayer?.length);
    assert.equal(await page.evaluate(()=>window.dataLayer.filter(x=>x[0]==="config").length),1);
    assert.equal(await page.evaluate(()=>!!window.LCAnalytics),false);
    await press("Analytics preferences");await press("Accept");
    assert.equal(await page.evaluate(()=>window.dataLayer.filter(x=>x[0]==="config").length),1);
    await press("Analytics preferences");await press("Reject");
    await page.waitForFunction(()=>!window.dataLayer);
    console.log("PASS reject, persist, grant, one config, disabled ecommerce, withdrawal");
    mode="live";
    await go("/shop?utm_source=instagram&utm_medium=social&utm_campaign=winter_jackets");
    await press("Analytics preferences");await press("Accept");await ready();
    const config=await page.evaluate(()=>window.dataLayer.find(a=>a[0]==="config")[2]);
    assert(config.page_location.includes("utm_source=instagram"));
    await page.evaluate(line=>window.LCAnalytics.addToCart(line),jacket);
    assert.equal(await page.evaluate(()=>window.dataLayer.filter(a=>a[1]==="add_to_cart").length),1);
    const before=requests.length;
    for(const path of ["/account/reset?token=secret-value","/review?t=secret-value","/order/private","/checkout?email=secret-value","/shop#secret-value","/admin"]){
      await go(path);assert.equal(await page.evaluate(()=>!!window.dataLayer),false);
    }
    assert.equal(requests.length,before);
    mode="debug";
    await page.goto(root+"/shop",{referer:root+"/account/reset?token=secret-value"});await ready();
    assert.equal(await page.evaluate(()=>window.LCMeasurement.page.page_referrer),"");
    console.log("PASS enabled stub, campaign, private pages, query, fragment, referrer");
    for(const line of lines){
      await go("/shop/"+line.slug);await ready();
      const ev=(await events()).find(e=>e.name==="view_item");
      assert.equal(ev.params.value,line.unitPrice);
      assert.equal(ev.params.items[0].item_id,line.variantId);
      assert.equal(ev.params.items[0].item_brand,"LeatherCulture");
      samples.push(ev);
    }
    const related=page.locator(".product-related a").first();
    await related.scrollIntoViewIfNeeded();
    await related.evaluate(a=>{a.addEventListener("click",e=>e.preventDefault());a.click();});
    assert((await events()).some(e=>e.name==="select_item" && e.params.item_list_id==="related_products"));
    console.log("PASS related selection and rendered product views",lines.length);
    for(const path of ["/shop","/blog/guide","/collections/leather-jackets","/"]){
      await go(path);await ready();
      const card=page.locator(path==="/"?"[data-analytics-product]":path.startsWith("/collections")?"[data-list-slug]":'article a').first();
      await card.scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>window.LC_ANALYTICS_EVENTS?.some(e=>e.name==="view_item_list"));
      if(path==="/")await page.evaluate(line=>window.dispatchEvent(new CustomEvent("lc:preview",{detail:{slug:line.slug,price:line.unitPrice}})),jacket);
      else await card.evaluate(el=>{el.addEventListener("click",e=>e.preventDefault());el.click();});
      assert.equal(await count("select_item"),1);samples.push(...await events());
    }
    console.log("PASS shop, article, collection and rail fixture");
    await go("/cart");await ready();
    await page.evaluate(l=>localStorage.setItem("lc_cart_v1",JSON.stringify(l)),[jacket]);
    await go("/cart");await ready();assert.equal(await count("view_cart"),1);
    for(const id of ["inc","dec","remove"])await page.locator("[data-"+id+"]").first().click();
    assert.equal(await count("add_to_cart"),1);assert.equal(await count("remove_from_cart"),2);
    samples.push(...await events());
    await page.evaluate(l=>localStorage.setItem("lc_cart_v1",JSON.stringify(l)),mixed);
    await go("/checkout");await ready();await page.click("#place");
    assert.equal(await count("purchase"),0);
    assert.equal(await count("checkout_validation_error"),1);
    for(const [key,value] of Object.entries({name:"Private Person",phone:"03001234567",city:"Private City",address:"Private Street",email:"private@example.com"}))await page.fill('[name="'+key+'"]',value);
    for(result of [409,0]){await page.click("#place");await page.waitForFunction(()=>!document.querySelector("#place").disabled);assert.equal(await count("purchase"),0);}
    result=201;await page.click("#place");await page.waitForFunction(()=>window.LC_ANALYTICS_EVENTS.some(e=>e.name==="purchase"));
    const log=await events();samples.push(...log);
    for(const name of ["begin_checkout","add_shipping_info","add_payment_info","purchase"])assert.equal(await count(name),1);
    const receipt=log.find(e=>e.name==="purchase").params;
    assert.equal(receipt.value,subtotal);assert.equal(receipt.shipping,240);assert.equal(receipt.items.length,2);
    await page.evaluate(o=>window.LCAnalytics.purchase(o),order);
    assert.equal(await count("purchase"),1);
    await page.reload();await ready();
    await page.goBack();await ready();await page.goForward();await ready();
    for(const other of [order,{...order,id:"LC-MOCK2AB12",test:true},{...order,id:"LC-MOCK3AB12",status:"cancelled"}])assert.equal(await page.evaluate(o=>window.LCAnalytics.purchase(o),other),false);
    assert.equal(await count("purchase"),0);
    assert(!/private|03001234567|secret-value|@/i.test(JSON.stringify(samples)));
    assert.equal(requests.length,before);assert.deepEqual(errors,[]);
    const second=await context.newPage();
    await second.goto(root+"/cart");await second.waitForFunction(()=>!!window.LCAnalytics);
    const race=await Promise.all([page,second].map(tab=>tab.evaluate(o=>window.LCAnalytics.purchase({...o,id:"LC-MOCK4AB12"}),order)));
    assert.equal(race.filter(Boolean).length,1);
    console.log("PASS two concurrent tabs, same receipt");
    fs.writeFileSync(process.env.TEMP+"/examples.json",JSON.stringify(samples,null,2));
    console.log("PASS cart deltas, invalid form, rejection, network failure, mixed COD, refresh, history, dedup, test, privacy. Blocked external attempts",requests.length);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
