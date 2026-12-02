'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'..','poster-wall.js'),'utf8');
async function scene({htmlClass='',htmlId='',bodyClass='',pathname='/',duringFetch,readyState='complete',native=false}={}){
 const dom=new JSDOM('<!doctype html><html class="'+htmlClass+'" id="'+htmlId+'"><head></head><body class="'+bodyClass+'"></body></html>',{url:'https://matchapp.tv'+pathname,runScripts:'outside-only'});
 const w=dom.window,requests=[],imageSources=[];
 if(native)Object.defineProperty(w.navigator,'userAgent',{value:'MatchAppAiAndroid/1.1.71'});
 Object.defineProperty(w.document,'readyState',{configurable:true,value:readyState});
 const descriptor=Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype,'src');
 Object.defineProperty(w.HTMLImageElement.prototype,'src',{configurable:true,get:descriptor.get,set(value){imageSources.push(value);descriptor.set.call(this,value);}});
 w.fetch=async url=>{requests.push(url);duringFetch?.(w);return {ok:true,json:async()=>[{poster:'https://image.tmdb.org/t/p/w500/verified-source.jpg'}]};};
 w.setTimeout=fn=>{queueMicrotask(fn);return 0;};
 w.requestIdleCallback=fn=>{queueMicrotask(fn);return 0;};
 w.eval(source);
 // Drain the finite startup/idle chunks and the two catalogue fetches.
 for(let i=0;i<30;i++)await Promise.resolve();
 return {w,doc:w.document,requests,imageSources,close:()=>w.close()};
}
test('browser Home, inner pages and Kids never request decorative posters',async()=>{
 for(const opts of [{bodyClass:'page-home'},{bodyClass:'ebook-page'},{bodyClass:'page-settings'},{pathname:'/kids/'},{bodyClass:'kids-body'}]){
  const s=await scene(opts);
  assert.deepEqual(s.requests,[]);assert.deepEqual(s.imageSources,[]);
  assert.equal(s.doc.querySelector('.poster-wall'),null);
  assert.equal(s.doc.querySelectorAll('script[data-share-guard]').length,1);
  s.close();
 }
});
test('a delayed external resource cannot keep the adult wall waiting for window.load',async()=>{
 const s=await scene({readyState:'interactive',native:true});
 assert.ok(s.doc.querySelector('.poster-wall img'));
 s.w.dispatchEvent(new s.w.Event('load'));for(let i=0;i<40;i++)await Promise.resolve();
 assert.equal(s.doc.querySelectorAll('.poster-wall').length,1);assert.equal(s.requests.length,3);s.close();
});
test('rotation fills additional rows without replacing decoded posters or exceeding the tile budget',async()=>{
 const s=await scene({native:true});const first=s.doc.querySelector('.poster-wall img'),before=s.imageSources.length;
 Object.defineProperty(s.w,'innerHeight',{configurable:true,value:2600});s.w.dispatchEvent(new s.w.Event('resize'));
 for(let i=0;i<80;i++)await Promise.resolve();
 assert.ok(s.imageSources.length>before);assert.ok(s.imageSources.length<=320);assert.equal(s.doc.querySelector('.poster-wall img'),first);
 s.w.dispatchEvent(new s.w.Event('resize'));for(let i=0;i<80;i++)await Promise.resolve();
 assert.equal(s.doc.querySelectorAll('.poster-wall img').length,s.imageSources.length);s.close();
});

test('native wall retains its original source-art contract without a new Android release',async()=>{
 const s=await scene({native:true});try{
  assert.deepEqual(s.requests,['/data/poster-wall.json','/data/poster-identities.json','/data/watch-poster-identities.json']);
  const imgs=[...s.doc.querySelectorAll('.poster-wall img')];assert.ok(imgs.length>10&&imgs.length<=320);
  for(const img of imgs){assert.equal(img.src,'https://image.tmdb.org/t/p/w154/verified-source.jpg');assert.ok(img.srcset.includes('w185/verified-source.jpg'));}
 }finally{s.close();}
});
