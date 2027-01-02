const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),root=path.join(__dirname,'..'),source=fs.readFileSync(path.join(root,'kids/kids.js'),'utf8');
const library=vm.runInNewContext(source.match(/const LIBRARY = (\[[\s\S]*?\n  \]);/)[1]);
const links=JSON.parse(fs.readFileSync(path.join(root,'kids/watch-links.json'),'utf8'));
const tick=()=>new Promise(r=>setTimeout(r,10));
test('every supported Kids age, mood, format and era combination preserves hard filters',async t=>{
 const d=await boot(),w=d.window;let combinations=0;
 try{
  const values=id=>[...w.document.getElementById(id).options].map(o=>o.value);
  const ages=values('kids-age'),moods=values('kids-match-mood'),formats=values('kids-match-format'),eras=values('kids-match-era');
  for(const age of ages)for(const mood of moods)for(const format of formats)for(const era of eras){
   for(const [id,value]of [['kids-age',age],['kids-match-mood',mood],['kids-match-format',format],['kids-match-era',era]])change(w,id,value);
   w.document.getElementById('kids-match-submit').click();await new Promise(setImmediate);
   const titles=[...w.document.querySelectorAll('#kids-match-results .kids-card')].map(n=>n.dataset.title);
   const pool=library.filter(row=>row.ages.includes(age)&&(mood==='all'||row.cats.includes(mood))&&(format==='all'||row.type===format));
   assert.equal(titles.length,Math.min(3,pool.length),[age,mood,format,era].join('/'));
   assert.equal(new Set(titles).size,titles.length);
   assert(titles.every(title=>pool.some(row=>row.title===title)),'age, mood and format must never broaden');
   const exact=pool.filter(row=>era==='all'||Math.floor(Number(row.year)/10)*10===Number(era));
   if(exact.length>=3)assert(titles.every(title=>exact.some(row=>row.title===title)),'available exact decades take priority');
   for(const card of w.document.querySelectorAll('#kids-match-results .kids-card')){
    const isExact=exact.some(row=>row.title===card.dataset.title);
    const note=card.querySelector('.kids-alternate-decade');
    assert.equal(!!note,!isExact,'Only broader decade picks must be marked');
    if(note)assert.equal(note.textContent,'Another decade');
   }
   combinations++;
  }
  t.diagnostic(combinations+' supported combinations exercised through the real Kids form handler.');
 }finally{w.close();}
});
async function boot(data=links,saved=[]){const html=fs.readFileSync(path.join(root,'kids/index.html'),'utf8');const d=new JSDOM(html,{url:'https://matchapp.tv/kids/',runScripts:'outside-only'}),w=d.window;
 w.document.querySelectorAll('script').forEach(script=>script.remove());w.matchMedia=()=>({matches:true});w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.tmdbLookup=async()=>null;w.fetch=async()=>({ok:true,json:async()=>data});w.localStorage.setItem('match_kids_saved_titles',JSON.stringify(saved));w.KidsAccount={prepare:async()=>{},consume:async()=>({allowed:true,userId:null}),remember:async()=>{}};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.eval(source);await tick();return d;}
function change(w,id,value){const el=w.document.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));}
test('Kids matching intersects the curated age, mood, format and decade filters',async()=>{const d=await boot(),w=d.window;change(w,'kids-age','6-8');change(w,'kids-match-mood','adventure');change(w,'kids-match-format','series');change(w,'kids-match-era','1980');w.document.getElementById('kids-match-submit').click();await tick();const cards=[...w.document.querySelectorAll('#kids-match-results .kids-card')];assert.equal(cards.length,3);for(const card of cards){const item=library.find(x=>x.title===card.dataset.title);assert(item.ages.includes('6-8'));assert(item.cats.includes('adventure'));assert.equal(item.type,'series');assert.equal(Math.floor(Number(item.year)/10),198);}const ids=[...w.document.querySelectorAll('[id]')].map(x=>x.id);assert.equal(new Set(ids).size,ids.length);change(w,'kids-age','3-5');assert.equal(w.document.querySelectorAll('#kids-match-results .kids-card').length,0);d.window.close();});
test('Kids matching never dead-ends for Funny + Show + 2020s',async()=>{const d=await boot(),w=d.window;change(w,'kids-match-mood','funny');change(w,'kids-match-format','series');change(w,'kids-match-era','2020');w.document.getElementById('kids-match-submit').click();await tick();const cards=[...w.document.querySelectorAll('#kids-match-results .kids-card')];assert(cards.length>0);assert.doesNotMatch(w.document.getElementById('kids-match-status').textContent,/No approved titles|Nenhum título aprovado|No hay títulos aprobados/i);for(const card of cards){const item=library.find(x=>x.title===card.dataset.title);assert(item&&item.ages.includes('all'));}d.window.close();});
test('favorites accept only approved titles and older favorites disappear from younger age bands',async()=>{const d=await boot(links,['unknown-adult-film','the-flintstones']),w=d.window;assert.equal(w.document.querySelectorAll('#kids-saved-results .kids-card').length,1);change(w,'kids-age','3-5');assert.equal(w.document.querySelectorAll('#kids-saved-results .kids-card').length,0);w.document.querySelector('#kids-grid [data-save=bluey]').click();assert.equal(w.document.querySelector('#kids-saved-results h3').textContent,'Bluey');const saved=JSON.parse(w.localStorage.getItem('match_kids_saved_titles'));assert(!saved.includes('unknown-adult-film'));assert(saved.includes('bluey'));w.document.querySelector('#kids-grid [data-save=bluey]').click();assert.equal(w.document.querySelectorAll('#kids-saved-results .kids-card').length,0);d.window.close();});
test('viewing links resolve exact regional title pages in the same tab and stay active until navigation',async()=>{const d=await boot(),w=d.window;w.document.querySelector('#kids-grid [data-watch=bluey]').click();await tick();change(w,'kids-watch-region','BR');const link=w.document.getElementById('kids-watch-continue'),dialog=w.document.getElementById('kids-watch-dialog');assert.equal(link.href,links.titles.bluey.regions.BR);assert.equal(link.target,'_self');assert.match(link.href,/\/br\/serie\/bluey$/);link.addEventListener('click',e=>e.preventDefault());link.click();assert.equal(dialog.open,true);change(w,'kids-watch-region','US');assert.equal(link.href,links.titles.bluey.regions.US);const fallback=new URL(w.document.getElementById('kids-watch-fallback').href);assert.equal(fallback.origin,'https://www.google.com');assert.equal(fallback.pathname,'/search');d.window.close();});
test('missing, mismatched and untrusted watch data always gets a usable title-specific fallback',async()=>{for(const entry of [undefined,{title:'Bluey',year:'2018',type:'series',regions:{BR:'https://evil.example/bluey',US:'https://evil.example/bluey'}},{title:'Unknown',year:'2018',type:'series',regions:{US:'https://www.justwatch.com/us/tv-show/unknown'}}]){const d=await boot({titles:{bluey:entry}}),w=d.window;w.document.querySelector('#kids-grid [data-watch=bluey]').click();await tick();const link=w.document.getElementById('kids-watch-continue');assert.match(link.href,/^https:\/\/www\.google\.com\/search\?q=/);assert(decodeURIComponent(link.href).includes('Bluey'));d.window.close();}});
test('the expanded collection spans eight decades and local watch metadata matches its identities',()=>{assert.equal(library.length,64);assert.equal(new Set(library.map(x=>x.title)).size,64);for(const decade of [1950,1960,1970,1980,1990,2000,2010,2020])assert(library.some(x=>Math.floor(Number(x.year)/10)*10===decade));for(const entry of Object.values(links.titles)){const item=library.find(x=>x.title===entry.title);assert(item);assert.equal(entry.year,item.year);assert.equal(entry.type,item.type);for(const [region,url] of Object.entries(entry.regions))assert(new RegExp('^https://www\\.justwatch\\.com/'+region.toLowerCase()+'/').test(url));}});

test('Kids never relaxes mood or format; decade alone may broaden',async()=>{
 const d=await boot(),w=d.window;
 const moods=[...w.document.querySelectorAll('#kids-match-mood option')].map(el=>el.value).filter(v=>v!=='all');
 const impossible=['series','movie','music'].flatMap(f=>moods.map(m=>({m,f})))
   .find(({m,f})=>!library.some(x=>x.type===f&&x.cats.includes(m)));
 assert(impossible,'test requires at least one incompatible mood and format');
 change(w,'kids-match-mood',impossible.m);
 change(w,'kids-match-format',impossible.f);
 change(w,'kids-match-era','1950');
 w.document.getElementById('kids-match-submit').click();await tick();
 assert.equal(w.document.querySelectorAll('#kids-match-results .kids-card').length,0,
  'impossible mood/format must not silently return unrelated Kids media');
 assert.match(w.document.getElementById('kids-match-status').textContent,
  /another mood or format/i,'suggest changing impossible criteria');
 change(w,'kids-match-mood','funny');
 change(w,'kids-match-format','series');
 change(w,'kids-match-era','1950');
 w.document.getElementById('kids-match-submit').click();await tick();
 const cards=[...w.document.querySelectorAll('#kids-match-results .kids-card')];
 assert(cards.length>0,'available mood/format should broaden decade, not dead-end');
 for(const card of cards){
  const item=library.find(x=>x.title===card.dataset.title);
  assert(item&&item.type==='series'&&item.cats.includes('funny'),
   'decade broadening must not alter selected mood/format');
 }
 d.window.close();
});
