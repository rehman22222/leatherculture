'use strict';
// Browser regression: serves dist locally and intercepts only the public catalogue GET.
// The test never contacts checkout or places an order.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');
const { spawn } = require('child_process');
const cheerio = require('cheerio');
const root = path.resolve(__dirname, '..');
const dist = require('../lib/development-output').storefrontOutput();
const chrome = process.env.CHROME_BIN || (process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : '/usr/bin/google-chrome');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (actual, expected) => assert.equal(actual.replace(/\s+/g, ' ').trim(), expected);

async function main() {
  let visualDir;
  if (process.env.LC_VISUAL_DIR) {
    fs.mkdirSync(process.env.LC_VISUAL_DIR, { recursive: true });
    visualDir = fs.mkdtempSync(path.join(process.env.LC_VISUAL_DIR, 'pricing-'));
  }
  // Ensure the assertion catches the bug that originally reached the modal.
  assert.throws(() => check('Rs 15,000', 'Rs 18,999'));
  const live = await fetch('https://leatherculture-backend.onrender.com/api/storefront/settings').then(r => { if (!r.ok) throw Error(`Catalogue HTTP ${r.status}`); return r.json(); });
  const slugs = ['the-blade', 'the-heritage', 'the-vibe', 'the-nomad', 'the-rune'];
  const actual = Object.fromEntries(live.products.filter(p => slugs.includes(p.slug) && p.enabled !== false).map(p => [p.slug, p.price]));
  assert.equal(Object.keys(actual).length, 5, 'Five enabled catalogue records required');
  const initial = cheerio.load(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'));
  const initialCards = initial('.price-amount').map((_, element) => initial(element).text().replace(/\s+/g, ' ').trim()).get();
  assert.deepEqual(initialCards, slugs.map(slug => actual[slug]), 'Server-rendered homepage cards must use the current catalogue snapshot');
  assert.equal(initial('.rail-price').first().text().replace(/\s+/g, ' ').trim(), actual[slugs[0]], 'Server-rendered first preview must use the catalogue snapshot');
  const shop = cheerio.load(fs.readFileSync(path.join(dist, 'shop', 'index.html'), 'utf8'));
  for (const slug of slugs) {
    const card = shop('a').filter((_, element) => (shop(element).attr('href') || '').includes(`/shop/${slug}`)).first();
    assert(card.length && card.text().includes(actual[slug]), `shop listing ${slug} must match the live catalogue`);
  }
  let fixture = structuredClone(live);
  let fixtureDelayMs = 0;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/orders') return res.writeHead(403).end('Orders disabled in regression test');
    if (url.pathname === '/api/storefront/settings') {
      const status = fixture ? 200 : 503;
      const body = JSON.stringify(fixture || { message: 'Catalogue unavailable' });
      return setTimeout(() => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(body); }, fixtureDelayMs);
    }
    // Baseline is the preserved, pre-fix homepage export. Its chunks still exist in dist.
    let file = url.pathname === '/baseline' ? path.join(root, 'index.html') : path.resolve(dist, '.' + decodeURIComponent(url.pathname));
    if (url.pathname !== '/baseline' && file !== dist && !file.startsWith(dist + path.sep)) return res.writeHead(403).end();
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { /* 404 below */ }
    fs.readFile(file, (error, data) => {
      if (error) return res.writeHead(404).end();
      const type = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': type }); res.end(data);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const profileRoot = process.env.LC_BROWSER_PROFILE_ROOT || os.tmpdir();
  fs.mkdirSync(profileRoot, { recursive: true });
  const profile = fs.mkdtempSync(path.join(profileRoot, 'lc-pricing-browser-'));
  const cacheArgs = process.env.LC_BROWSER_CACHE_ROOT ? [`--disk-cache-dir=${process.env.LC_BROWSER_CACHE_ROOT}`] : [];
  const child = spawn(chrome, ['--headless', '--disable-gpu', '--disable-breakpad', '--disable-crash-reporter', '--disable-background-networking', '--no-first-run', `--user-data-dir=${profile}`, ...cacheArgs, '--remote-debugging-port=19227', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let ws;
  try {
    let pages;
    for (let i = 0; i < 50; i++) { try { pages = await fetch('http://127.0.0.1:19227/json').then(r => r.json()); if (pages.length) break; } catch {} await sleep(200); }
    if (!pages?.length) throw Error('Chrome debugging endpoint unavailable');
    ws = new WebSocket(pages[0].webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let counter = 0; const pending = new Map(); let runtimeErrors = [];
    const command = (method, params = {}) => new Promise((resolve, reject) => { const id = ++counter; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
    ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') runtimeErrors.push(message.params.args.map(item => item.value || item.description || '').join(' '));
      if (message.id && pending.has(message.id)) { const p = pending.get(message.id); pending.delete(message.id); message.error ? p.reject(Error(message.error.message)) : p.resolve(message.result); }
      if (message.method === 'Fetch.requestPaused') {
        const request = message.params;
        const payload = Buffer.from(JSON.stringify(fixture || { message: 'Catalogue unavailable' })).toString('base64');
        command('Fetch.fulfillRequest', { requestId: request.requestId, responseCode: fixture ? 200 : 503, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Cache-Control', value: 'no-store' }], body: payload }).catch(() => {});
      }
    };
    await command('Page.enable'); await command('Runtime.enable');
    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await command('Fetch.enable', { patterns: [{ urlPattern: '*leatherculture-backend.onrender.com/api/storefront/settings*', requestStage: 'Request' }] });
    const evaluate = async expression => {
      const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
      return result.result.value;
    };
    const waitFor = async (expression, label) => { for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await sleep(100); } const state = await evaluate(`JSON.stringify({modal:document.querySelector('.pdp')?.className,name:document.querySelector('.pdp-name')?.textContent,price:document.querySelector('.pdp-price span')?.textContent,rail:document.querySelector('.rail-price')?.textContent})`); throw Error(`Timed out: ${label}; ${state}`); };
    const go = async url => { await command('Page.navigate', { url: base + url }); await waitFor(`location.pathname === ${JSON.stringify(url)} && document.readyState === 'complete'`, url); };
    await go('/baseline');
    await waitFor(`[...document.querySelectorAll('button')].some(x=>x.textContent.trim()==='View jacket')`, 'baseline preview button');
    await sleep(2000);
    await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
    await waitFor("document.querySelector('.pdp')?.classList.contains('is-open')", 'baseline preview opens');
    const oldPrice = await evaluate("document.querySelector('.pdp-price span').textContent");
    assert.throws(() => check(oldPrice, actual['the-blade']), 'regression must reject the preserved old preview');
    for (const viewport of [{ width: 1440, height: 900, mobile: false }, { width: 390, height: 844, mobile: true }]) {
      fixture = structuredClone(live);
      await command('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1 });
      if (visualDir) {
        await go('/baseline'); await sleep(1800);
        const baseline = await command('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(visualDir, `${viewport.mobile ? 'mobile' : 'desktop'}-baseline.png`), Buffer.from(baseline.data, 'base64'));
      }
      runtimeErrors = [];
      await go('/'); await waitFor(`document.querySelector('.rail-price')?.textContent === ${JSON.stringify(actual['the-blade'])}`, 'live catalogue hydration');
      if (process.env.LC_CHECK_CLAIMS && runtimeErrors.length) console.log('Homepage console errors:', JSON.stringify(runtimeErrors));
      const homepageText = await evaluate('document.body.innerText');
      assert(!homepageText.includes('Ordered the trench coat') && !homepageText.includes('Paste a real customer review'), 'demo and placeholder reviews must not reappear after hydration');
      assert(!runtimeErrors.some(text => /hydrat|minified React error #418|react\.dev\/errors\/418/i.test(text)), `homepage must hydrate without mismatch: ${runtimeErrors.join('; ')}`);
      if (viewport.mobile) {
        await evaluate("document.querySelector('.hdr-menu-btn').click()");
        await waitFor("document.querySelector('.hdr-menu-btn')?.getAttribute('aria-expanded') === 'true'", 'mobile menu opens');
        assert(await evaluate("!!document.querySelector('.hdr-menu nav a[href$=\"/shop\"]')"), 'mobile menu includes shop navigation');
        await evaluate("document.querySelector('.hdr-menu-btn').click()");
        await waitFor("document.querySelector('.hdr-menu-btn')?.getAttribute('aria-expanded') === 'false'", 'mobile menu closes');
      }
      if (process.env.LC_CHECK_CLAIMS) {
        const body = await evaluate('document.body.innerText');
        console.log(`${viewport.mobile ? 'mobile' : 'desktop'} claim check: demoReview=${body.includes('Ordered the trench coat')}, placeholderReview=${body.includes('Paste a real customer review')}`);
      }
      if (visualDir) {
        await sleep(1800);
        const updated = await command('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(visualDir, `${viewport.mobile ? 'mobile' : 'desktop'}-updated.png`), Buffer.from(updated.data, 'base64'));
      }
      const cards = await evaluate(`JSON.stringify([...document.querySelectorAll('.price-amount')].map(x=>x.textContent))`);
      assert.deepEqual(JSON.parse(cards), slugs.map(slug => actual[slug]), 'homepage cards match each catalogue record');
      await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
      await waitFor("document.querySelector('.pdp')?.classList.contains('is-open')", 'preview opens');
      for (let i = 0; i < slugs.length; i++) {
        await waitFor(`document.querySelector('.pdp-name')?.textContent.toLowerCase().includes(${JSON.stringify(slugs[i].slice(4))})`, `preview ${slugs[i]}`);
        await waitFor(`document.querySelector('.pdp-price span')?.textContent === ${JSON.stringify(actual[slugs[i]])}`, `preview price ${slugs[i]}`);
        check(await evaluate("document.querySelector('.pdp-price span').textContent"), actual[slugs[i]]);
        if (i === 0) {
          await sleep(1500);
          await evaluate("document.querySelector('.pdp-buy button').click()");
          await waitFor(`JSON.parse(localStorage.getItem('lc_cart_v1')||'[]').some(x=>x.slug==='the-blade' && x.price===${JSON.stringify(actual['the-blade'])})`, 'preview add uses current price');
          await waitFor("document.querySelector('.cart-door')?.classList.contains('is-open')", 'cart drawer opens from preview');
          await evaluate("document.querySelector('.cart-head button').click()");
        }
        if (i < slugs.length - 1) { await sleep(950); await evaluate("document.querySelectorAll('.pdp-nav button')[1].click()"); }
      }
      await sleep(1500); await evaluate("document.querySelector('.pdp-close').click()"); await waitFor("!document.querySelector('.pdp')?.classList.contains('is-open')", 'preview closes');
      await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
      await waitFor("document.querySelector('.pdp')?.classList.contains('is-open')", 'preview reopens');
      await waitFor(`document.querySelector('.pdp-price span')?.textContent === ${JSON.stringify(actual['the-blade'])}`, 'reopened preview price');
      check(await evaluate("document.querySelector('.pdp-price span').textContent"), actual['the-blade']);
      // Simulate a future price in an isolated catalogue response; never write to the CMS.
      fixture.products.find(p => p.slug === 'the-blade').price = 'Rs 23,456';
      await sleep(1500); await evaluate("document.querySelector('.pdp-close').click()"); await waitFor("!document.querySelector('.pdp')?.classList.contains('is-open')", 'preview closes before changed price');
      // Closing may return the rail to the last selected jacket; vary all five prices so
      // the reopening check follows whichever jacket that existing animation selects.
      for (const product of fixture.products.filter(p => slugs.includes(p.slug))) product.price = 'Rs 23,456';
      await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
      await waitFor("document.querySelector('.pdp-price span')?.textContent === 'Rs 23,456'", 'changed price after reopening without reload');
      await go('/'); await waitFor("document.querySelector('.rail-price')?.textContent === 'Rs 23,456'", 'changed catalogue propagated');
      await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
      await waitFor("document.querySelector('.pdp')?.classList.contains('is-open')", 'changed price preview');
      await waitFor("document.querySelector('.pdp-price span')?.textContent === 'Rs 23,456'", 'changed preview price');
      check(await evaluate("document.querySelector('.pdp-price span').textContent"), 'Rs 23,456');
      fixture = structuredClone(live);
      // Switching products while a fresh add-to-cart price request is still pending
      // must not discard the original add. Delay only the isolated fixture API.
      await evaluate("localStorage.removeItem('lc_cart_v1')");
      await go('/'); await waitFor(`document.querySelector('.rail-price')?.textContent === ${JSON.stringify(actual['the-blade'])}`, 'race test catalogue');
      await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
      await waitFor(`document.querySelector('.pdp.is-open .pdp-price span')?.textContent === ${JSON.stringify(actual['the-blade'])}`, 'race test preview');
      fixtureDelayMs = 1500;
      await evaluate("document.querySelector('.pdp-buy button').click()");
      await sleep(200);
      check(await evaluate("document.querySelector('.pdp-price span').textContent"), actual['the-blade']);
      await evaluate("document.querySelectorAll('.pdp-nav button')[1].click()");
      await waitFor(`JSON.parse(localStorage.getItem('lc_cart_v1')||'[]').some(x=>x.slug==='the-blade' && x.price===${JSON.stringify(actual['the-blade'])})`, 'add survives product switch while catalogue is slow');
      fixtureDelayMs = 0;
      await go('/shop'); await sleep(1800);
      const shopText = await evaluate('document.body.innerText');
      assert(!shopText.includes('Explore genuine leather jackets, coats, hoodies, shirts and trousers, crafted with care and delivered nationwide.'), 'unverified shop claim must not return after hydration');
      assert(!shopText.includes('Genuine leather jackets and modern wear, handcrafted in Pakistan and delivered nationwide.'), 'unverified footer claim must not return after hydration');
      for (const slug of slugs) {
        const cardText = await evaluate(`[...document.querySelectorAll('a[href]')].find(a=>a.getAttribute('href').includes('/shop/${slug}'))?.innerText || ''`);
        assert(cardText.includes(actual[slug]), `visible shop listing ${slug} must match catalogue`);
      }
      for (const slug of slugs) {
        await go(`/shop/${slug}`);
        await evaluate("localStorage.removeItem('lc_cart_v1')");
        await command('Page.reload'); await sleep(500); await waitFor("document.readyState === 'complete' && !!document.querySelector('#product-add')", `product ${slug}`);
        const product = JSON.parse(await evaluate("document.querySelector('#lc-product-data').textContent"));
        check(product.product.price, actual[slug]);
        check(await evaluate("document.querySelector('.product-price').textContent"), actual[slug]);
        const schemaPrice = await evaluate(`JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find(x=>x['@type']==='Product').offers.price`);
        assert.equal(Number(schemaPrice), Number(actual[slug].replace(/[^0-9.]/g, '')), `schema ${slug}`);
        await evaluate("document.querySelector('#product-add').click()");
        await waitFor("JSON.parse(localStorage.getItem('lc_cart_v1')||'[]').length > 0", `add ${slug}`);
        await go('/cart'); await waitFor(`document.body.innerText.includes(${JSON.stringify(actual[slug])})`, `cart ${slug}`);
        await go('/checkout'); await waitFor(`document.body.innerText.includes(${JSON.stringify(actual[slug])})`, `checkout ${slug}`);
      }
      const bag = live.products.find(product => product.slug === 'cognac-top-handle-satchel' && product.enabled !== false);
      assert(bag, 'The enabled satchel must be present in the catalogue');
      await go('/shop/cognac-top-handle-satchel');
      await evaluate("localStorage.removeItem('lc_cart_v1')");
      await command('Page.reload'); await waitFor("document.readyState === 'complete' && !!document.querySelector('#product-add')", 'satchel product');
      check(await evaluate("document.querySelector('.product-price').textContent"), bag.price);
      const bagSchemaPrice = await evaluate(`JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find(x=>x['@type']==='Product').offers.price`);
      assert.equal(Number(bagSchemaPrice), Number(bag.price.replace(/[^0-9.]/g, '')), 'satchel schema price');
      assert(!(await evaluate("document.querySelector('#product-reviews').innerText.includes('this jacket')")), 'satchel review text must not call the product a jacket');
      await evaluate("document.querySelector('#product-add').click()");
      await waitFor("JSON.parse(localStorage.getItem('lc_cart_v1')||'[]').length > 0", 'add satchel');
      await go('/cart'); await waitFor(`document.body.innerText.includes(${JSON.stringify(bag.price)})`, 'satchel cart price');
      await go('/checkout'); await waitFor(`document.body.innerText.includes(${JSON.stringify(bag.price)})`, 'satchel checkout price');
      console.log(`${viewport.mobile ? 'mobile' : 'desktop'}: satchel product, schema, cart and checkout price passed`);
      console.log(`${viewport.mobile ? 'mobile' : 'desktop'}: five cards, previews, product data, schema, carts and checkout totals; switching, reopen and simulated price change passed`);
    }
    fixture = structuredClone(live);
    for (const variant of fixture.products.find(product => product.slug === 'the-blade').variants || []) variant.stock = 0;
    await evaluate("localStorage.removeItem('lc_cart_v1')");
    await go('/');
    await waitFor("document.querySelector('.rail-price')?.textContent === 'Check price'", 'sold-out catalogue removes the snapshot price');
    await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='View jacket').click()`);
    await waitFor("document.querySelector('.pdp')?.classList.contains('is-open')", 'sold-out preview opens');
    assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Price unavailable')?.disabled`), true, 'Sold-out catalogue must not permit add to cart');
    assert.equal(await evaluate("JSON.parse(localStorage.getItem('lc_cart_v1')||'[]').length"), 0, 'Sold-out product must not enter cart');
    fixture = null;
    await go('/'); await sleep(1800);
    check(await evaluate("document.querySelector('.rail-price').textContent"), 'Check price');
    assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Price unavailable')?.disabled`), true, 'Do not add a product using a guessed price');
    console.log('Original Rs 15,000 mismatch rejected; no order was placed.');
  } finally { if (ws) ws.close(); child.kill(); server.close(); }
}
main().catch(error => { console.error('Homepage pricing verification failed:', error.message); process.exitCode = 1; });
