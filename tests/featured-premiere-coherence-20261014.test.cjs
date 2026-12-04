'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,n),'utf8');
const html=read('index.html'),translations=read('i18n.js'),app=read('app.js');
test('Premiere illustration is labelled separately from the unchanged title, details and save action',()=>{
 const d=new JSDOM(html),card=d.window.document.querySelector('#spotlight-ahs13');
 assert.ok(card);
 const title=card.querySelector('.spotlight-title').textContent;
 assert.equal(title,'American Horror Story: 13');
 assert.match(card.querySelector('.spotlight-desc').textContent,/American Horror Story season 13/);
 assert.equal(card.querySelector('#spotlight-poster-img').getAttribute('alt'),'MatchApp Ai');
 assert.equal(card.querySelector('#spotlight-poster-img').getAttribute('src'),'/assets/news/topics/entertainment.svg');
 assert.ok(fs.existsSync(path.join(root,'assets/news/topics/entertainment.svg')));
 assert.equal(card.querySelector('#spotlight-poster-img').getAttribute('aria-describedby'),'spotlight-illustration-credit');
 assert.match(card.querySelector('#spotlight-illustration-credit').textContent,/Illustration.*MatchApp Ai/);
 assert.match(card.querySelector('.spotlight-poster').getAttribute('aria-label'),/American Horror Story: 13/);
 assert.match(card.querySelector('.spotlight-ask').getAttribute('onclick'),/American Horror Story season 13/);
 assert.doesNotMatch(card.textContent,/Carrie|Prime Video|October 7/);
 assert.match(app,/title:\s*'American Horror Story: 13'/);
 const eyebrow=card.querySelector('.spotlight-eyebrow');
 assert.equal(eyebrow.getAttribute('data-i18n'),'spotlight.eyebrow');
 d.window.close();
});
test('All 14 locales describe a released featured title instead of a future unrelated premiere',()=>{
 const chunks=translations.match(/'spotlight\.desc':\s*"[^"]+"/g)||[];
 assert.equal(chunks.length,14);
 for(const chunk of chunks)assert.ok(chunk.includes('American Horror Story'),chunk);
 assert.equal((translations.match(/'spotlight\.eyebrow':/g)||[]).length,14);
 assert.equal((translations.match(/'spotlight\.ribbon':/g)||[]).length,14);
 assert.doesNotMatch(translations,/Most Anticipated Premiere|Estreia Mais Aguardada/);
});

test('spotlight hydration cannot restore press-kit artwork over the original editorial illustration',async()=>{
 const start=app.indexOf('async function hydrateSpotlightPoster()');
 const end=app.indexOf("document.addEventListener('DOMContentLoaded', hydrateSpotlightPoster);",start);
 assert.ok(start>=0&&end>start);
 const d=new JSDOM('<img id="spotlight-poster-img" src="/ahs13-official.png?v=187" alt="Official artwork">',{url:'https://matchapp.tv/',runScripts:'outside-only'});
 const requests=[];
 d.window.Image=class {set src(value){requests.push(value);this.onload?.();}};
 d.window.eval(app.slice(start,end));
 await d.window.hydrateSpotlightPoster();
 assert.deepEqual(requests,['/assets/news/topics/entertainment.svg']);
 assert.equal(d.window.document.querySelector('img').getAttribute('src'),requests[0]);
 assert.equal(d.window.document.querySelector('img').alt,'MatchApp Ai');
 d.window.close();
 // Selected-title artwork has a separate source and is not part of this promotion cleanup.
 assert.match(app,/'American Horror Story: 13': '\/ahs13-official\.png\?v=187'/);
 assert.match(app,/"American Horror Story: 13": "\/ahs13-poster\.jpg"/);
 assert.ok(fs.existsSync(path.join(root,'ahs13-official.png')));
});

test('editorial metadata uses the approved brand JPEG without assigning it to the series or studio',()=>{
 const {revision,jpegSize,routes}=require('../tools/sync-social-previews.cjs');
 const bytes=fs.readFileSync(path.join(root,'share-preview-2026.jpg'));
 assert.deepEqual(jpegSize(bytes),{width:1200,height:630});
 const preview='https://matchapp.tv/share-preview-2026.jpg?v='+revision(bytes);
 const file='featured/american-horror-story-13/index.html';
 assert.ok(routes.some(route=>route.page===file&&route.image==='share-preview-2026.jpg'));
 assert.match(read('sitemap.xml'),/<loc>https:\/\/matchapp\.tv\/featured\/american-horror-story-13\/<\/loc>\s*<lastmod>2026-12-04T00:00:00\+00:00<\/lastmod>/);
 for(const page of ['index.html',file]){
  const d=new JSDOM(read(page));
  const schemas=[...d.window.document.querySelectorAll('script[type="application/ld+json"]')].flatMap(node=>{const value=JSON.parse(node.textContent);return value['@graph']||[value];});
  const season=schemas.find(value=>value['@type']==='TVSeason'&&value.name==='American Horror Story: 13');
  assert.ok(season,page);
  assert.equal(season.image,undefined,page+' illustration is not series key art');
  assert.equal(season.productionCompany?.logo,undefined,page+' illustration is not a studio logo');
  assert.ok(d.window.document.querySelector('script[data-editorial-illustration-labels][src^="/news-images.js"]'));
  assert.equal(d.window.document.querySelectorAll('script[src^="/news-images.js"]').length,1,page+' label helper is loaded once');
  if(page==='index.html')assert.match(d.window.document.querySelector('script[src^="app.js"],script[src^="/app.js"]').getAttribute('src'),/copyright=20261204-illustration1/,'cached application code cannot restore the superseded promotion');
  if(page===file){
   assert.equal(schemas.find(value=>value['@type']==='WebPage').dateModified,'2026-12-04');
   assert.equal(d.window.document.querySelector('.hero .poster').getAttribute('src'),'/assets/news/topics/entertainment.svg');
   for(const selector of ['meta[property="og:image"]','meta[property="og:image:secure_url"]','meta[name="twitter:image"]'])assert.equal(d.window.document.querySelector(selector).content,preview);
   assert.equal(d.window.document.querySelector('.video iframe').getAttribute('src'),'https://www.youtube-nocookie.com/embed/gQf4Vya5PbI?rel=0');
  }
  d.window.close();
 }
});

test('saving the illustrated promotion preserves exact-title catalog artwork in Watch Later',()=>{
 const section=(start,end)=>{const first=app.indexOf(start);assert.ok(first>=0,start);const last=app.indexOf(end,first);assert.ok(last>first,end);return app.slice(first,last+end.length);};
 const catalog=section('const VERIFIED_POSTERS = {','\n};');
 const title=section('const SPOTLIGHT = {','\n};');
 const save=section('window.saveSpotlightTitle = function () {','\n};');
 const d=new JSDOM('<img id="spotlight-poster-img" src="/assets/news/topics/entertainment.svg"><button id="spotlight-save-btn"></button>',{url:'https://matchapp.tv/',runScripts:'outside-only'});
 const events=[];
 d.window.matchMedia=()=>({matches:true});
 d.window.track=(name,detail)=>events.push({name,detail});
 d.window.eval(catalog+'\n'+title+'\n'+save);
 d.window.saveSpotlightTitle();
 const saved=JSON.parse(d.window.localStorage.getItem('match_savedList'));
 assert.equal(saved.length,1);
 assert.equal(saved[0].title,'American Horror Story: 13');
 assert.equal(saved[0].posterUrl,'/ahs13-official.png?v=187');
 assert.doesNotMatch(saved[0].posterUrl,/entertainment\.svg/);
 assert.equal(saved[0].platform,'Hulu');
 assert.match(saved[0].streamUrl,/^https:\/\/www\.hulu\.com\/series\//);
 assert.equal(events[0].name,'save_watch_later');
 d.window.saveSpotlightTitle();
 assert.equal(JSON.parse(d.window.localStorage.getItem('match_savedList')).length,1,'the same title is not added twice');
 d.window.close();
});

test('the existing authored illustration labels follow the selected language on both promotional pages',()=>{
 const helper=read('news-images.js');
 for(const file of ['index.html','featured/american-horror-story-13/index.html']){
  const page=new JSDOM(read(file));
  const credit=page.window.document.querySelector('[data-news-illustration-label]').parentElement.outerHTML;
  page.window.close();
  const d=new JSDOM('<!doctype html><html lang="en"><body>'+credit+'</body></html>',{url:'https://matchapp.tv/',runScripts:'outside-only'});
  d.window.localStorage.setItem('match_lang','pt-BR');
  d.window.eval(helper);
  d.window.document.dispatchEvent(new d.window.Event('DOMContentLoaded'));
  assert.equal(d.window.document.querySelector('[data-news-illustration-label]').textContent,'Ilustração',file);
  assert.match(d.window.document.body.textContent,/MatchApp Ai/);
  d.window.MATCH_LANG='ja';
  d.window.document.dispatchEvent(new d.window.Event('matchapp:langchange'));
  assert.equal(d.window.document.querySelector('[data-news-illustration-label]').textContent,'イラスト',file);
  d.window.close();
 }
});
