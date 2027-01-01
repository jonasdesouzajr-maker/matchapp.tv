'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync('browser-banner.js', 'utf8');
const consent = 'ma_adsterra_consent_v1';
const keys = {728:'7effbfde174b1397158b2c22b58ff883',320:'68e9ac19651daed7b897389328f76cef',300:'e095338695cef83d4822abc2a5d21a90'};

// No provider requests execute here. Fixtures verify page behavior and isolation,
// not third-party fill, paid impressions or revenue.
function fixture(t,{url='https://matchapp.tv/',width=390,kinds=[''],preferences=false,configure=()=>{}}={}) {
  const markup=preferences?'<div id="adsterra-preferences" hidden></div>':kinds.map(kind=>'<aside data-browser-banner="'+kind+'" hidden></aside>').join('');
  const dom=new JSDOM(markup,{url,runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>dom.window.close());
  const w=dom.window,panels=[...w.document.querySelectorAll('[data-browser-banner], #adsterra-preferences')];
  const widths=panels.map(()=>width),intersections=new Map(),timers=new Map(),frames=[];
  let nextTimer=0,visibility='visible';
  Object.defineProperty(w.document,'visibilityState',{configurable:true,get:()=>visibility});
  w.setTimeout=(callback,delay,...args)=>{const id=++nextTimer;timers.set(id,{callback,delay,args});return id;};
  w.clearTimeout=id=>timers.delete(id);
  w.IntersectionObserver=class{constructor(callback){this.callback=callback;}observe(panel){intersections.set(panel,this);}};
  panels.forEach((panel,i)=>{panel.getBoundingClientRect=()=>({width:widths[i]});});
  const create=w.document.createElement.bind(w.document);
  w.document.createElement=(...args)=>{const n=create(...args);if(String(args[0]).toLowerCase()==='iframe')frames.push(n);return n;};
  configure(w);w.eval(source);
  return {w,panels,host:panels[0],timers,frames,
    approach(i=0,near=true){intersections.get(panels[i])?.callback([{target:panels[i],isIntersecting:near}]);},
    resize(i,value){widths[i]=value;w.dispatchEvent(new w.Event('resize'));},
    visibility(value){visibility=value;w.document.dispatchEvent(new w.Event('visibilitychange'));},
    expire(delay=45000){for(const [id,timer] of [...timers])if(timer.delay===delay){timers.delete(id);timer.callback(...timer.args);}},
    notify(frame,state,{origin='null',sourceWindow=frame.contentWindow,type='ma-banner-status'}={}){
      w.dispatchEvent(new w.MessageEvent('message',{origin,source:sourceWindow,data:{type,state}}));
    }
  };
}
function options(frame) {
  const prefix='data:text/html;charset=utf-8,';
  assert.ok(frame.src.startsWith(prefix),'preserve isolated provider origin');
  assert.equal(frame.hasAttribute('srcdoc'),false);
  const markup=decodeURIComponent(frame.src.slice(prefix.length));
  const config=JSON.parse(markup.match(/window\.atOptions=(\{.*?\});/s)[1]);
  const scripts=JSDOM.fragment(markup).querySelectorAll('script[src]');
  assert.deepEqual(Array.from(scripts,n=>n.getAttribute('src')),['https://bancadeltempoidea.org/22/'+config.key]);
  assert.equal(frame.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  assert.equal(frame.referrerPolicy,'strict-origin');
  return config;
}
const allow=w=>w.localStorage.setItem(consent,'allow');
const house=panel=>panel.querySelector('.banner-house,a[href="/sponsor/"]');

for(const [width,expected] of [[319,null],[320,320],[390,320],[727,320],[728,728],[1280,728]]) {
  test('only a fitting approved banner loads after consent at '+width+'px',t=>{
    const f=fixture(t,{width});f.approach();
    assert.equal(f.frames.length,0);assert.ok(!house(f.host));
    f.host.querySelector('button').click();f.approach();f.w.dispatchEvent(new f.w.Event('resize'));
    const frame=f.host.querySelector('iframe');
    if(expected===null){assert.equal(frame,null);assert.equal(f.frames.length,0);return;}
    assert.equal(frame.width,String(expected));assert.equal(f.frames.length,1);
    assert.equal(options(frame).key,keys[expected]);assert.equal(f.host.dataset.providerState,'requested');
    assert.equal(frame.nextElementSibling,null,'paid frame has no adjacent sales card');
    f.w.localStorage.setItem(consent,'deny');f.w.dispatchEvent(new f.w.Event('storage'));
    assert.equal(f.host.querySelector('iframe'),null);assert.equal(f.timers.size,0);assert.ok(!house(f.host));
  });
}
test('consent does not bypass viewport or document visibility',t=>{
  const f=fixture(t,{configure:allow});assert.equal(f.frames.length,0);
  f.visibility('hidden');f.approach();assert.equal(f.frames.length,0);
  f.visibility('visible');assert.equal(f.frames.length,1);assert.equal(f.host.querySelectorAll('iframe').length,1);
});
for(const [name,configure] of Object.entries({
  Kids:w=>w.localStorage.setItem('match_kids_mode','true'),
  native:w=>Object.defineProperty(w.navigator,'userAgent',{value:'Android MatchAppAiAndroid'}),
  standalone:w=>Object.defineProperty(w.navigator,'standalone',{value:true}),
  nativeBridge:w=>{w.MatchAppNativeAuth={};},
  adFree:w=>w.localStorage.setItem('match_profile','{"is_ad_free":true}'),
  runtimeAdFree:w=>{w.MATCHAPP_IS_AD_FREE=true;},
  pro:w=>{w.MatchAppPro={isEntitled:()=>true};}
}))test(name+' excludes paid and first-party advertisements in every slot',t=>{
  const f=fixture(t,{kinds:['','match','footer'],width:900,configure:w=>{allow(w);configure(w);}});
  f.panels.forEach((_,i)=>f.approach(i));assert.equal(f.frames.length,0);
  assert.ok(f.panels.every(p=>p.hidden&&p.children.length===0));
});
for(const [name,configure] of Object.entries({
  gpc:w=>Object.defineProperty(w.navigator,'globalPrivacyControl',{value:true}),
  essential:w=>w.localStorage.setItem('match_cookie_choice','essential'),
  decline:w=>w.localStorage.setItem(consent,'deny')
}))test(name+' collapses all placements without a provider request',t=>{
  const f=fixture(t,{kinds:['','match','footer'],configure:w=>{allow(w);configure(w);}});
  f.panels.forEach((_,i)=>f.approach(i));assert.equal(f.frames.length,0);
  assert.ok(f.panels.every(p=>p.hidden&&p.children.length===0));assert.equal(f.w.document.querySelector('script[src]'),null);
});
for(const url of ['https://matchapp.tv/kids/','https://matchapp.tv/profile/profile.html','https://matchapp.cc/']) {
  test('no advertising outside approved routes: '+url,t=>{
    const f=fixture(t,{url,configure:allow});f.approach();assert.equal(f.frames.length,0);assert.equal(f.host.children.length,0);
  });
}
test('fresh consent activates secondary slots independently at their own viewport entry',t=>{
  const f=fixture(t,{kinds:['','match','footer'],width:900});f.approach();assert.equal(f.frames.length,0);
  f.host.querySelector('button').click();assert.equal(f.frames.length,1);assert.equal(f.panels[1].querySelector('iframe'),null);
  f.approach(1);assert.equal(options(f.panels[1].querySelector('iframe')).key,keys[300]);assert.equal(f.panels[2].querySelector('iframe'),null);
  f.approach(2);assert.deepEqual(f.panels.map(p=>options(p.querySelector('iframe')).key),[keys[728],keys[300],keys[320]]);
  assert.equal(new Set(f.frames.map(frame=>options(frame).key)).size,3);
});
test('mobile footer cannot consume or duplicate the primary mobile unit',t=>{
  const f=fixture(t,{kinds:['','match','footer'],width:390,configure:allow});f.approach(2);f.approach(1);f.approach(0);
  assert.deepEqual(f.frames.map(frame=>options(frame).key).sort(),[keys[300],keys[320]].sort());
  assert.equal(f.panels[2].querySelector('iframe'),null);assert.ok(!house(f.panels[2]));
});
test('duplicate format hosts never create duplicate paid inventory',t=>{
  const f=fixture(t,{kinds:['','match','match'],width:900,configure:allow});f.panels.forEach((_,i)=>f.approach(i));
  assert.equal(f.frames.length,2);assert.equal(f.panels[2].querySelector('iframe'),null);assert.ok(!house(f.panels[2]));
});
test('a loaded provider script is not a creative and retains the 45-second deadline',t=>{
  const f=fixture(t,{configure:allow});f.approach();f.notify(f.host.querySelector('iframe'),'script-loaded');
  assert.equal(f.host.dataset.providerState,'script-loaded');assert.equal(f.timers.size,1);
  assert.ok([...f.timers.values()].every(timer=>timer.delay===45000));f.expire();
  assert.equal(f.host.dataset.providerState,'unfilled');assert.equal(f.host.querySelector('iframe'),null);assert.ok(f.host.querySelector('[data-banner-retry]'));
});
test('cross-origin frame loading remains unverified and later statuses cannot downgrade visible content',t=>{
  const f=fixture(t,{configure:allow});f.approach();const frame=f.host.querySelector('iframe');
  f.notify(frame,'frame-loaded-unverified');assert.equal(f.host.dataset.providerState,'frame-loaded-unverified');
  assert.equal(f.host.querySelector('iframe'),frame);assert.equal(f.timers.size,0);
  f.notify(frame,'creative-visible');f.notify(frame,'script-loaded');f.notify(frame,'frame-loaded-unverified');
  assert.equal(f.host.dataset.providerState,'creative-visible');assert.equal(f.frames.length,1);
});
test('an unverified frame keeps the paid frame without rendering a sponsorship card',t=>{
  const f=fixture(t,{configure:allow});f.approach();
  const frame=f.host.querySelector('iframe');
  const style=f.w.document.createElement('style');
  style.textContent=fs.readFileSync('browser-banner.css','utf8').split('@layer')[0];
  f.w.document.head.appendChild(style);
  assert.equal(frame.nextElementSibling,null);
  for(const status of ['script-loaded','frame-loaded-unverified','script-loaded']) {
    f.notify(frame,status);
    assert.equal(f.host.querySelector('iframe'),frame);
    assert.equal(frame.nextElementSibling,null);
    assert.ok(!house(f.host));
  }
  assert.equal(f.host.dataset.providerState,'frame-loaded-unverified');
  f.notify(frame,'creative-visible');
  assert.equal(f.host.querySelector('.banner-awaiting'),null);assert.equal(f.host.querySelector('iframe'),frame);
  assert.equal(f.host.dataset.providerState,'creative-visible');assert.equal(f.frames.length,1);
});
test('status messages require the current frame, opaque origin, expected type and known state',t=>{
  const f=fixture(t,{kinds:['','match'],width:900,configure:allow});f.approach();f.approach(1);
  const frame=f.host.querySelector('iframe'),second=f.panels[1].querySelector('iframe');
  f.notify(frame,'creative-visible',{sourceWindow:f.w});f.notify(frame,'creative-visible',{origin:'https://matchapp.tv'});
  f.notify(frame,'creative-visible',{type:'unrelated'});f.notify(frame,'paid-impression');
  assert.equal(f.host.dataset.providerState,'requested');assert.equal(f.panels[1].dataset.providerState,'requested');
  f.notify(second,'creative-visible');assert.equal(f.host.dataset.providerState,'requested');assert.equal(f.panels[1].dataset.providerState,'creative-visible');
});
test('unfilled advertisements allow one manual retry and never refresh on timers or page events',t=>{
  const f=fixture(t,{configure:allow});f.approach();f.expire();
  for(let i=0;i<3;i++) {
    for(const type of ['resize','pageshow','storage'])f.w.dispatchEvent(new f.w.Event(type));
    f.approach();f.w.document.dispatchEvent(new f.w.Event('matchapp:languagechange'));f.expire();
  }
  assert.equal(f.frames.length,1);f.host.querySelector('[data-banner-retry]').click();
  assert.equal(f.frames.length,2);assert.equal(f.host.querySelectorAll('iframe').length,1);f.expire();
  assert.equal(f.host.querySelector('[data-banner-retry]'),null);f.approach();f.w.dispatchEvent(new f.w.Event('pageshow'));
  assert.equal(f.frames.length,2);assert.ok(!house(f.host));
});
test('manual retry still checks visibility and viewport eligibility',t=>{
  const f=fixture(t,{configure:allow});f.approach();f.notify(f.host.querySelector('iframe'),'request-failed');
  const retry=f.host.querySelector('[data-banner-retry]');assert.ok(retry);
  f.approach(0,false);retry.click();assert.equal(f.frames.length,1);
  f.approach();f.visibility('hidden');retry.click();assert.equal(f.frames.length,1);
  f.visibility('visible');retry.click();assert.equal(f.frames.length,2);
});
test('callbacks from replaced frames cannot affect a newer attempt',t=>{
  const f=fixture(t,{configure:allow});f.approach();const old=f.host.querySelector('iframe'),oldWindow=old.contentWindow;
  f.notify(old,'request-failed');assert.equal(f.host.dataset.providerState,'request-failed');assert.equal(f.timers.size,0);
  f.host.querySelector('[data-banner-retry]').click();const current=f.host.querySelector('iframe');
  f.notify(current,'creative-visible',{sourceWindow:oldWindow});f.notify(current,'request-failed',{sourceWindow:oldWindow});
  assert.equal(f.host.dataset.providerState,'requested');assert.equal(f.host.querySelector('iframe'),current);assert.equal(f.timers.size,1);
});
test('privacy withdrawal cancels all frames and their deadlines; later callbacks cannot restore them',t=>{
  const f=fixture(t,{kinds:['','match','footer'],width:900,configure:allow});f.panels.forEach((_,i)=>f.approach(i));
  const active=f.panels.map(p=>p.querySelector('iframe')),windows=active.map(frame=>frame.contentWindow);
  f.w.localStorage.setItem(consent,'deny');f.w.dispatchEvent(new f.w.Event('storage'));assert.equal(f.timers.size,0);
  active.forEach((frame,i)=>f.notify(frame,'creative-visible',{sourceWindow:windows[i]}));
  assert.ok(f.panels.every(p=>p.hidden&&p.children.length===0));assert.equal(f.frames.length,3);
  f.w.MATCHAPP_IS_AD_FREE=true;f.w.document.dispatchEvent(new f.w.Event('matchapp:profilehydrated'));
  assert.ok(f.panels.every(p=>p.hidden&&p.children.length===0));
});
test('narrowing the viewport removes an oversized advertisement without scaling or repeated requests',t=>{
  const f=fixture(t,{width:900,configure:allow});f.approach();assert.equal(f.host.querySelector('iframe').width,'728');
  f.resize(0,390);assert.equal(f.host.querySelector('iframe'),null);assert.ok(!house(f.host));
  for(const width of [900,390,900,390])f.resize(0,width);
  assert.equal(f.frames.length,1);assert.equal(f.timers.size,0);
});
test('desktop-to-mobile resizing cannot offer a primary retry for the footer-owned mobile unit',t=>{
  const f=fixture(t,{kinds:['','match','footer'],width:900,configure:allow});
  f.panels.forEach((_,i)=>f.approach(i));
  assert.deepEqual(f.panels.map(p=>options(p.querySelector('iframe')).key),[keys[728],keys[300],keys[320]]);
  const footerFrame=f.panels[2].querySelector('iframe');
  f.panels.forEach((_,i)=>f.resize(i,390));
  assert.equal(f.host.querySelector('iframe'),null);assert.ok(!house(f.host));
  assert.equal(f.host.querySelector('[data-banner-retry]'),null,'the fitting 320px key is already owned by the footer');
  assert.equal(f.panels[2].querySelector('iframe'),footerFrame);assert.equal(options(footerFrame).key,keys[320]);
  f.resize(0,900);assert.ok(f.host.querySelector('[data-banner-retry]'),'its own 728px unit can be retried when it fits');
  f.resize(0,390);assert.equal(f.host.querySelector('[data-banner-retry]'),null,'the unavailable retry disappears when narrowed again');
  f.w.dispatchEvent(new f.w.Event('pageshow'));f.approach();
  assert.equal(f.host.querySelector('[data-banner-retry]'),null);assert.equal(f.frames.length,3);
});
for(const [name,profile] of [['malformed profile','{broken'],['false entitlement','{"is_ad_free":false}'],['string is not an entitlement','{"is_ad_free":"false"}']]) {
  test(name+' does not suppress an otherwise eligible advertisement',t=>{
    const f=fixture(t,{configure:w=>{allow(w);w.localStorage.setItem('match_profile',profile);}});f.approach();assert.equal(f.frames.length,1);
  });
}
test('unavailable storage retains consent choices without silently allowing provider requests',t=>{
  const f=fixture(t,{configure:w=>Object.defineProperty(w,'localStorage',{configurable:true,get(){throw new Error('Storage unavailable');}})});
  f.approach();assert.equal(f.frames.length,0);assert.ok(!house(f.host));f.host.querySelector('button').click();
  assert.equal(f.frames.length,0);assert.equal(f.host.hidden,false);assert.ok(!house(f.host));
});
test('cookie preferences support withdrawal without requesting an advertisement',t=>{
  const f=fixture(t,{url:'https://matchapp.tv/cookies.html',preferences:true,configure:allow});
  f.host.querySelectorAll('button')[1].click();assert.equal(f.w.localStorage.getItem(consent),'deny');assert.equal(f.frames.length,0);
  assert.equal(f.host.querySelectorAll('button')[1].getAttribute('aria-pressed'),'true');
});
for(const [name,configure] of Object.entries({
  essential:w=>w.localStorage.setItem('match_cookie_choice','essential'),
  gpc:w=>Object.defineProperty(w.navigator,'globalPrivacyControl',{value:true})
}))test(name+' restriction remains inspectable without enabling unrelated tracking',t=>{
  const f=fixture(t,{url:'https://matchapp.tv/cookies.html',preferences:true,configure});
  assert.equal(f.host.hidden,false);assert.ok(f.host.textContent.trim().length>0);
  for(const button of f.host.querySelectorAll('button'))button.click();
  assert.equal(f.frames.length,0);if(name==='essential')assert.equal(f.w.localStorage.getItem('match_cookie_choice'),'essential');
});
test('eligible pages declare distinct placements and exactly one shared advertising engine',t=>{
  for(const [file,pathname,count] of [['index.html','/',3],['explore.html','/explore.html',3],['events-archive.html','/events-archive.html',3],['discover.html','/discover.html',3],
    ["music-discovery/index.html","/music-discovery/",3],
    ["music-discovery/pt-br/index.html","/music-discovery/pt-br/",3],
    ["trending/first-episodes/index.html","/trending/first-episodes/",3],
    ["trending/first-episodes/pt-br/index.html","/trending/first-episodes/pt-br/",3],
    ["trending/movie-night/index.html","/trending/movie-night/",3],
    ["trending/movie-night/pt-br/index.html","/trending/movie-night/pt-br/",3],
    ["watch-night/index.html","/watch-night/",3],
    ["pt-br/noite-de-filme/index.html","/pt-br/noite-de-filme/",3],
    ["ferramentas/index.html","/ferramentas/",3],
    ["ferramentas/en/what-to-watch-in-47-minutes.html","/ferramentas/en/what-to-watch-in-47-minutes.html",3],
    ["ferramentas/o-que-assistir-em-47-minutos.html","/ferramentas/o-que-assistir-em-47-minutos.html",3],
    ["ferramentas/assistir-com-a-mae.html","/ferramentas/assistir-com-a-mae.html",3],
    ["ferramentas/casal-sem-briga.html","/ferramentas/casal-sem-briga.html",3],
    ["ferramentas/por-pais-e-idioma.html","/ferramentas/por-pais-e-idioma.html",3],
    ["ferramentas/por-tempo-e-humor.html","/ferramentas/por-tempo-e-humor.html",3],
    ["ferramentas/sem-spoiler.html","/ferramentas/sem-spoiler.html",3]
  ]) {
    const dom=new JSDOM(fs.readFileSync(file,'utf8'));
    try {
      const d=dom.window.document;
      const adaptive=['index.html','explore.html'].includes(file)||/^(music-discovery|ferramentas)\//.test(file);
      assert.equal(d.querySelectorAll('[data-browser-banner="adaptive"]').length,Number(adaptive),file);
      assert.equal(d.querySelectorAll('[data-browser-banner]').length,count+Number(adaptive),file);
      assert.equal(d.querySelectorAll('[data-browser-banner="match"]').length,1,file);
      assert.equal(d.querySelectorAll('[data-browser-banner="footer"]').length,count===3?1:0,file);
      assert.equal(d.querySelectorAll('script[src^="/browser-banner.js"]').length,1,file);
      if(file==='explore.html')assert.ok(d.querySelector('.ref-explore-hero + [data-browser-banner]'));
    } finally {dom.window.close();}
    const f=fixture(t,{url:'https://matchapp.tv'+pathname,configure:allow});f.approach();assert.equal(f.frames.length,1,pathname);
  }
});

for(const [width,expected] of [[299,[]],[320,[320,300]],[390,[320,300]],[728,[728,300,320]],[1024,[728,300,320]]]){
 test('guide banners fit '+width+'px with one use per approved size',t=>{
   const f=fixture(t,{url:'https://matchapp.tv/music-discovery/pt-br/',width,kinds:['','match','footer'],configure:allow});
   [0,1,2].forEach(i=>f.approach(i));
   assert.deepEqual(f.frames.map(frame=>+frame.width),expected);
   const ids=f.frames.map(frame=>options(frame).key);
   assert.equal(new Set(ids).size,ids.length);
 });
}
for(const [mode,configure] of Object.entries({
  noConsent:()=>{}, declined:w=>w.localStorage.setItem(consent,'deny'),
  native:w=>{allow(w);w.MatchAppNativeAuth={}},
  kids:w=>{allow(w);w.localStorage.setItem('match_kids_mode','true')},
  entitlement:w=>{allow(w);w.localStorage.setItem('match_profile','{"is_ad_free":true}')},
  pro:w=>{allow(w);w.MatchAppTokens={isPro:()=>true}},
  essential:w=>{allow(w);w.localStorage.setItem('match_cookie_choice','essential')},
  gpc:w=>{allow(w);Object.defineProperty(w.navigator,'globalPrivacyControl',{value:true})}
}))test('new viewing guides honor '+mode+' in all slots',t=>{
  const f=fixture(t,{url:'https://matchapp.tv/trending/movie-night/',width:800,kinds:['','match','footer'],configure});
  [0,1,2].forEach(i=>f.approach(i));
  assert.equal(f.frames.length,0);
});
test('unknown subpages of a public guide stay excluded',t=>{
 const f=fixture(t,{url:'https://matchapp.tv/music-discovery/private/',width:850,kinds:['','match','footer'],configure:allow});
 [0,1,2].forEach(i=>f.approach(i));
 assert.equal(f.frames.length,0);
});

for (const [width,height,format] of [[275,3200,null],[390,900,null],[390,2700,'native'],[468,4200,'compact'],[820,4200,'compact']]) {
  test('adaptive break on a '+width+' × '+height+' page fits, protects the origin and never repeats',t=>{
    const f=fixture(t,{width,kinds:['','adaptive'],configure:w=>{
      allow(w);
      Object.defineProperty(w.document.body,'scrollHeight',{value:height});
    }});
    f.approach(1);
    assert.equal(f.frames.length,format ? 1 : 0);
    if (!format) return;
    const ad=f.frames[0];
    assert.ok(+ad.width<=width);
    if (format==='compact') {
      const cfg=options(ad);
      assert.equal(cfg.width,468);
      assert.equal(cfg.height,60);
    } else {
      const frag=JSDOM.fragment(decodeURIComponent(ad.src.split(',').slice(1).join(',')));
      assert.equal(frag.querySelectorAll('script[src]').length,1);
      const src=frag.querySelector('script[src]').src;
      assert.match(src,/^https:\/\/bancadeltempoidea\.org\/21\/[a-f0-9]{32}$/);
      assert.ok(frag.getElementById('container-'+src.split('/').pop()));
      assert.ok(!ad.hasAttribute('srcdoc') && ad.hasAttribute('sandbox'));
      const resize=(origin,px)=>f.w.dispatchEvent(new f.w.MessageEvent('message',{source:ad.contentWindow,origin,data:{type:'ma-banner-status',state:'height',height:px}}));
      resize('https://example.org',311);
      assert.equal(ad.height,'250');
      resize('null',311);
      assert.equal(ad.height,'311');
      resize('null',900);
      assert.equal(f.panels[1].hidden,true);
    }
    f.approach(1,false);f.approach(1,true);
    assert.equal(f.frames.length,1);
  });
}
test('the new native and compact formats require specific consent and disappear on revocation',t=>{
 const f=fixture(t,{width:820,kinds:['','adaptive'],configure:w=>Object.defineProperty(w.document.body,'scrollHeight',{value:3200})});
 f.approach(1);
 assert.equal(f.frames.length,0);
 f.host.querySelector('button').click();
 assert.equal(f.frames.length,1);
 f.w.localStorage.setItem(consent,'deny');
 f.w.dispatchEvent(new f.w.Event('storage'));
 assert.equal(f.panels[1].querySelector('iframe'),null);
});
