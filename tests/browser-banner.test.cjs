'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync('browser-banner.js','utf8');
const consent = 'ma_adsterra_consent_v1';

function fixture(t, {url='https://matchapp.tv/', width=390, configure=()=>{}}={}) {
  const dom = new JSDOM('<aside data-browser-banner hidden></aside>', {url, runScripts:'outside-only', pretendToBeVisual:true});
  t.after(()=>dom.window.close());
  const w = dom.window, host = w.document.querySelector('aside');
  let notify = ()=>{};
  w.IntersectionObserver = class {constructor(fn){notify=fn;} observe(){}};
  host.getBoundingClientRect = ()=>({width});
  configure(w);
  w.eval(source);
  return {host, w, approach:()=>notify([{isIntersecting:true}])};
}

for (const width of [319,320,390,727,728,1280]) {
  test('one first-party placement at '+width+'px, including with prior Adsterra consent',t=>{
    const {w,host,approach}=fixture(t,{width,configure:w=>w.localStorage.setItem(consent,'allow')});
    approach(); w.dispatchEvent(new w.Event('resize'));
    assert.equal(host.hidden,false);
    assert.deepEqual([...host.children].map(el=>el.tagName),['SMALL','A','A']);
    assert.equal(host.querySelector('small').textContent,'Advertisement');
    assert.equal(host.querySelector('img').getAttribute('src'),'/assets/brand/memoruna-icon.webp');
    assert.equal(host.querySelector('.browser-ad-main').href,'https://play.google.com/store/apps/details?id=com.jonas.luminamatch');
    assert.equal(host.querySelector('.browser-ad-sponsor').href,'https://matchapp.tv/sponsor/');
    assert.equal(host.querySelector('iframe,script,video,img[src^="http"]'),null);
    w.localStorage.setItem(consent,'deny');
    w.dispatchEvent(new w.Event('storage'));
    assert.equal(host.hidden,true);
    assert.equal(host.children.length,0);
  });
}
test('later ad-free entitlement removes sponsorship',t=>{
  const {host,w}=fixture(t);
  assert.ok(host.querySelector('a'));
  w.MATCHAPP_IS_AD_FREE=true;
  w.document.dispatchEvent(new w.Event('matchapp:profilehydrated'));
  assert.equal(host.children.length,0);
});
for(const [name,configure] of Object.entries({
  Kids:w=>w.localStorage.setItem('match_kids_mode','true'),
  native:w=>Object.defineProperty(w.navigator,'userAgent',{value:'Android MatchAppAiAndroid'}),
  standalone:w=>Object.defineProperty(w.navigator,'standalone',{value:true}),
  adFree:w=>w.localStorage.setItem('match_profile','{"is_ad_free":true}'),
  pro:w=>{w.MatchAppPro={isEntitled:()=>true};},
  gpc:w=>Object.defineProperty(w.navigator,'globalPrivacyControl',{value:true}),
  essential:w=>w.localStorage.setItem('match_cookie_choice','essential'),
  decline:w=>w.localStorage.setItem(consent,'deny')
})){
  test(name+' suppresses banners and the banner prompt',t=>{
    const {host,approach}=fixture(t,{configure:w=>{w.localStorage.setItem(consent,'allow');configure(w);}});
    approach();assert.equal(host.hidden,true);assert.equal(host.children.length,0);
  });
}
for(const url of ['https://matchapp.tv/kids/','https://matchapp.tv/profile/profile.html','https://matchapp.cc/']){
  test('no banner on '+url,t=>{
    const {host,approach}=fixture(t,{url,configure:w=>w.localStorage.setItem(consent,'allow')});
    approach();assert.equal(host.children.length,0);
  });
}

test('Home, Explore and Events ship a single working sponsorship link at their editorial breaks', t => {
  for (const [file,pathname] of [['index.html','/'],['explore.html','/explore.html'],['events-archive.html','/events-archive.html']]) {
    const dom = new JSDOM(fs.readFileSync(file,'utf8'));
    assert.equal(dom.window.document.querySelectorAll('[data-browser-banner]').length,1,file);
    assert.equal(dom.window.document.querySelectorAll('script[src^="/browser-banner.js"]').length,1,file);
    dom.window.close();
    const {host} = fixture(t,{url:'https://matchapp.tv'+pathname});
    assert.equal(host.querySelector('a[href="/sponsor/"]').href,'https://matchapp.tv/sponsor/');
  }
});
