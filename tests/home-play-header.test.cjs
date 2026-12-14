'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'browser-install-offer.js'),'utf8');
const play='https://play.google.com/store/apps/details?id=com.jonas.papercup';
const android='Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36';
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(options={}){
  const dom=new JSDOM('<!doctype html><html lang="'+(options.lang||'en')+'"><head></head><body class="page-home"><div id="ma-reference-header"><div class="ma-reference-header-bar"><button id="existing-header-control">Settings</button></div></div><main><input id="original-input"></main></body></html>',{
    url:options.url||'https://matchapp.tv/',runScripts:'outside-only'
  });
  const w=dom.window,items=[],jobs=new Map();
  let clock=0,next=0,observerCount=0,measureCount=0,relatedCalls=0,isInstalled=!!options.installed;
  Object.defineProperty(w.navigator,'userAgent',{value:options.ua||android});
  if(options.nativeClass)w.document.documentElement.classList.add(typeof options.nativeClass==='string'?options.nativeClass:'matchapp-android');
  if(options.nativeAuth)w.MatchAppNativeAuth={};
  if(options.nativeFx)w.MatchAppFx={};
  if(options.related!==undefined)Object.defineProperty(w.navigator,'getInstalledRelatedApps',{value:()=>{
    relatedCalls++;
    return typeof options.related==='function'?options.related():Promise.resolve(options.related);
  }});
  w.matchMedia=()=>({matches:!!options.standalone});
  w.matchAppInstallState={isInstalled:()=>isInstalled};
  w.MatchNotifications={pushLocal:item=>{items.push(item);return true;}};
  w.MatchAppReferenceHeader={measure:()=>measureCount++};
  w.setTimeout=(fn,delay=0)=>{const id=++next;jobs.set(id,{fn,at:clock+delay});return id;};
  w.clearTimeout=id=>jobs.delete(id);
  const Observer=w.MutationObserver;
  w.MutationObserver=class extends Observer{constructor(callback){super(callback);observerCount++;}};
  if(options.legacyPrompts)for(const id of ['ma-install-offer','ma-install-chip','chrome-install-card','ma-smart-play-prompt']){
    const node=w.document.createElement('div');node.id=id;w.document.body.append(node);
  }
  if(options.dismissed)w.localStorage.setItem('matchapp_play_banner_dismissed_v1','1');
  w.eval(source);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,dom,items,jobs,header:()=>w.document.getElementById('ma-home-play-header'),
    get observerCount(){return observerCount;},get measureCount(){return measureCount;},
    get relatedCalls(){return relatedCalls;},setInstalled:value=>{isInstalled=value;},
    async advance(ms){clock+=ms;for(let limit=0;limit<20;limit++){
      const ready=[...jobs].filter(([,job])=>job.at<=clock);
      if(!ready.length)break;
      for(const [id,job]of ready){jobs.delete(id);job.fn();}
      await settle();
    }}
  };
}

test('Home mounts one static download region ahead of the existing measured header bar',async t=>{
  const f=fixture({legacyPrompts:true});t.after(()=>f.dom.window.close());
  const d=f.w.document,header=f.header(),masthead=d.getElementById('ma-reference-header');
  assert.ok(header,'the header appears at DOM ready without an invitation timer');
  assert.equal(masthead.firstElementChild,header);
  assert.equal(header.nextElementSibling.className,'ma-reference-header-bar');
  assert.equal(d.getElementById('existing-header-control').parentElement,header.nextElementSibling);
  assert.equal(header.getAttribute('role'),'region');
  assert.equal(header.querySelector('strong').textContent,'Get the Android app');
  const link=header.querySelector('a');
  assert.equal(link.href,play);assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
  assert.equal(link.getAttribute('aria-label'),'Get MatchApp Ai on Google Play');
  assert.equal(header.querySelector('.ma-home-play-icon').getAttribute('src'),'/assets/brand/matchapp-icon-approved.png');
  assert.ok(header.querySelector('.ma-home-play-icon').classList.contains('ma-brand-orb'),'reuse the approved artwork mask');
  assert.equal(link.querySelector('img').getAttribute('src'),'/assets/brand/google-play-badge-en.png');
  assert.equal(header.querySelector('button').getAttribute('aria-label'),'Close');
  assert.equal(d.activeElement,d.body,'never autofocus the download link');
  assert.equal(d.querySelector('#ma-install-offer,#ma-install-chip,#chrome-install-card,#ma-smart-play-prompt'),null);
  assert.equal(f.jobs.size,0,'no style or reminder timers');assert.equal(f.observerCount,0,'no new DOM observer');
  assert.ok(f.measureCount>0,'the existing header owner reserves the added height');
  d.getElementById('original-input').focus();
  for(const event of ['resize','scroll'])f.w.dispatchEvent(new f.w.Event(event));
  d.dispatchEvent(new f.w.Event('visibilitychange'));
  f.w.eval(source);await f.advance(60*60*1000);
  assert.equal(f.header(),header);assert.equal(d.querySelectorAll('#ma-home-play-header').length,1);
  assert.equal(d.activeElement,d.getElementById('original-input'));assert.equal(f.items.length,0);
  assert.equal(f.jobs.size,0);assert.equal(f.observerCount,0);
});

for(const ua of [android.replace(' Mobile',''),
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/142.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1']){
  test('browser Home advertises the explicit Android destination on '+ua,async t=>{
    const f=fixture({ua});t.after(()=>f.dom.window.close());
    assert.ok(f.header());assert.match(f.header().querySelector('strong').textContent,/Android/);
    assert.equal(!!f.header().querySelector('.ma-play-close'),/Android/.test(ua));
    await f.advance(60*60*1000);assert.equal(f.items.length,0);assert.equal(f.jobs.size,0);
  });
}

for(const lang of ['en','pt-BR','es','fr','de','it','tr','ru','ar','hi','id','ja','ko','zh','zh-TW']){
  test('Home download header localizes and repaints in place for '+lang,async t=>{
    const f=fixture({lang});t.after(()=>f.dom.window.close());const h=f.header();
    assert.ok(h);assert.equal(h.lang,lang);assert.equal(h.dir,lang==='ar'?'rtl':'ltr');
    assert.match(h.querySelector('strong').textContent,/Android/);
    const label=h.querySelector('a').getAttribute('aria-label');
    assert.equal(h.getAttribute('aria-label'),label);assert.equal(h.querySelector('.ma-home-play-badge').alt,label);
    assert.match(label,/MatchApp Ai/);assert.match(label,/Google Play/);
    if(lang!=='en'){
      assert.notEqual(h.querySelector('strong').textContent,'Get the Android app');
      assert.notEqual(label,'Get MatchApp Ai on Google Play');
    }
    f.w.MATCH_LANG='pt-BR';f.w.document.dispatchEvent(new f.w.Event('matchapp:langchange'));
    assert.equal(f.header(),h);assert.equal(h.querySelector('strong').textContent,'Baixe o app Android');
    assert.equal(h.querySelector('a').getAttribute('aria-label'),'Baixe o MatchApp Ai no Google Play');
  });
}

test('traditional Chinese aliases retain their authored copy before the Han locale helper loads',t=>{
  for(const lang of ['zh-Hant','zh-Hant-HK','zh-TW','zh_HK','zh-MO']){
    const f=fixture({lang});t.after(()=>f.dom.window.close());
    assert.equal(f.header().lang,'zh-TW');assert.equal(f.header().querySelector('strong').textContent,'下載 Android 應用');
  }
});

test('native, Kids, standalone, known installs and non-Home routes never gain the header',async t=>{
  for(const options of [
    {ua:android+' MatchAppAiAndroid/215'},{ua:android+' MatchAppTVAndroid/215'},
    {ua:android+' MatchAppAiKidsAndroid/1'},{nativeClass:true},{nativeClass:'matchapp-ai-android'},
    {nativeAuth:true},{nativeFx:true},{standalone:true},{installed:true},
    {url:'https://matchapp.tv/kids/'},{url:'https://matchapp.tv/explore.html'}
  ]){
    const f=fixture({...options,related:[]});t.after(()=>f.dom.window.close());
    await f.advance(10000);assert.equal(f.header(),null,JSON.stringify(options));
    assert.equal(f.items.length,0);assert.equal(f.relatedCalls,0);assert.equal(f.jobs.size,0);
    assert.equal(f.w.document.getElementById('ma-reference-header').children.length,1);
  }
});

test('verified related installs suppress the header before any promotion is mounted',async t=>{
  for(const app of [{platform:'play',id:'com.jonas.papercup'},{platform:'webapp',id:'https://matchapp.tv/'}]){
    let resolve;const pending=new Promise(r=>{resolve=r;});
    const f=fixture({related:()=>pending});t.after(()=>f.dom.window.close());
    assert.equal(f.header(),null);resolve([app]);await settle();await settle();await f.advance(10000);
    assert.equal(f.header(),null);assert.equal(f.items.length,0);assert.equal(f.observerCount,0);
    assert.equal(f.w.document.getElementById('ma-install-offer'),null);
  }
  const unrelated=fixture({related:[{platform:'play',id:'com.example.other'}]});t.after(()=>unrelated.dom.window.close());
  await settle();await settle();assert.ok(unrelated.header());assert.equal(unrelated.items.length,0);
});

test('installation events remove the header and cannot race a pending related-app lookup',async t=>{
  for(const event of ['appinstalled','matchapp:installstate']){
    const f=fixture();t.after(()=>f.dom.window.close());assert.ok(f.header());
    const measured=f.measureCount;
    if(event==='matchapp:installstate')f.setInstalled(true);
    f.w.dispatchEvent(new f.w.Event(event));assert.equal(f.header(),null);assert.ok(f.measureCount>measured);
    await f.advance(60*60*1000);assert.equal(f.header(),null);assert.equal(f.items.length,0);
  }
  let resolve;const pending=new Promise(r=>{resolve=r;});
  const f=fixture({related:()=>pending});t.after(()=>f.dom.window.close());
  f.w.dispatchEvent(new f.w.Event('appinstalled'));resolve([]);await settle();await settle();await f.advance(10000);
  assert.equal(f.header(),null);assert.equal(f.items.length,0);
});

test('failed or timed-out installation checks leave a usable download link without retries',async t=>{
  const failed=fixture({related:()=>Promise.reject(new Error('not available'))});t.after(()=>failed.dom.window.close());
  await settle();await settle();assert.ok(failed.header());await failed.advance(10000);
  assert.equal(failed.relatedCalls,1);assert.equal(failed.jobs.size,0);assert.equal(failed.items.length,0);
  const timed=fixture({related:()=>new Promise(()=>{})});t.after(()=>timed.dom.window.close());
  assert.equal(timed.header(),null);await timed.advance(1400);await settle();
  assert.ok(timed.header());assert.equal(timed.relatedCalls,1);assert.equal(timed.jobs.size,0);
});

test('Google Play badge preserves the supplied official artwork bytes',()=>{
  const bytes=fs.readFileSync(path.join(root,'assets/brand/google-play-badge-en.png'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'f72611e2df8e88204009fd896d05d5e8e83c77009c63943bbffa169559934849');
  assert.equal(bytes.readUInt32BE(16),646);assert.equal(bytes.readUInt32BE(20),250);
});

test('a living-room browser or embedded Android webview does not get the enhanced offer',t=>{
  for(const ua of [android+' Android TV',android.replace('Android 16)','Android 16; wv)')]){
    const f=fixture({ua});t.after(()=>f.dom.window.close());
    assert.equal(f.header().querySelector('.ma-play-close'),null);
  }
});

test('closing Android artwork keeps the direct Google Play link and stores dismissal',t=>{
  const f=fixture({lang:'pt-BR'});t.after(()=>f.dom.window.close());
  const h=f.header(), close=h.querySelector('button'), link=h.querySelector('a');
  assert.ok(h.classList.contains('ma-play-featured'));
  assert.equal(close.getAttribute('aria-label'),'Fechar');
  assert.match(link.querySelector('img').src,/google-play-badge-pt-br\.png$/);
  close.focus();close.click();
  assert.equal(h.querySelector('button'),null);
  assert.equal(h.querySelector('.ma-play-popcorn'),null);
  assert.equal(h.classList.contains('ma-play-featured'),false);
  assert.equal(h.querySelector('a'),link);
  assert.equal(link.href,play);
  assert.match(link.querySelector('img').src,/google-play-badge-pt-br\.png$/);
  assert.equal(f.w.document.activeElement,link);
  assert.equal(f.w.localStorage.getItem('matchapp_play_banner_dismissed_v1'),'1');
  const after=fixture({dismissed:true});t.after(()=>after.dom.window.close());
  assert.equal(after.header().querySelector('button'),null);
  assert.equal(after.header().querySelector('a').href,play);
});
