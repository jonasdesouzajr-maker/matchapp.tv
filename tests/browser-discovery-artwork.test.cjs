'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(file,'utf8');

function prepare(t,html,path='/'){
  const {window:w}=new JSDOM(html,{url:'https://matchapp.tv'+path,runScripts:'outside-only'});
  t.after(()=>w.close());
  return w;
}
test('all adult seed titles and editorial picks have one source record, independent of cross-origin search',async t=>{
  const w=prepare(t,'<main></main>','/ebooks/');
  const snapshot=JSON.parse(read('ebooks/verified-book-index-20261011.json'));
  const requests=[];
  w.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>snapshot}};
  for(const file of ['catalog','top-ebooks','cover-identity','book-details-20261011'])w.eval(read('ebooks/'+file+'.js'));
  assert.equal(w.MATCHAPP_EBOOK_CATALOG.length,168);
  assert.equal(w.MATCHAPP_TOP_EBOOKS.length,12);
  const covers=new Set(), links=new Set();
  for(const item of [...w.MATCHAPP_EBOOK_CATALOG,...w.MATCHAPP_TOP_EBOOKS]){
    const record=await w.MatchAppBookDetails.lookup(item);
    assert.ok(record?.cover,item.title);
    const img=new URL(record.cover),source=new URL(record.url);
    assert.equal(img.protocol,'https:');
    assert.equal(source.protocol,'https:');
    if(record.source==='Open Library'){
      assert.equal(img.hostname,'covers.openlibrary.org');
      assert.equal(img.searchParams.get('default'),'false');
      assert.equal(source.hostname,'openlibrary.org');
    }else{
      assert.equal(record.source,'Apple Books');
      assert.match(img.hostname,/^is\d+-ssl\.mzstatic\.com$/);
      assert.equal(source.hostname,'books.apple.com');
    }
    covers.add(record.cover);links.add(record.url);
  }
  assert.equal(covers.size,179);
  assert.equal(links.size,179);
  assert.equal(requests.length,1);
  assert.equal(await w.MatchAppBookDetails.verifiedCover({title:'Pro Git',author:'Another Author'}),null);
});
test('Ask AI shows real art only after successful load and keeps e-books separate from audio',async t=>{
  const w=prepare(t,'<main></main>','/discover.html');
  const host=w.document.querySelector('main');
  const index=JSON.parse(read('ebooks/verified-book-index-20261011.json'));
  w.fetch=async ()=>({ok:true,json:async()=>index});
  for(const file of ['catalog','cover-identity','book-details-20261011','reading-ai'])w.eval(read('ebooks/'+file+'.js'));
  assert.equal(w.MatchAppReadingAI.render('book Pro Git',host),1);
  await new Promise(r=>setImmediate(r));
  const img=host.querySelector('img[data-reading-cover]');
  assert.equal(img.src,'https://covers.openlibrary.org/b/id/7892827-L.jpg?default=false');
  assert.equal(img.parentElement.hidden,true);
  Object.defineProperty(img,'naturalWidth',{value:270});
  img.dispatchEvent(new w.Event('load'));
  assert.equal(img.parentElement.hidden,false);
  assert.equal(img.dataset.bookCoverVerified,img.src);
  assert.equal(host.querySelector('[data-book-verified-meta] a').href,'https://openlibrary.org/works/OL16310859W');
  host.replaceChildren();
  assert.equal(w.MatchAppReadingAI.render('audiobook Pro Git',host),1);
  assert.equal(host.querySelector('img[data-reading-cover]'),null);
  const html=read('discover.html');
  assert.ok(html.indexOf('/ebooks/book-details-20261011.js')>0);
  assert.ok(html.indexOf('/ebooks/book-details-20261011.js')<html.indexOf('/ebooks/reading-ai.js'));
});
test('time handoff prepares an editable AI prompt in the adult browser without an automatic request',t=>{
  const form=read('index.html').match(/<section id="matcher"[\s\S]*?<\/section>/)[0];
  for(const [minutes,adult,valid] of [['47',true,true],['0',true,false],['1e2',true,false],['1441',true,false],['90',false,false]]){
    const w=prepare(t,'<html lang="pt-BR" class="'+(adult?'ma-plain-browser':'')+'"><body class="page-home">'+form+'<div id="ma-windows"></div></body>','/?minutes='+minutes+'#matcher');
    const root=w.document.querySelector('#matcher'),input=root.querySelector('input[name=q]');
    let requests=0;
    w.fetch=()=>requests++;
    w.eval(read('patches/browser-discovery.js'));
    assert.equal(root.hidden,!adult);
    assert.equal(input.value.includes(minutes),valid);
    assert.equal(requests,0);
    if(!adult)continue;
    assert.equal(root.querySelector('form').action,'https://matchapp.tv/discover.html');
    assert.equal(root.querySelector('.pick-paths a').pathname,'/pt-br/noite-de-filme/');
    input.value='My own question';
    input.dispatchEvent(new w.Event('input'));
    w.MATCH_LANG='en';
    w.document.dispatchEvent(new w.Event('matchapp:langchange'));
    assert.equal(input.value,'My own question');
    assert.equal(root.querySelector('.pick-paths a').pathname,'/watch-night/');
    w.matchMedia=()=>({matches:false});
    w.eval(read('desktop/windows-poster.js'));
    const offer=root.querySelector('#ma-free-account');
    assert.ok(offer);
    offer.shadowRoot.querySelector('link').dispatchEvent(new w.Event('load'));
    assert.equal(offer.hidden,false);
    w.document.dispatchEvent(new w.CustomEvent('matchapp:authchange',{detail:{signedIn:true}}));
    assert.equal(offer.hidden,true);
  }
});
