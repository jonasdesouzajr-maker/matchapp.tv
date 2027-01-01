const fs=require('fs');const assert=require('assert');const read=p=>fs.readFileSync(p,'utf8');
{
 const page=read('events/worlds-2026/index.html'); const ics=read('events/worlds-2026/worlds-2026.ics');
 assert(page.includes('Save all 8 dates to calendar')); assert(page.includes('lolesports.com/en-GB/news/worlds-2026-primer'));
 assert.strictEqual((ics.match(/BEGIN:VEVENT/g)||[]).length,8); assert(ics.includes('DTSTART:20261114T190000Z'));
}
{
 const page=read('where-to-watch/a-different-world/index.html');
 assert(page.includes('September 24, 2026')); assert(page.includes('Season 2 renewal'));
 assert(page.includes('netflix.com/tudum/articles/a-different-world-sequel-series-hillman-college'));
}
{
 const page=read('where-to-watch/index.html'); const js=read('where-to-watch/search.js'); const os=read('opensearch.xml');
 assert(page.includes('name="q"')); assert(page.includes('/where-to-watch/search.js')); assert(js.includes("URLSearchParams"));
 assert(os.includes('q={searchTerms}')); assert(os.includes('<ShortName>MatchApp Ai</ShortName>'));
}
{
 const en=read('feed.xml'); const pt=read('pt-br/feed.xml'); const home=read('index.html');
 assert.strictEqual((en.match(/<item>/g)||[]).length,6); assert.strictEqual((pt.match(/<item>/g)||[]).length,6);
 assert(home.includes('type="application/rss+xml"')); assert(home.includes('application/opensearchdescription+xml'));
}
require('node:test')('Where to Watch surfaces filtered titles and restores the directory when cleared',()=>{
 const {JSDOM}=require('jsdom');
 const {window:w}=new JSDOM(read('where-to-watch/index.html'),{
  url:'https://matchapp.tv/where-to-watch/?src=guide&q=Dune+Part+Two',runScripts:'outside-only'
 });
 try{
  const doc=w.document,input=doc.getElementById('w2w-title-search'),status=doc.getElementById('w2w-search-status');
  const list=doc.querySelector('nav[aria-label="Title availability guides"]');
  const original=list.previousElementSibling,guide=doc.querySelector('#watch-by-country').closest('section');
  const visible=()=>Array.from(list.querySelectorAll('a:not([hidden])'),a=>a.textContent.trim());
  const titles=visible();
  w.eval(read('where-to-watch/search.js'));
  assert.strictEqual(status.nextElementSibling,list);
  assert.deepStrictEqual(visible(),['Dune: Part Two']);
  input.focus();input.value='no such title qxz';
  input.dispatchEvent(new w.Event('input'));
  assert.strictEqual(doc.activeElement,input);
  assert.strictEqual(status.textContent,'0 titles found');
  assert.deepStrictEqual(visible(),[]);
  let aligned,recheck;
  w.setTimeout=fn=>{recheck=fn;};
  status.scrollIntoView=options=>{aligned=options.block;};
  input.value='The Bear';
  input.form.dispatchEvent(new w.Event('submit',{cancelable:true}));
  assert.notStrictEqual(doc.activeElement,input);
  assert.strictEqual(aligned,'center');
  aligned=null;
  list.querySelector('a:not([hidden])').getBoundingClientRect=()=>({bottom:w.innerHeight-20});
  recheck();
  assert.strictEqual(aligned,'center');
  assert.strictEqual(status.textContent,'1 title found');
  assert.deepStrictEqual(visible(),['The Bear']);
  assert.strictEqual(new URL(w.location.href).searchParams.get('src'),'guide');
  assert.strictEqual(new URL(w.location.href).searchParams.get('q'),'The Bear');
  input.value='';input.dispatchEvent(new w.Event('input'));
  assert.strictEqual(list.previousElementSibling,original);
  assert.strictEqual(guide.isConnected,true);
  assert.strictEqual(status.textContent,'');
  assert.deepStrictEqual(visible(),titles);
 }finally{w.close();}
});
console.log('referral discovery checks passed');
