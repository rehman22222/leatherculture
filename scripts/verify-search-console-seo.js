'use strict';
const assert = require('node:assert/strict');
const api = require('../lib/search-console-seo');
const runUnitChecks = function(api,assert){
  const {applySearchConsoleMetadata,applyBlogSearchMetadata,preferJacketCollection,expectedSeo}=api;
  const product={slug:"the-nomad",category:"leather-jackets",price:"Rs 18,999",name:"The Nomad",variants:[{stock:3}],material:""};
  const category={id:"leather-jackets",slug:"leather-jackets",indexable:true,enabled:true,description:"Owner copy"};
  const settings={pages:[{path:"/shop",metaTitle:"Old shop title"},{path:"/about",metaTitle:"About owner"}],products:[product,{slug:"new-design",metaTitle:"New owner title"}],categories:[category,{slug:"leather-bags",metaTitle:"Keep bags"}]};
  const snapshot=JSON.stringify(settings);
  const changed=applySearchConsoleMetadata(settings);
  assert(changed.products[0].metaTitle===expectedSeo("/shop/the-nomad").metaTitle,"Nomad target");
  assert(changed.products[0].price===product.price&&changed.products[0].variants===product.variants&&changed.products[0].material===product.material,"catalogue facts unchanged");
  assert(changed.products[1]===settings.products[1],"unrelated product unchanged");
  assert(changed.pages[0].metaTitle===expectedSeo("/shop").metaTitle&&changed.pages[1]===settings.pages[1],"shop only, unrelated page unchanged");
  assert(changed.categories[0].metaDescription===expectedSeo("/collections/leather-jackets").metaDescription&&changed.categories[0].description==="Owner copy","collection metadata only");
  assert(changed.categories[1]===settings.categories[1],"unrelated category unchanged");
  assert(JSON.stringify(settings)===snapshot,"source settings immutable");
  assert(JSON.stringify(applySearchConsoleMetadata(changed))===JSON.stringify(changed),"metadata idempotent");
  const disabled={...settings,products:[{...product,enabled:false}]};
  assert(applySearchConsoleMetadata(disabled).categories[0]===category,"empty collection unaffected");
  const post={slug:"how-to-choose-leather-jacket-pakistan",metaTitle:"How to Choose a Leather Jacket in Pakistan | LeatherCulture",metaDescription:"Owner-provided description",body:'<p>Browse <a href="/shop">the LeatherCulture collection</a>.</p>'};
  const updated=applyBlogSearchMetadata(post);
  assert(updated.metaTitle.includes("Fit & Buying Checks")&&updated.metaDescription===post.metaDescription&&updated.body===post.body,"known blog title only");
  assert(applyBlogSearchMetadata({...post,metaTitle:"Custom title"}).metaTitle==="Custom title","custom CMS metadata preserved");
  assert(JSON.stringify(applyBlogSearchMetadata(updated))===JSON.stringify(updated),"blog metadata idempotent");
  const body=preferJacketCollection(post.body,post,settings);
  assert(body.includes('href="/collections/leather-jackets"'),"commercial link destination");
  assert(preferJacketCollection(body,post,settings)===body,"link idempotent");
  assert(preferJacketCollection(post.body,post,disabled)===post.body,"no link to empty category");
  assert(preferJacketCollection(post.body,{slug:"other-post"},settings)===post.body,"unrelated article untouched");
  assert(preferJacketCollection('<p><a href="/shop">Other anchor</a></p>',post,settings).includes('href="/shop"'),"custom link untouched");
  for (const [slug, anchor] of [
    ['leather-jacket-karachi-pakistan', 'jacket collection'],
    ['leather-jacket-manufacturing-pakistan', 'current LeatherCulture collection'],
    ['leather-jacket-workshop-pakistan', 'current LeatherCulture collection'],
    ['leather-jacket-repair-pakistan', 'current LeatherCulture collection'],
    ['leather-jacket-shalwar-kameez-pakistan', "LeatherCulture's jacket collection"]
  ]) {
    const before = `<p>Browse <a href="/shop">${anchor}</a>.</p>`;
    const after = preferJacketCollection(before, { slug }, settings);
    assert.equal(after, `<p>Browse <a href="/collections/leather-jackets">${anchor}</a>.</p>`, `${slug} contextual link`);
    assert.equal(preferJacketCollection(after, { slug }, settings), after, `${slug} idempotence`);
    assert.equal(preferJacketCollection(before, { slug }, disabled), before, `${slug} disabled collection`);
    assert.equal(preferJacketCollection('<p><a href="/shop">Owner-edited wording</a></p>', { slug }, settings), '<p><a href="/shop">Owner-edited wording</a></p>', `${slug} owner edit preserved`);
  }
};
runUnitChecks(api, assert);
console.log('Search Console SEO fixture checks passed.');
