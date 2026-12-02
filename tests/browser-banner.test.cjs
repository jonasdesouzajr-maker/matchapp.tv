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

for (const [width, expected] of [[319,null],[320,320],[390,320],[727,320],[728,728],[1280,728]]) {
  test('one fitting opt-in banner at '+width+'px',t=>{
    const {w,host,approach}=fixture(t,{width});
    approach();
    assert.equal(host.querySelector('iframe'),null);
    host.querySelector('button').click();
    approach(); w.dispatchEvent(new w.Event('resize'));
    const frame=host.querySelector('iframe');
    if(expected===null){assert.equal(frame,null);return;}
    assert.equal(frame.width,String(expected));
    assert.equal(host.querySelectorAll('iframe').length,1);
    const expectedUrl = expected === 320
      ? 'https://bancadeltempoidea.org/22/68e9ac19651daed7b897389328f76cef'
      : 'https://bancadeltempoidea.org/22/7effbfde174b1397158b2c22b58ff883';
    const prefix = 'data:text/html;charset=utf-8,';
    assert.ok(frame.src.startsWith(prefix));
    assert.equal(frame.hasAttribute('srcdoc'),false);
    const scripts = JSDOM.fragment(decodeURIComponent(frame.src.slice(prefix.length))).querySelectorAll('script[src]');
    assert.deepEqual(Array.from(scripts, tag => tag.getAttribute('src')), [expectedUrl]);
    assert.equal(frame.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    w.localStorage.setItem(consent,'deny');
    w.dispatchEvent(new w.Event('storage'));
    assert.equal(host.querySelector('iframe'),null);
    assert.equal(host.hidden,true);
  });
}
test('stored permission waits until visitor approaches, and a later entitlement removes the frame',t=>{
  const {host,w,approach}=fixture(t,{configure:w=>w.localStorage.setItem(consent,'allow')});
  assert.equal(host.querySelector('iframe'),null);
  approach();
  assert.ok(host.querySelector('iframe'));
  w.MATCHAPP_IS_AD_FREE=true;
  w.document.dispatchEvent(new w.Event('matchapp:profilehydrated'));
  assert.equal(host.querySelector('iframe'),null);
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

test('a missing fill provides a sponsorship link without another network request',t=>{
  let expire;
  const {host,w,approach} = fixture(t,{configure:w=>{
    w.setTimeout=fn=>{expire=fn;return 1;};
    w.localStorage.setItem(consent,'allow');
  }});
  approach();
  assert.ok(host.querySelector('iframe'));
  expire();
  for(const type of ['resize','pageshow']) w.dispatchEvent(new w.Event(type));
  assert.equal(host.querySelector('iframe'),null);
  assert.equal(host.querySelector('a').pathname,'/sponsor/');
  w.localStorage.setItem(consent,'deny');
  w.dispatchEvent(new w.Event('storage'));
  assert.equal(host.hidden,true);
});

test('only the general pages request a unit and Explore gives the banner the first editorial break',t=>{
  for(const [file,pathname] of [['index.html','/'],['explore.html','/explore.html'],['events-archive.html','/events-archive.html']]){
    const dom=new JSDOM(fs.readFileSync(file,'utf8')),d=dom.window.document;
    assert.equal(d.querySelectorAll('[data-browser-banner]').length,1);
    assert.equal(d.querySelectorAll('script[src^="/browser-banner.js"]').length,1);
    if(file==='explore.html') assert.ok(d.querySelector('.ref-explore-hero + [data-browser-banner]'));
    dom.window.close();
    const {host,approach}=fixture(t,{url:'https://matchapp.tv'+pathname,configure:w=>w.localStorage.setItem(consent,'allow')});
    approach();
    assert.ok(host.querySelector('iframe'));
  }
});

test('privacy preferences allow withdrawal without requesting an ad', t=>{
  const dom=new JSDOM('<div id="adsterra-preferences" hidden></div>',{url:'https://matchapp.tv/cookies.html',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window;
  w.localStorage.setItem(consent,'allow');w.eval(source);
  w.document.querySelectorAll('button')[1].click();
  assert.equal(w.localStorage.getItem(consent),'deny');
  assert.equal(w.document.querySelector('iframe'),null);
  assert.equal(w.document.querySelectorAll('button')[1].getAttribute('aria-pressed'),'true');
});
