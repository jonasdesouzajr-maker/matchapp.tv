const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const tmdb=fs.readFileSync(path.join(__dirname,'..','tmdb.js'),'utf8');

function setup(answers){
  const dom=new JSDOM('',{url:'https://matchapp.tv/',runScripts:'outside-only'}),w=dom.window,calls=[];
  w.setTimeout=(fn)=>{fn();return 1;};
  w.supabaseClient={functions:{invoke:async(name,{body})=>{calls.push(body);const next=answers.shift();return typeof next==='function'?next(body):next;}}};
  w.eval(tmdb);
  return {dom,w,calls};
}
const busy={data:null,error:{context:{status:429,headers:{get:()=>null}}}};
const discovered={data:{results:[{tmdbId:346648,kind:'movie',title:'Paddington 2',adult:false}]},error:null};

test('a failed discover is not cached, so the next Match asks the source again',async()=>{
  const {dom,w,calls}=setup([{data:null,error:{context:{status:400}}},discovered]);
  try{
    assert.equal((await w.tmdbDiscover({kind:'movie'})).length,0);
    assert.equal((await w.tmdbDiscover({kind:'movie'})).length,1,'second Match must not reuse the failure');
    assert.equal(calls.length,2);
  }finally{dom.window.close();}
});

test('Match lookups retry a busy source; background lookups do not',async()=>{
  const {dom,w,calls}=setup([busy,discovered]);
  try{
    assert.equal((await w.tmdbDiscover({kind:'tv'},{priority:true})).length,1);
    assert.equal(calls.length,2,'one retry after a 429');
  }finally{dom.window.close();}
  const bg=setup([busy,discovered]);
  try{
    assert.equal((await bg.w.tmdbDiscover({kind:'tv'})).length,0);
    assert.equal(bg.calls.length,1,'covers and captions never retry');
  }finally{bg.dom.window.close();}
});

test('a failed details request is not cached; a real empty answer is',async()=>{
  const {dom,w,calls}=setup([busy,{data:{results:[{tmdbId:1,kind:'movie',title:'A',adult:false}]},error:null},{data:{results:[]},error:null}]);
  try{
    assert.equal(await w.tmdbDetails(1,'movie'),null);
    assert.equal((await w.tmdbDetails(1,'movie'))?.title,'A');
    assert.equal(calls.length,2);
    assert.equal(await w.tmdbDetails(2,'movie'),null);
    assert.equal(await w.tmdbDetails(2,'movie'),null);
    assert.equal(calls.length,3,'a real empty answer is cached');
  }finally{dom.window.close();}
});

function proxyGenrePolicy(){
  const source=fs.readFileSync(path.join(__dirname,'../supabase/functions/tmdb-proxy/index.ts'),'utf8');
  const subset=source.slice(source.indexOf('function fullImage('),source.indexOf('function providerNames('));
  const js=require('node:module').stripTypeScriptTypes(subset);
  return require('node:vm').runInNewContext(js+'\n;({normalise,comedyCandidates})',{});
}

test('TMDB proxy preserves source genre IDs for verified mood and genre gating',()=>{
  const {normalise}=proxyGenrePolicy();
  for(const kind of ['movie','tv']){
    const read=row=>Array.from(normalise(row,kind).genreIds);
    const en={genres:[{id:16,name:'Animation'},{id:10751,name:'Family'}]};
    const pt={genres:[{id:16,name:'Animação'},{id:10751,name:'Família'}]};
    assert.deepEqual(read({genre_ids:[35,80]}),[35,80]);
    assert.deepEqual(read(en),[16,10751]);
    assert.deepEqual(read(pt),read(en));
    assert.deepEqual(read({...pt,genre_ids:[]}),[16,10751]);
    assert.deepEqual(read({...pt,genre_ids:[35]}),[35]);
    assert.deepEqual(read({genre_ids:['16',true,0,{},null,-1,1.2,2**54,'id']}),[16]);
    assert.deepEqual(read({genres:[null,{}, {id:'bad'}, {id:0}, {id:35}]}),[35]);
    assert.deepEqual(read({}),[]);
    assert.equal(normalise({...pt,adult:true},kind).adult,true);
  }
});

test('comedy-only movie discovery prefers alternatives to horror and thriller while retaining source data',()=>{
  const {comedyCandidates}=proxyGenrePolicy();
  const rows=[[35,53,18],[35,80],[35,27],[35],[16,35]].map(genreIds=>({genreIds}));
  const original=structuredClone(rows);
  assert.deepEqual(comedyCandidates(rows,'movie','movie',[35]),[rows[1],rows[3],rows[4]]);
  for(const args of [['movie','movie',[35,53]],['tv','series',[35]],['movie','movie',[]],['movie','stand-up comedy special',[35]]]){
    assert.equal(comedyCandidates(rows,...args),rows);
  }
  const small=rows.slice(0,2);
  assert.equal(comedyCandidates(small,'movie','movie',[35]),small);
  assert.deepEqual(rows,original);
});

test('empty discover responses never poison the next exact Match',async()=>{
  const empty={data:{results:[]},error:null};
  const good={data:{results:[{tmdbId:12345,kind:'tv',title:'Verified comedy',adult:false}]},error:null};
  const {dom,w,calls}=setup([empty,good]);
  try {
    const criteria={kind:'tv',genre_ids:[35],provider:'Max',region:'BR'};
    assert.equal((await w.tmdbDiscover(criteria)).length,0);
    assert.equal((await w.tmdbDiscover(criteria)).length,1);
    assert.equal(calls.length,2,'an empty source response cannot be cached forever');
  }finally{dom.window.close();}
});

test('source-based region/provider filtering rejects channels and never uses world catalogue for Max',()=>{
  const vm=require('node:vm');
  const source=fs.readFileSync(path.join(__dirname,'../supabase/functions/tmdb-proxy/index.ts'),'utf8');
  const fragment=source.match(/function canonicalWatchProvider\(value: unknown\): string \{[\s\S]*?\n\}/);
  assert.ok(fragment,'provider normalizer exists');
  const provider=vm.runInNewContext(fragment[0].replace('(value: unknown): string','(value)')+'; canonicalWatchProvider',{});
  assert.equal(provider('HBO Max'),'max');
  assert.equal(provider('Max'),'max');
  assert.equal(provider('HBO Max Amazon Channel'),'channel:hbomaxamazonchannel');
  assert.equal(provider('Netflix Standard with Ads'),'netflix');
  assert.equal(provider('Amazon Prime Video'),'primevideo');
  assert.match(source,/watch\/providers\/[^\n]*watch_region=/);
  assert.match(source,/params\.set\("with_watch_providers", selectedProviderIds\.join\("\\|"\)\)/);
  assert.match(source,/n\.providerFiltered=true;n\.verifiedProvider=providers\.length===1\?canonicalWatchProvider\(providers\[0\]\):"";n\.verifiedRegion=region/);
  assert.match(source,/if\(!out\.length&&upstreamFailures\)return json\(/);
});

test('exact Funny + Series + Max accepts only source-verified direct streaming in BR',async()=>{
  const vm=require('node:vm'),app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
  const start=app.indexOf('const TMDB_GENRE_ID_BY_NAME=');
  const end=app.indexOf('// AI-PROPOSED, SOURCE-VERIFIED FRESH TITLE',start);
  assert.ok(start>=0&&end>start,'extract independently verified discovery functions');
  let discovery={
    tmdbId:123456,kind:'tv',title:'Verified comedy',genreIds:[35],
    poster:'https://image.tmdb.org/t/p/w500/verified-comedy.jpg',
    overview:'A light comedy series.',year:'2023',providerFiltered:true,
    verifiedProvider:'max',verifiedRegion:'BR'
  };
  let details={
    title:'Verified comedy',year:'2023',genres:['Comedy'],originCountries:['US'],
    overview:'A light comedy series.',contentRating:'TV-PG',
    availability:{BR:{stream:['HBO Max'],rent:[],buy:[]}}
  };
  const ctx={
    window:{
      tmdbDiscover:async()=>[discovery],
      tmdbDetails:async()=>details,
      matchPolicy:{key:value=>String(value).toLowerCase(),known:()=>new Set()},
      MatchAppCatalogMedia:{regionCode:()=> 'BR'}
    },
    normCriteria:xs=>Array.isArray(xs)?xs.filter(Boolean):[],
    currentPreferenceExclusions:()=>({countries:new Set(),genres:new Set()}),
    SESSION_SHOWN:new Set(),Math,Date
  };
  const find=vm.runInNewContext(app.slice(start,end)+'; discoverVerifiedExactTMDB',ctx);
  const requested={cat:['series'],plat:['Max'],mood:['funny'],vibe:[],rating:[],genre:[],decade:[]};
  const good=await find(requested);
  assert.equal(good?.title,'Verified comedy');
  assert.equal(good?.platform,'HBO Max');
  assert.equal(good?.platformVerified,true);
  // Filtering by provider is NOT proof when a backend accidentally returns an
  // unrelated worldwide title, and Amazon channels are not a direct Max stream.
  discovery={...discovery,providerFiltered:false};
  details={...details,availability:{BR:{stream:['Netflix'],rent:['HBO Max Amazon Channel']}}};
  assert.equal(await find(requested),null);
  discovery={...discovery,providerFiltered:true};
  assert.equal(await find(requested),null,'details contradict a claimed Max result');
  details=null;
  assert.ok(await find(requested),'verified provider-filtered discover may survive temporary details outage');
});

test('Reels reject long cuts, missing runtimes, wrong IDs and unverified results',async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../supabase/functions/tmdb-proxy/index.ts'),'utf8');
  const helper=fs.readFileSync(path.join(__dirname,'../supabase/functions/_shared/watch-minutes.ts'),'utf8').replaceAll('export function','function');
  const slice=source.slice(source.indexOf('const shortRuntimeCache'),source.indexOf('function providerNames('));
  const code=require('node:module').stripTypeScriptTypes(helper+'\n'+slice);
  const verify=require('node:vm').runInNewContext(code+'\n;verifiedShortFilms',{});
  const movie=tmdbId=>({tmdbId,kind:'movie'});
  const rows=[961651,1422,550988,2048,5,6,7,8,9,10,11,12,13].map(movie);
  const seen=[];
  const load=async id=>{
    seen.push(id);
    if(id===10)return null;
    const runtime=({961651:30,1422:151,550988:114,2048:114,5:39,6:40,7:0,8:3,9:5,11:1})[id];
    return {id:id===8?12:id,runtime,adult:id===9};
  };
  const checked=await verify([{tmdbId:18,kind:'tv'},movie(961651),...rows],39,load);
  assert.deepEqual(Array.from(checked.results,r=>[r.tmdbId,r.runtimeMinutes]),[[961651,30],[5,39],[11,1]]);
  assert.equal(checked.failed,1);
  assert.equal(seen.length,12);
  assert.equal(seen.includes(13),false);
  const narrow=await verify([movie(5),movie(11)],20,async()=>assert.fail('expected a cached runtime'));
  assert.deepEqual(Array.from(narrow.results,r=>r.tmdbId),[11]);
  const localized=await verify([movie(5)],39,async id=>({id,runtime:40}),'pt-BR');
  assert.equal(localized.results.length,0,'localized cuts must not reuse the default runtime');
  const outage=await verify([20,21,22,23,24,25].map(movie),39,async()=>null);
  assert.equal(outage.results.length,0);
  assert.equal(outage.failed,4);
  assert.match(source,/verifiedShortFilms\(out, cap,/);
});
