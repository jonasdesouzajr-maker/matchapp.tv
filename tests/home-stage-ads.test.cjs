const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('Home top-level fold bars share the full Match/Ask stage width',()=>{
  const css=read('matchapp-ia.css');
  const pass=css.slice(css.indexOf('2026-09-21 coherent Home stage + AdSense placement pass'));
  assert.match(pass,/\.lazy-head\[data-fold-key="concierge"\]/);
  assert.match(pass,/\.lazy-head\[data-fold-key="together"\]/);
  assert.match(pass,/#premiere-disclosure>summary/);
  assert.match(pass,/#weekly-pick-disclosure>summary/);
  assert.match(pass,/width:100%!important;[\s\S]*max-width:100%!important/);
});

test('Home matcher keeps Mood, Format and Platform inside with compact gaps',()=>{
  const css=read('matchapp-ia.css');
  const pass=css.slice(css.indexOf('2026-09-21 coherent Home stage + AdSense placement pass'));
  assert.match(pass,/\.ma-concierge #questionnaire-box\{[\s\S]*padding:10px 12px 12px!important/);
  assert.match(pass,/\.ma-concierge \.ma-filter-row\{[\s\S]*gap:6px!important/);
  assert.match(pass,/\.ma-concierge \.ma-filter-label\{[\s\S]*padding:0 4px 2px!important/);
  assert.match(pass,/\.ma-concierge \.ma-chip-row\{[\s\S]*gap:6px!important/);
});

test('Home keeps two desktop AdSense rails and three subtle tablet/mobile in-flow slots',()=>{
  const html=read('index.html');
  const css=read('matchapp-ia.css');
  const ia=read('matchapp-ia.js');
  assert.equal((html.match(/class="sidebar-ad-left premium-ad-frame"/g)||[]).length,1);
  assert.equal((html.match(/class="sidebar-ad-right premium-ad-frame"/g)||[]).length,1);
  assert.equal((html.match(/class="ad-banner-container premium-ad-frame/g)||[]).length,3);
  assert.equal((html.match(/class="ad-banner-container premium-ad-frame ma-together-ad"/g)||[]).length,1);
  assert.match(html,/ma-together-ad[\s\S]*style="display:block; width:100%; min-height:120px;"[\s\S]*data-ad-format="auto"[\s\S]*data-full-width-responsive="true"/);
  const leftAt=html.indexOf('class="sidebar-ad-left premium-ad-frame"');
  const rightAt=html.indexOf('class="sidebar-ad-right premium-ad-frame"');
  const contentAt=html.indexOf('<section class="container">',leftAt);
  assert.ok(leftAt>=0&&rightAt>leftAt&&contentAt>rightAt,'desktop side rails must be adjacent before in-content ad units so both initialize');
  const pass=css.slice(css.indexOf('2026-09-21 coherent Home stage + AdSense placement pass'));
  assert.match(pass,/@media\(min-width:1180px\)[\s\S]*sidebar-ad-left[\s\S]*sidebar-ad-right[\s\S]*display:flex!important/);
  assert.match(pass,/@media\(max-width:767px\)[\s\S]*ad-banner-container\.ma-inline-ad[\s\S]*min-height:92px!important/);
  assert.match(ia,/ads\.forEach\(ad=>ad\.classList\.add\('ma-inline-ad'\)\)/);
  // The real IA's rail -> Ask entry -> Match order is checked behaviorally in
  // home-prepaint.test.cjs with all five ad slots present.
  assert.doesNotMatch(ia,/if\(ads\[0\]&&trending\)after\(trending,ads\[0\]\)/,'no ad may be injected between Top Titles and the primary action');
  assert.doesNotMatch(ia,/if\(ads\[1\]&&week\)after\(week,ads\[1\]\)/,'Together sponsor cannot follow the premiere at runtime');
  assert.match(ia,/const togetherAd=qs\('\.ma-together-ad',container\)/);
  assert.match(ia,/if\(togetherAd\)after\(tg,togetherAd\)/,'The sponsored slot must follow the full Together card at runtime');
  assert.match(ia,/if\(ads\[2\]\)after\(events\|\|swift\|\|anchor,ads\[2\]\)/);
});

test('screenshot regression: collapsed headers are not capped narrower than opened stage',()=>{
  const css=read('matchapp-ia.css');
  const pass=css.slice(css.indexOf('2026-09-21 screenshot geometry correction'));
  assert.match(pass,/\.lazy-head\[data-fold-key="concierge"\]/);
  assert.match(pass,/\.lazy-head\[data-fold-key="together"\]/);
  assert.match(pass,/#premiere-disclosure>summary/);
  assert.match(pass,/#weekly-pick-disclosure>summary/);
  assert.match(pass,/max-width:none!important/);
  assert.doesNotMatch(pass,/720px/);
});

test('screenshot regression: Mood Format Platform have visible inner inset',()=>{
  const css=read('matchapp-ia.css');
  const pass=css.slice(css.indexOf('2026-09-21 screenshot geometry correction'));
  assert.match(pass,/#questionnaire-box\{[\s\S]*padding:16px 16px 14px!important/);
  assert.match(pass,/\.ma-filter-label\{[\s\S]*padding:0 6px 2px!important/);
  assert.match(pass,/\.ma-chip-row\{[\s\S]*padding:2px 6px 4px!important/);
  assert.match(pass,/\.ma-filter-row:first-child\{[\s\S]*padding-top:6px!important/);
});

test('homepage keeps the locked desktop rails and responsive mobile slots',()=>{
  const html=read('index.html');
  const compact=html.slice(html.indexOf('<style id="mh-compact">'),html.indexOf('</style>',html.indexOf('<style id="mh-compact">')));
  assert.match(compact,/@media\(max-width:1179px\)[\s\S]*sidebar-ad-left[\s\S]*display:none!important/);
  const guard=html.slice(html.indexOf('<style id="mobile-ad-blank-guard">'),html.indexOf('</style>',html.indexOf('<style id="mobile-ad-blank-guard">')));
  assert.doesNotMatch(guard,/min-height:250px/);
  assert.match(guard,/ma-inline-ad ins\.adsbygoogle[\s\S]*width:100%/);
  assert.ok(html.includes('/browser-banner.js?v=20261215-compact1'));
  assert.doesNotMatch(html, /src="\/ads-init\.js/);
  const init=read('ads-init.js');
  assert.match(init,/\.push\(\{element:slot\}\)/);
  assert.doesNotMatch(init,/\.push\(\{\}\)/);
  assert.ok(html.includes('/home-8k-layout.css?v=20260924-adfull1'));
  const layout=read('home-8k-layout.css');
  assert.match(layout,/@media\(min-width:1180px\)[\s\S]*\.ad-banner-container\.ma-together-ad\{[\s\S]*min-height:148px!important[\s\S]*ins\.adsbygoogle\{[\s\S]*width:100%!important[\s\S]*min-height:120px!important/);
});


test('owner-approved Together sponsorship follows its fold and retains the exact manual inventory',()=>{
 const {JSDOM}=require('jsdom');
 const doc=new JSDOM(read('index.html')).window.document;
 const together=doc.querySelector('.tg-entry');
 const ad=doc.querySelector('.ma-together-ad');
 assert.ok(together&&ad,'Both direct child sections must exist so existing ad runtime still finds this slot');
 assert.equal(together.nextElementSibling,ad,'Full-width sponsored content must follow the Together card');
 assert.equal(ad.nextElementSibling?.id,'premiere-disclosure','The next premium fold remains after the sponsored slot');
 const ins=ad.querySelector('ins.adsbygoogle');
 assert.ok(ins);
 assert.equal(ins.getAttribute('data-ad-format'),'auto');
 assert.equal(ins.getAttribute('data-full-width-responsive'),'true');
 assert.equal(doc.querySelectorAll('ins.adsbygoogle').length,5,'Never duplicate or drop any protected slot');
});


test('live sponsor verification follows the real locked container and ignores legitimate Auto-ad growth',()=>{
 const smoke=read('tools/live-production-smoke.cjs');
 assert.ok(smoke.includes("sameLockedContainer:parent===card.parentElement&&!!parent?.matches('section.container')"));
 assert.ok(smoke.includes('adjacent:card.nextElementSibling===ad'));
 assert.ok(smoke.includes('sponsor.sameLockedContainer&&sponsor.adjacent'));
 assert.ok(!smoke.includes("ad.parentElement.matches('main.page-wrapper')"),'Do not require a parent the locked homepage markup never uses');
 assert.ok(smoke.includes('manualCount:document.querySelectorAll('));
 assert.ok(smoke.includes('ins.adsbygoogle[data-ad-slot="2595698117"]'));
 assert.ok(smoke.includes('sponsor.manualCount===5'));
 assert.ok(smoke.includes('totalCount:document.querySelectorAll('),'Auto-ad count is reported, not mistakenly treated as inventory drift');
 assert.ok(!smoke.includes('sponsor.count===5'));
});

test('browser Home ads stay outside the matcher and retain a separate lower-page placement',t=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM(read('index.html'));
 t.after(()=>dom.window.close());
 const doc=dom.window.document;
 const slots=[...doc.querySelectorAll('[data-browser-banner]')];
 assert.deepEqual(slots.map(slot=>slot.dataset.browserBanner),['','match','adaptive','footer']);
 assert.equal(slots[0].previousElementSibling?.className,'home-hero');
 assert.equal(slots[1].previousElementSibling?.id,'result-box');
 assert.equal(slots[2].nextElementSibling?.id,'global-events');
 assert.equal(slots[3].nextElementSibling,doc.querySelector('footer.seo-footer'));
 for(const slot of slots){
  assert.ok(slot.hidden,'the loader must evaluate consent, entitlements and device before showing a slot');
  assert.equal(slot.closest('#questionnaire-box,#result-box,#search-box,.tg-entry'),null,'ads must not cover or replace matching controls or results');
 }
});

test('Explore and Events put ads at content breaks without replacing editorial cards',t=>{
 const {JSDOM}=require('jsdom');
 for(const file of ['explore.html','events-archive.html']){
  const dom=new JSDOM(read(file));
  t.after(()=>dom.window.close());
  const doc=dom.window.document;
  assert.deepEqual([...doc.querySelectorAll('[data-browser-banner]')].map(slot=>slot.dataset.browserBanner),file==='explore.html'?['','adaptive','match','footer']:['','match','footer']);
  const rectangle=doc.querySelector('[data-browser-banner="match"]');
  const footer=doc.querySelector('[data-browser-banner="footer"]');
  assert.equal(rectangle.closest('article,a'),null,'an advertisement is independent of an editorial card or its link');
  assert.equal(footer.parentElement,doc.querySelector('main'));
  assert.equal(footer.nextElementSibling,null,'the lower slot remains the last content element before the legal footer');
  if(file==='explore.html'){
   assert.equal(rectangle.previousElementSibling?.id,'explore-topics');
   assert.ok(rectangle.nextElementSibling?.matches('.ref-explore-more'));
  }else{
   const grid=doc.querySelector('.event-archive-grid');
   assert.equal(rectangle.parentElement,grid);
   assert.equal(rectangle.style.gridColumn,'1/-1','the rectangular ad must span the event grid instead of squeezing an event card');
   const cards=[...grid.querySelectorAll(':scope > article[data-event-slug]')];
   assert.ok(cards.length>4);
   assert.equal(cards[3].nextElementSibling,rectangle);
   assert.equal(rectangle.nextElementSibling,cards[4]);
   assert.equal(footer.previousElementSibling,grid);
  }
 }
});

test('Discover ad slots stay outside the private conversation and input controls',t=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM(read('discover.html'));
 t.after(()=>dom.window.close());
 const doc=dom.window.document;
 const slots=[...doc.querySelectorAll('[data-browser-banner]')];
 assert.deepEqual(slots.map(slot=>slot.dataset.browserBanner),['','match','footer']);
 assert.equal(slots[2].previousElementSibling,doc.querySelector('[data-ma-benefits]'));
 assert.equal(doc.querySelector('[data-ma-benefits]').previousElementSibling,doc.querySelector('.ma-discover-editorial'));
 assert.equal(slots[0].parentElement,doc.querySelector('main.wrap'));
 assert.equal(slots[0].nextElementSibling,doc.querySelector('.discover-head'));
 assert.equal(slots[1].parentElement,doc.querySelector('main.wrap'));
 assert.equal(slots[1].previousElementSibling?.id,'discover-empty');
 for(const slot of slots) assert.equal(slot.closest('#chat-log,.discover-head,.composer,#discover-loading'),null);
 assert.equal(doc.querySelectorAll('#chat-log').length,1);
 assert.equal(doc.querySelectorAll('#discover-new-input').length,1);
 assert.equal(doc.querySelectorAll('script[src^="/browser-banner.js"]').length,1);
 assert.equal(doc.querySelectorAll('link[href^="/browser-banner.css"]').length,1);
});
