const{test}=require('node:test');const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('awareness spotlight follows the current verified calendar record',()=>{
  const c=JSON.parse(read('awareness/current.json')).campaign,calendar=JSON.parse(read('awareness/calendar.json'));
  if(!c)return; // No verified active campaign is a permitted state.
  const entry=calendar.events.find(e=>e.key===c.key);
  assert.ok(entry,'Campaign must come from the vetted calendar');
  assert.equal(c.id,entry.key+'-'+c.year);
  assert.equal(c.sourceUrl,entry.sourceUrl);
  assert.ok(c.endExclusive>c.startDate,'Campaign must have a bounded lifespan');
});

test('home awareness is localized, date-gated and matches committed campaign',()=>{
  const h=read('index.html'),j=read('awareness.js'),css=read('awareness.css');
  const c=JSON.parse(read('awareness/current.json')).campaign;
  assert.match(h,/AWARENESS-SPOTLIGHT:START/);
  if(c){
    assert.ok(h.includes('data-awareness-start="'+c.startDate+'"'));
    assert.ok(h.includes('data-awareness-end="'+c.endExclusive+'"'));
    assert.ok(h.includes(c.pageUrl));
  }else assert.doesNotMatch(h,/id="awareness-spotlight"/);
  assert.match(h,/\/awareness\.js\?v=20261006-ribbon2/);
  assert.match(j,/today>=c\.startDate&&today<c\.endExclusive|t>=c\.startDate&&t<c\.endExclusive/);
  assert.match(j,/pt-BR/);
  assert.doesNotMatch(j,/setInterval|requestAnimationFrame/);
  assert.match(css,/prefers-reduced-motion/);
});

test('Alzheimer SEO page uses authoritative sources without partnership claim',()=>{const p=read('awareness/world-alzheimers-month-2026/index.html');assert.match(p,/World Alzheimer’s Month 2026/);assert.match(p,/The Earlier You Know, The More You Can Do/);assert.match(p,/September 21, 2026/);assert.ok(p.includes('href="https://www.alzint.org/get-involved/world-alzheimers-month/"'));assert.ok(p.includes('href="https://www.who.int/publications/i/item/B09867"'));assert.match(p,/not claiming an official partnership/i);});
test('bot is authoritative-source gated and controls expiry SEO',()=>{const b=read('tools/awareness-bot.mjs'),w=read('.github/workflows/unified-refresh.yml'),s=read('tools/update-sitemap.js');for(const x of['who.int','alzint.org','un.org','worldcancerday.org','nationalbreastcancer.org'])assert.ok(b.split("'").includes(x),x+' missing from the source list');assert.match(b,/noindex,follow/);assert.match(b,/syncHome/);assert.match(w,/git push origin HEAD:main/);assert.match(read('tools/unified-refresh.cjs'),/tools\/awareness-bot\.mjs/);assert.match(s,/awareness-urls\.json/);});
test('Awareness spotlight stays at the bottom above SEO footer on each scheduled refresh',()=>{
 const h=read('index.html'),bot=read('tools/awareness-bot.mjs'),start=h.indexOf('<!-- AWARENESS-SPOTLIGHT:START -->');
 assert.ok(start>h.indexOf('</main>'),'Spotlight must follow the complete homepage main content');
 assert.ok(start<h.indexOf('<footer class="seo-footer">'),'Spotlight must precede the footer');
 assert.equal((h.match(/<!-- AWARENESS-SPOTLIGHT:START -->/g)||[]).length,1);
 assert.ok(bot.includes("s=s.replace(footer,block(c)+'\\n\\n'+footer)"),'Bot must regenerate spotlight by the bottom footer');
 assert.ok(!bot.includes("m+'\\n'+block(c)"),'Bot must not regenerate spotlight under the header');
});


test('Live awareness refresh moves stale top card to bottom and never recreates one beneath header',async()=>{
 const {JSDOM}=require('jsdom');
 const {window:w}=new JSDOM('<!doctype html><html><body><header id="mh-topbox"></header><aside id="awareness-spotlight"><div class="awareness-card"><span class="awareness-eyebrow"></span><strong class="awareness-title"></strong><span class="awareness-body"></span><a class="awareness-cta"></a></div></aside><main></main><footer class="seo-footer"></footer></body></html>',{url:'https://matchapp.tv/',runScripts:'outside-only'});
 w.fetch=async(url)=>({ok:true,json:async()=>url.includes('current.json')?{campaign:{name:'World Alzheimer’s Month',startDate:'2026-01-01',endExclusive:'2099-01-01',pageUrl:'/awareness/world-alzheimers-month-2026/'}}:{events:[]}});
 w.eval(read('awareness.js'));
 w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 await new Promise(resolve=>setTimeout(resolve,0));
 const a=w.document.getElementById('awareness-spotlight'),f=w.document.querySelector('footer.seo-footer');
 assert.equal(a.nextElementSibling,f,'Runtime reparent must keep the awareness card above the actual footer');
 assert.equal(w.document.querySelectorAll('#awareness-spotlight').length,1,'Must never duplicate awareness card');
 w.close();
});

test('October breast-cancer campaign uses sourced pink ribbon and never inherits September purple',()=>{const cal=JSON.parse(read('awareness/calendar.json')),oct=cal.events.find(e=>e.key==='breast-cancer-awareness-month'),cur=JSON.parse(read('awareness/current.json')).campaign,h=read('index.html'),j=read('awareness.js'),css=read('awareness.css');assert.ok(oct);assert.equal(oct.ribbonColor,'#F58695');assert.equal(oct.ribbonColorName,'pink');assert.equal(new URL(oct.ribbonSourceUrl).origin,'https://www.nationalbreastcancer.org');assert.match(oct.ribbonVerifyTerm,/pink ribbon/i);if(cur?.key==='breast-cancer-awareness-month'){assert.equal(cur.ribbonColor,'#F58695');assert.equal(new URL(cur.ribbonSourceUrl).origin,'https://www.nationalbreastcancer.org');assert.match(h,/--awareness:#F58695/);}else if(cur?.ribbonColor){assert.match(h,new RegExp('--awareness:'+cur.ribbonColor.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));}assert.doesNotMatch(j,/#7b4db3/);assert.doesNotMatch(css,/--awareness:#7b4db3/);assert.match(css,/source-backed ribbon pop treatment/);assert.match(css,/awarenessRibbonPop/);assert.match(j,/awareness-ribbon-highlight/);});

test('generated awareness SEO stays source-backed and refreshable on every bot run',()=>{
 const bot=read('tools/awareness-bot.mjs'),p=read('awareness/breast-cancer-awareness-month-2026/index.html');
 assert.match(bot,/MATCHAPP-AWARENESS-GENERATED/);
 assert.match(bot,/seoSchema/);
 assert.match(bot,/BreadcrumbList/);
 assert.match(bot,/fs\.writeFileSync\(file,generic\(pageCampaign\)\)/);
 assert.doesNotMatch(bot,/if\(!fs\.existsSync\(file\)\)fs\.writeFileSync\(file,generic\(c\)\)/);
 assert.match(p,/application\/ld\+json/);
 assert.match(p,/property="og:title"/);
 assert.match(p,/name="twitter:card"/);
 assert.match(p,/rel="canonical"/);
 assert.match(p,/Breast Cancer Awareness Month 2026: Pink Ribbon, Dates & Official Resources \| MatchApp Ai/);
 assert.ok(p.includes('href="https://www.nationalbreastcancer.org/breast-cancer-ribbon/"'));
 assert.match(p,/who\.int\/initiatives\/global-breast-cancer-initiative/);
 assert.match(p,/<time datetime="2026-10-01">October 1, 2026<\/time>/);
});
