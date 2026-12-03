'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'patches/browser-chrome-invitation.js'),'utf8');
const css=fs.readFileSync(path.join(root,'patches/browser-chrome-invitation.css'),'utf8');
const site='https://matchapp.tv/';
const ua={
  chrome:'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36',
  edge:'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36 EdgA/142.0',
  samsung:'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 SamsungBrowser/29.0 Chrome/132.0 Mobile Safari/537.36',
  webview:'Mozilla/5.0 (Linux; Android 16; Device Build/X; wv) AppleWebKit/537.36 Version/4.0 Chrome/142.0 Mobile Safari/537.36',
  iphone:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1',
  ipad:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
  desktop:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gecko/20100101 Firefox/142.0'
};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(options={}){
  const dom=new JSDOM('<!doctype html><html class="ma-plain-browser" lang="en"><body class="page-home"><main><button id="original">Find my match</button>'+
    (options.missingBanner?'':'<aside id="primary" data-browser-banner="" data-provider-key="unchanged" hidden><div class="browser-banner-host"><iframe title="Advertisement"></iframe></div></aside>')+
    '<section id="top-titles">Top Titles</section><aside data-browser-banner="match" hidden></aside><aside data-browser-banner="footer" hidden></aside></main></body></html>',{
    url:options.url||site,runScripts:'outside-only'
  });
  const w=dom.window,d=w.document,writes=[],timers=[];
  Object.defineProperty(w.navigator,'userAgent',{value:options.ua||ua.edge,configurable:true});
  Object.defineProperty(w.navigator,'maxTouchPoints',{value:options.touch||0});
  if(options.brands)Object.defineProperty(w.navigator,'userAgentData',{value:{brands:options.brands.map(brand=>({brand,version:'142'}))}});
  if(options.brave)Object.defineProperty(w.navigator,'brave',{value:{isBrave:()=>Promise.resolve(true)}});
  if(options.native)w[options.native]={};
  if(options.className)d.documentElement.className+=' '+options.className;
  w.matchMedia=()=>({matches:!!options.standalone});
  if(options.saved!==undefined)w.localStorage.setItem('match_lang',options.saved);
  if(options.current!==undefined)w.MATCH_LANG=options.current;
  if(options.htmlLang)d.documentElement.lang=options.htmlLang;
  if(options.storageBlocked)Object.defineProperty(w,'localStorage',{get(){throw new w.DOMException('Storage blocked','SecurityError');}});
  if(options.clipboard!==false)Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async value=>{
    writes.push(value);if(options.clipboardError)throw new Error('Permission denied');
  }}});
  let observers=0;
  const Observer=w.MutationObserver;
  w.MutationObserver=class extends Observer{constructor(callback){super(callback);observers++;}};
  w.setTimeout=(callback,delay)=>{timers.push({callback,delay});return timers.length;};
  const primary=d.getElementById('primary'),primaryMarkup=primary?.outerHTML;
  Object.defineProperty(d,'readyState',{value:'complete',configurable:true});
  w.eval(source);
  return {dom,w,d,writes,timers,primary,primaryMarkup,card:()=>d.getElementById('ma-browser-chrome-invitation'),get observers(){return observers;}};
}

function mobileClick(f){
  const link=f.card().querySelector('.ma-chrome-action');let prevented;
  link.addEventListener('click',event=>{prevented=event.defaultPrevented;event.preventDefault();},{once:true});
  link.dispatchEvent(new f.w.MouseEvent('click',{bubbles:true,cancelable:true}));
  assert.equal(prevented,false,'the app handoff must retain the original user gesture and default navigation');
}

test('Chrome invitation joins Home after primary advertising without altering any ad host',t=>{
  const f=fixture();t.after(()=>f.dom.window.close());const card=f.card();
  assert.ok(card);assert.equal(f.primary.nextElementSibling,card);assert.equal(card.nextElementSibling.id,'top-titles');
  assert.equal(f.primary.outerHTML,f.primaryMarkup);assert.equal(f.d.querySelectorAll('[data-browser-banner]').length,3);
  assert.equal(f.d.querySelectorAll('.browser-banner-host iframe').length,1);
  assert.equal(card.getAttribute('role'),'region');assert(card.hasAttribute('data-ma-pill-exclude'));
  assert.equal(card.querySelector('h2').textContent,'BETTER ON CHROME');
  assert.equal(f.d.getElementById(card.getAttribute('aria-labelledby')),card.querySelector('h2'));
  assert.equal(card.querySelector('details').hidden,true);assert.equal(card.querySelector('details').open,false);
  assert.equal(f.d.activeElement,f.d.body);assert.equal(f.writes.length,0);assert.equal(f.timers.length,0);assert.equal(f.observers,0);
  f.w.eval(source);assert.equal(f.d.querySelectorAll('#ma-browser-chrome-invitation').length,1);
});

test('Android arrow targets the installed Chrome package with an exact HTTPS fallback',t=>{
  for(const agent of [ua.edge,ua.samsung,ua.webview]){
    const f=fixture({ua:agent});t.after(()=>f.dom.window.close());const link=f.card().querySelector('.ma-chrome-action');
    assert.equal(link.tagName,'A');assert.equal(link.getAttribute('aria-label'),'Open in Chrome');
    assert.equal(link.getAttribute('href'),'intent://matchapp.tv/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fmatchapp.tv%2F;end');
    assert.equal(link.hasAttribute('target'),false,'do not open an unrelated tab before launching the app');
    mobileClick(f);const help=f.card().querySelector('details');assert.equal(help.hidden,false);assert.equal(help.open,true);
    assert.match(help.textContent,/Chrome must be installed/);assert.equal(help.querySelector('input').value,site);
    assert.equal(f.writes.length,0,'opening help never writes to the clipboard');assert.equal(f.timers.length,0);
  }
});

test('iPhone and desktop-mode iPad arrows use the HTTPS Chrome scheme with manual fallback',t=>{
  for(const options of [{ua:ua.iphone},{ua:ua.ipad,touch:5}]){
    const f=fixture(options);t.after(()=>f.dom.window.close());const action=f.card().querySelector('.ma-chrome-action');
    assert.equal(action.tagName,'A');assert.equal(action.getAttribute('href'),'googlechromes://matchapp.tv/');
    assert.equal(f.card().dataset.device,'ios');mobileClick(f);assert.equal(f.card().querySelector('details').open,true);
    assert.match(f.card().querySelector('.ma-chrome-instructions').textContent,/If this browser cannot open it/);
  }
});

test('desktop arrow honestly exposes instructions and copies only on a separate user click',async t=>{
  const f=fixture({ua:ua.desktop});t.after(()=>f.dom.window.close());const card=f.card(),action=card.querySelector('.ma-chrome-action');
  assert.equal(action.tagName,'BUTTON');assert.equal(action.getAttribute('href'),null);
  assert.equal(action.getAttribute('aria-label'),'Show Chrome instructions');assert.equal(action.getAttribute('aria-expanded'),'false');
  action.click();const help=card.querySelector('details'),copy=card.querySelector('.ma-chrome-copy-link');
  assert.equal(help.open,true);assert.equal(action.getAttribute('aria-expanded'),'true');assert.equal(f.d.activeElement,copy);
  assert.match(card.querySelector('.ma-chrome-instructions').textContent,/open Chrome and paste it into the address bar/);
  assert.equal(f.writes.length,0);copy.click();await settle();
  assert.deepEqual(f.writes,[site]);assert.match(card.querySelector('[role="status"]').textContent,/Link copied/);
  assert.equal(copy.disabled,false);assert.equal(f.w.location.href,site,'copying does not navigate or falsely launch Chrome');
  action.click();assert.equal(help.open,false);assert.equal(action.getAttribute('aria-expanded'),'false');
});

test('clipboard denial or absence selects the URL and reports manual copying without false success',async t=>{
  for(const options of [{clipboard:false},{clipboardError:true}]){
    const f=fixture({ua:ua.desktop,...options});t.after(()=>f.dom.window.close());
    f.card().querySelector('.ma-chrome-action').click();f.card().querySelector('.ma-chrome-copy-link').click();await settle();
    const input=f.card().querySelector('input');assert.equal(input.readOnly,true);assert.equal(f.d.activeElement,input);
    assert.equal(input.selectionStart,0);assert.equal(input.selectionEnd,site.length);
    const status=f.card().querySelector('[role="status"]').textContent;
    assert.match(status,/Copy the selected link/);assert.doesNotMatch(status,/Link copied/);
  }
});

test('actual Chrome hides the invitation while other Chromium and embedded browsers retain it',t=>{
  for(const options of [
    {ua:ua.chrome},{ua:'Mozilla/5.0 Chrome/142.0 Safari/537.36'},
    {ua:ua.iphone.replace('Version/18.0','CriOS/142.0')},
    {ua:ua.desktop,brands:['Chromium','Google Chrome']}
  ]){
    const f=fixture(options);t.after(()=>f.dom.window.close());assert.equal(f.card(),null,JSON.stringify(options));
    assert.equal(f.writes.length,0);assert.equal(f.timers.length,0);assert.equal(f.observers,0);
  }
  for(const options of [
    {ua:ua.edge},{ua:ua.samsung},{ua:ua.webview},{ua:ua.chrome+' Instagram'},
    {ua:ua.chrome+' OPR/130.0'},{ua:ua.chrome,brave:true},{ua:ua.chrome,brands:['Chromium','Microsoft Edge']}
  ]){
    const f=fixture(options);t.after(()=>f.dom.window.close());assert.ok(f.card(),JSON.stringify(options));
  }
});

test('native bridges, native classes, native tokens, Kids, standalone and other routes stay excluded',t=>{
  for(const options of [
    {native:'MatchAppNativeAuth'},{native:'MatchAppFx'},{className:'matchapp-android'},
    {className:'matchapp-ai-android'},{className:'kids-mode'},
    {ua:ua.webview+' MatchAppTVAndroid/215'},{ua:ua.webview+' MatchAppAiAndroid/215'},
    {ua:ua.webview+' MatchAppAiKidsAndroid/1'},{url:site+'kids/'},{url:site+'explore.html'},
    {standalone:true},{missingBanner:true}
  ]){
    const f=fixture(options);t.after(()=>f.dom.window.close());assert.equal(f.card(),null,JSON.stringify(options));
    assert.equal(f.primary?.outerHTML,f.primaryMarkup);assert.equal(f.timers.length,0);assert.equal(f.observers,0);
  }
});

const i18n=fs.readFileSync(path.join(root,'i18n.js'),'utf8');
const languages=[...i18n.match(/const I18N_LANGS\s*=\s*\{([\s\S]*?)\n\};/)[1].matchAll(/^\s*'([^']+)'\s*:/gm)].map(match=>match[1]);
test('every supported language uses authored headings, handoff labels and clipboard feedback',async t=>{
  assert.equal(languages.length,15);
  const base=fixture({ua:ua.desktop});t.after(()=>base.dom.window.close());
  const english={heading:base.card().querySelector('h2').textContent,action:base.card().querySelector('.ma-chrome-action').getAttribute('aria-label'),copy:base.card().querySelector('.ma-chrome-copy-link').textContent};
  for(const language of languages){
    const f=fixture({ua:ua.desktop,saved:language,current:'en',htmlLang:'en'});t.after(()=>f.dom.window.close());const card=f.card();
    assert.equal(card.lang,language);assert.equal(card.dir,language==='ar'?'rtl':'ltr');
    assert.match(card.querySelector('h2').textContent,/Chrome|CHROME/);
    assert.equal(card.querySelector('.ma-chrome-arrow').textContent,language==='ar'?'←':'→');
    if(language!=='en'){
      assert.notEqual(card.querySelector('h2').textContent,english.heading);
      assert.notEqual(card.querySelector('.ma-chrome-action').getAttribute('aria-label'),english.action);
      assert.notEqual(card.querySelector('.ma-chrome-copy-link').textContent,english.copy);
    }
    card.querySelector('.ma-chrome-action').click();card.querySelector('.ma-chrome-copy-link').click();await settle();
    const status=card.querySelector('[role="status"]').textContent;assert(status);if(language!=='en')assert.doesNotMatch(status,/Link copied\./);
    assert.equal(f.w.localStorage.getItem('match_lang'),language,'the component never rewrites selected language');
  }
});

test('locale events repaint in place without changing input values, user focus or navigation',t=>{
  const f=fixture({ua:ua.desktop,saved:'en'});t.after(()=>f.dom.window.close());const card=f.card();
  card.querySelector('.ma-chrome-action').click();const input=card.querySelector('input');input.focus();
  f.d.dispatchEvent(new f.w.CustomEvent('matchapp:langchange',{detail:{lang:'pt-BR'}}));
  assert.equal(f.card(),card);assert.equal(card.lang,'pt-BR');assert.equal(card.querySelector('h2').textContent,'MELHOR NO CHROME');
  assert.equal(f.d.activeElement,input);assert.equal(input.value,site);assert.equal(card.querySelector('details').open,true);
  f.w.dispatchEvent(new f.w.CustomEvent('matchapp:languagechange',{detail:'zh-Hant'}));
  assert.equal(card.lang,'zh-TW');assert.equal(card.querySelector('h2').textContent,'CHROME 體驗更佳');
  f.w.dispatchEvent(new f.w.StorageEvent('storage',{key:'match_lang',newValue:'ar'}));assert.equal(card.dir,'rtl');
});

test('stored locale aliases and blocked storage are safe without browser-language overrides',t=>{
  for(const [saved,expected]of [['pt','pt-BR'],['zh_HK','zh-TW'],['zh-Hant-CN','zh-TW'],['zh-Hans-TW','zh'],['fr-CA','fr']]){
    const f=fixture({saved,current:'en'});t.after(()=>f.dom.window.close());assert.equal(f.card().lang,expected);
  }
  const f=fixture({storageBlocked:true,current:'ko'});t.after(()=>f.dom.window.close());assert.equal(f.card().lang,'ko');
});

test('presentation is scoped, static and pairs fixed dark backgrounds with readable foregrounds',()=>{
  assert.match(css,/@layer ma-browser-presentation/);assert.match(css,/background: #12263e !important/);assert.match(css,/color: #f5f8ff !important/);
  assert.match(css,/\[hidden\][\s\S]*display: none !important/);assert.match(css,/:focus-visible/);assert.match(css,/min-height: 44px/);
  assert.doesNotMatch(css,/@keyframes|linear-gradient|radial-gradient|blur\(|drop-shadow\(/);
  assert.doesNotMatch(source,/setTimeout|setInterval|MutationObserver|window\.open|\.location\s*=|location\.assign|preventDefault\(/);
  assert.doesNotMatch(source,/ads guaranteed|disable adblock|adblocker|guaranteed impressions/i);
});
