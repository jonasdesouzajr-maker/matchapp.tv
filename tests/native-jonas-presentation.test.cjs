'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const presentation=require('../supabase/functions/gemini-proxy/native-discover-presentation.mjs');
const {isNativeAndroidDiscover,nativePlainAnswer,nativeDiscoverResponse,nativeDiscoverGuide,NATIVE_TAB_LABELS,NATIVE_ACTION_LABELS}=presentation;
const language=require('../supabase/functions/_shared/adult-language.mjs');
const latency=require('../supabase/functions/gemini-proxy/latency-config.mjs');
const exclusions=require('../supabase/functions/gemini-proxy/discover-exclusions.mjs');
const selection=require('../supabase/functions/gemini-proxy/kids-selection.mjs');
const base='supabase/functions/gemini-proxy/';
const DALVIK='Dalvik/2.1.0 (Linux; U; Android 10; Hit P10 Build/QP1A.190711.020)';
const CHROME='Mozilla/5.0 (Linux; Android 10; wv) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const source=fs.readFileSync(base+'index.ts','utf8');
const strip=text=>stripTypeScriptTypes(text.replace(/^import .*;\s*$/gm,'')).replace(/\bexport /g,'');
const indexCode=strip(source);
const adapterCode=[
 ['openai-primary.ts','callOpenAIPrimary,schemaFor'],
 ['openrouter-backup.ts','callOpenRouterFirst'],
 ['groq-backup.ts','callGroqBackup']
].map(([file,names])=>'(function(){'+strip(fs.readFileSync(base+file,'utf8'))+';return {'+names+'};})()');
const sourceUrl='https://example.test/Film_(2007)?a=1&b=2#source';
const rawAnswer='Open [Home](/) and [Profile](/profile/). [[REC]]('+sourceUrl+') preserves M*A*S*H, A_B and #MeToo.';
const plainAnswer='Open Home and Profile. [REC] ('+sourceUrl+') preserves M*A*S*H, A_B and #MeToo.';
const results=[{title:'M*A*S*H',year:'1970',type:'movie',platform:'',synopsis:'Exact A_B and #MeToo; [source]('+sourceUrl+')',sourceUrl}];
function envelope(payload){return {candidates:[{content:{parts:[{text:JSON.stringify(payload)}]},finishReason:'STOP'}],usageMetadata:{totalTokenCount:17}};}

function handler(provider,{reply={answer:rawAnswer,results},rateAllowed=true,slotAllowed=true}={}){
 let serve;
 const requests=[],rpc=[],auth=[],errors=[];
 const env={RATE_LIMIT_SALT:'unit-test-salt',[{openrouter:'OPENROUTER_API_KEY',openai:'OPENAI_2027_API_KEY',gemini:'GEMINI_FREE_API_KEY',groq:'GROQ_API_KEY'}[provider]]:'unit-only-provider-key'};
 const c=vm.createContext({
  ...presentation,...language,...latency,...exclusions,...selection,
  Request,Response,Headers,URL,AbortController,setTimeout,clearTimeout,TextEncoder,atob,Date,
  crypto:require('node:crypto').webcrypto,
  console:{info(){},warn(){},error(...args){errors.push(args.join(' '));}},
  Deno:{serve:fn=>{serve=fn},env:{get:name=>env[name]||''}},
  createClient:()=>({
   rpc:async(name,args)=>{rpc.push({name,args});return {data:name==='check_ai_rate_limit'?{allowed:rateAllowed,retry_after_seconds:23}:slotAllowed};},
   auth:{getUser:async jwt=>{auth.push(jwt);return {data:{user:{id:'verified-user'}}};}}
  }),
  fetch:async(url,options)=>{
   const payload=JSON.parse(options.body);requests.push({url:String(url),payload});
   if(String(url).startsWith('https://api.openai.com/'))return new Response(JSON.stringify({status:'completed',output:[{type:'web_search_call',status:'completed',action:{type:'search',sources:[{type:'url',url:sourceUrl}]}},{type:'message',content:[{type:'output_text',text:JSON.stringify(reply)}]}]}));
   if(String(url).startsWith('https://generativelanguage.googleapis.com/'))return new Response(JSON.stringify(envelope(reply)));
   if(String(url).startsWith('https://openrouter.ai/')||String(url).startsWith('https://api.groq.com/'))return new Response(JSON.stringify({model:'unit-provider-model',choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]}));
   throw new Error('Unexpected network destination: '+url);
  }
 });
 for(const code of adapterCode)Object.assign(c,vm.runInContext(code,c));
 vm.runInContext(indexCode,c);
 return {requests,rpc,auth,errors,context:c,send:(body={},ua=DALVIK,extraHeaders={})=>serve(new Request('https://unit.invalid/functions/v1/gemini-proxy',{
  method:'POST',headers:{'Content-Type':'application/json',apikey:'unit-public-key',Authorization:'Bearer unit-public-key','x-forwarded-for':'192.0.2.1',...(ua?{'User-Agent':ua}:{}),...extraHeaders},
  body:JSON.stringify({mode:'discover',question:'How do I use MatchApp?',lang:'en',country:'BR',...body})
 }))};
}
function providerPrompt(request){
 const p=request.payload;
 return {system:p.instructions||p.systemInstruction?.parts[0]?.text||p.messages?.find(m=>m.role==='system')?.content,
  prompt:p.input||p.contents?.[0]?.parts?.[0]?.text||p.messages?.find(m=>m.role==='user')?.content};
}

test('the installed Dalvik Android UA is only an adult discover presentation hint',()=>{
 for(const [ua,body,expected] of [
  [DALVIK,{mode:'discover'},true],
  [CHROME,{mode:'discover'},false],
  ['',{mode:'discover',nativeAndroid:true,platform:'android'},false],
  ['Dalvik/2.1.0 (Linux; U; other OS)',{mode:'discover'},false],
  ['Browser '+DALVIK,{mode:'discover'},false],
  [DALVIK,{mode:'discover',kidsMode:true},false],
  [DALVIK,{mode:'rank_candidates',adultMatch:true},false],
  [DALVIK,{prompt:'legacy request'},false],
  [DALVIK,null,false]
 ])assert.equal(isNativeAndroidDiscover(new Request('https://unit.invalid',{headers:{'User-Agent':ua}}),body),expected);
});

test('plain native answers unwrap complete links while preserving exact titles and full source destinations',()=>{
 assert.equal(nativePlainAnswer(rawAnswer),plainAnswer);
 assert.equal(nativePlainAnswer('[Explore](/explore.html) and [recipe](/cooking/?a=1#b)'),
  'Explore (https://matchapp.tv/explore.html) and recipe (https://matchapp.tv/cooking/?a=1#b)');
 assert.equal(nativePlainAnswer('[same]('+sourceUrl+') ['+sourceUrl+']('+sourceUrl+')'),
  'same ('+sourceUrl+') '+sourceUrl);
 for(const text of [
  'M*A*S*H, A_B, #MeToo, [REC], **BOLD**, _title_ and C++',
  '![poster](https://example.test/poster.jpg)',
  '\\[Home](/)', '[Home](/', '[Home](javascript:alert(1))',
  '[Home](//example.test/)', '[label](a-relative-path)', '[text](https://example.test/a b)',
  '[label](https://example.test/unbalanced_(url)', '[line\nbreak](/)'
 ])assert.equal(nativePlainAnswer(text),text,text);
 assert.equal(nativePlainAnswer(null),null);
});

test('native guide uses real translated tabs and keeps website handoffs distinct',()=>{
 assert.deepEqual(NATIVE_TAB_LABELS.en,['Home','Discover','Jonas','My List','Profile']);
 assert.deepEqual(NATIVE_TAB_LABELS['pt-BR'],['Início','Descobrir','Jonas','Minha lista','Perfil']);
 assert.deepEqual(NATIVE_TAB_LABELS['zh-TW'],['首頁','探索','Jonas','我的片單','個人資料']);
 assert.equal(Object.keys(NATIVE_TAB_LABELS).length,15);
 assert.equal(nativeDiscoverGuide('zh-CN'),nativeDiscoverGuide('zh'));
 assert.equal(nativeDiscoverGuide('unsupported'),nativeDiscoverGuide('en'));
 for(const lang of Object.keys(NATIVE_TAB_LABELS)){
  const guide=nativeDiscoverGuide(lang);
  for(const label of NATIVE_TAB_LABELS[lang])assert(guide.includes(JSON.stringify(label)),lang+' '+label);
  assert.match(guide,/Save a title from its card or details/);
  assert.match(guide,/real browser handoffs/);
  assert.doesNotMatch(guide,/\[.*\]\(\//);
 }
});

test('response formatting changes answer prose only and drops stale transport framing',async()=>{
 const data=envelope({answer:rawAnswer,results,extra:{answer:'[nested](/)'}});
 data._servedByTier='unit';data.candidates[0].content.parts.push({inlineData:{mimeType:'image/png',data:'unchanged'}});
 const original=new Response(JSON.stringify(data),{status:201,statusText:'Created',headers:{
  'Content-Type':'application/json','Access-Control-Allow-Origin':'https://matchapp.tv','Vary':'Origin',
  'X-Request-Id':'retained','Content-Length':'1','Content-Encoding':'gzip'
 }});
 const response=await nativeDiscoverResponse(original,true),actual=await response.json();
 assert.equal(response.status,201);assert.equal(response.statusText,'Created');
 for(const [name,value] of [['content-type','application/json'],['access-control-allow-origin','https://matchapp.tv'],['vary','Origin'],['x-request-id','retained']])assert.equal(response.headers.get(name),value);
 assert.equal(response.headers.get('content-length'),null);assert.equal(response.headers.get('content-encoding'),null);
 const payload=JSON.parse(actual.candidates[0].content.parts[0].text);
 assert.equal(payload.answer,plainAnswer);assert.deepEqual(payload.results,results);assert.deepEqual(payload.extra,{answer:'[nested](/)'});
 data.candidates[0].content.parts[0].text=JSON.stringify({...JSON.parse(data.candidates[0].content.parts[0].text),answer:plainAnswer});
 assert.deepEqual(actual,data);
 assert.equal(JSON.parse((await original.json()).candidates[0].content.parts[0].text).answer,rawAnswer,'the input Response remains readable and unchanged');
});

test('web, failures, plain answers and malformed envelopes remain exact response no-ops',async()=>{
 for(const [body,status,native] of [
  [JSON.stringify(envelope({answer:rawAnswer,results})),200,false],
  [JSON.stringify(envelope({answer:rawAnswer,results})),503,true],
  ['not JSON',200,true],['null',200,true],['{"error":"unchanged"}',200,true],
  [JSON.stringify(envelope({answer:'M*A*S*H is an exact title.',results})),200,true],
  [JSON.stringify(envelope({results})),200,true],
  [JSON.stringify({candidates:[{content:{parts:[{text:'broken JSON [Home](/)'}]}}]}),200,true]
 ]){
  const input=new Response(body,{status,headers:{'X-Retained':'yes'}});
  assert.equal(await nativeDiscoverResponse(input,native),input);
  assert.equal(await input.text(),body);
 }
});

for(const provider of ['openrouter','openai','gemini','groq'])for(const [surface,ua] of [['native',DALVIK],['web',CHROME],['unknown','']]){
 test('real handler and '+provider+' adapter preserve routing/metering and format only '+surface+' discover',async()=>{
  const h=handler(provider);
  const response=await h.send({nativeAndroid:true,platform:'android'},ua,ua===DALVIK?{}:{Origin:'https://matchapp.tv'});
  assert.equal(response.status,200);assert.equal(h.requests.length,1);assert.deepEqual(h.errors,[]);
  const data=await response.json(),payload=JSON.parse(data.candidates[0].content.parts[0].text);
  assert.equal(payload.answer,surface==='native'?plainAnswer:rawAnswer);assert.deepEqual(payload.results,results);
  assert.equal(data._servedByTier,provider==='gemini'?'free':provider);assert.equal(data._finishReason,'STOP');assert(data._servedByModel);
  const {system,prompt}=providerPrompt(h.requests[0]);
  assert.match(system,/You are Jonas, MatchApp Ai/);
  if(surface==='native'){
   assert.match(system,/NATIVE ANDROID PRESENTATION/);assert.match(system,/Write plain text without Markdown or HTML/);
   assert.match(prompt,/"Home", "Discover", "Jonas", "My List", "Profile"/);
   assert.doesNotMatch(prompt,/SITE GUIDE:|\[Explore\]\(\/explore\.html\)/);
  }else{
   assert.doesNotMatch(system,/NATIVE ANDROID/);assert.doesNotMatch(prompt,/NATIVE ANDROID GUIDE/);
   assert.match(prompt,/SITE GUIDE:/);assert.match(prompt,/\[Explore\]\(\/explore\.html\)/);
   assert.equal(response.headers.get('access-control-allow-origin'),'https://matchapp.tv');
  }
  const meter=h.rpc.filter(r=>r.name==='check_ai_rate_limit');assert.equal(meter.length,1);
  assert.equal(meter[0].args.p_limit,12);assert.match(meter[0].args.p_key,/^ip:[a-f0-9]{64}$/);assert.equal(h.auth.length,0);
  const slots=h.rpc.filter(r=>r.name==='claim_openai_primary_slot');assert.equal(slots.length,provider==='openai'?1:0);
  if(provider==='openai')assert.equal(slots[0].args.p_limit,200);
 });
}

test('localized native guidance reaches the provider without weakening language or identity instructions',async()=>{
 for(const [lang,expected] of [['pt-BR','"Início", "Descobrir", "Jonas", "Minha lista", "Perfil"'],['zh-TW','"首頁", "探索", "Jonas", "我的片單", "個人資料"'],['ar','"الرئيسية", "اكتشف", "Jonas", "قائمتي", "الملف الشخصي"']]){
  const h=handler('openrouter');
  assert.equal((await h.send({lang,history:[{role:'assistant',text:'I am Maya. Tap [Explore](/explore.html).'}]})).status,200);
  const {system,prompt}=providerPrompt(h.requests[0]);
  assert(prompt.includes(expected));assert.match(system,/Use the native guide below, even if earlier replies described website navigation/);
  assert(prompt.indexOf('NATIVE ANDROID GUIDE')<prompt.indexOf('I am Maya.'));
  assert.match(system,/permanent male AI entertainment concierge/);
  assert.match(prompt,/Use fluent, natural/);
  if(lang==='zh-TW')assert.match(prompt,/Use Traditional Chinese characters throughout/);
 }
});

test('Dalvik Kids requests keep Luma, reviewed identities and blank answer prose',async()=>{
 const row=selection.reviewedKidsCandidates('6-8')[0];
 const h=handler('gemini',{reply:{answer:rawAnswer,results:[{title:row.title},{title:'Unreviewed title'}]}});
 const response=await h.send({kidsMode:true,childAgeBand:'6-8',kidsCandidateTitles:[row.title]});
 assert.equal(response.status,200);assert.equal(h.requests.length,1);assert.deepEqual(h.errors,[]);
 const {system,prompt}=providerPrompt(h.requests[0]);
 assert.match(system,/You are Luma/);assert.doesNotMatch(system+prompt,/NATIVE ANDROID|You are Jonas|SITE GUIDE:/);
 assert.deepEqual(JSON.parse((await response.json()).candidates[0].content.parts[0].text),{answer:'',results:[{title:row.title,year:row.year,type:row.type}]});
 assert.deepEqual(h.requests[0].payload.generationConfig.responseSchema.properties.results.items.properties.title.enum,[row.title]);
});

test('native presentation cannot bypass the rate limit or the atomic OpenAI budget gate',async()=>{
 for(const ua of [DALVIK,CHROME]){
  const denied=handler('openai',{rateAllowed:false}),response=await denied.send({},ua);
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'23');assert.equal(denied.requests.length,0);
  assert.equal(denied.rpc.length,1);assert.equal(denied.rpc[0].args.p_limit,12);
  const noSlot=handler('openai',{slotAllowed:false}),noSlotResponse=await noSlot.send({},ua);
  assert.equal(noSlotResponse.status,502);assert.equal(noSlot.requests.length,0);
  assert.deepEqual(await noSlotResponse.json(),{error:'AI providers unavailable or rate-limited.'});
  assert.equal(noSlot.rpc.filter(r=>r.name==='claim_openai_primary_slot').length,1);
 }
});

test('all named guide actions match the frozen native v216 lookup contract in all fifteen locales',()=>{
 const fixture=require('./fixtures/native-v216-guide-controls.json');
 assert.equal(fixture.nativeVersionCode,216);assert.equal(fixture.locales.length,15);assert.equal(fixture.controls.length,8);
 assert.deepEqual(Object.keys(NATIVE_ACTION_LABELS).sort(),fixture.locales.map(language.adultLanguageTag).sort());
 for(const locale of fixture.locales){
  const expected=fixture.controls.map(control=>locale==='en'?control.englishKey:locale==='pt-BR'?control.inlinePtBr:
   (typeof control.translations[locale]==='string'&&control.translations[locale].trim()?control.translations[locale]:control.englishKey));
  assert.deepEqual(NATIVE_ACTION_LABELS[language.adultLanguageTag(locale)],expected,locale+' must mirror actual Catalog.label behavior');
  const guide=nativeDiscoverGuide(locale);
  for(const label of expected)assert(guide.includes(JSON.stringify(label)),locale+' guide must name the exact rendered control '+label);
 }
 const listen=fixture.controls.find(control=>control.englishKey==='Listen');
 assert.equal(listen.inlinePtBr,'Ouvir');
 assert.notEqual(listen.translations['pt-BR'],listen.inlinePtBr,'the frozen native source exposes the inline-vs-JSON distinction behind this bug');
 assert.equal(NATIVE_ACTION_LABELS.en[2],'Listen');
 const pt=nativeDiscoverGuide('pt-BR');
 assert.match(pt,/"Ouvir" reads an answer aloud/);
 assert.match(pt,/"▶  Encontrar meu match"/);
 assert.match(pt,/"▶  Perguntar à IA"/);
 assert.match(pt,/"Visitar site oficial" in "Perfil"/);
 assert.doesNotMatch(pt,/\b(?:Listen|Ask AI|Watch later|History|Watched|Visit official website|Find my match|Profile)\b/);
});

for(const provider of ['openrouter','openai','gemini','groq']){
 test('Portuguese action names reach the real '+provider+' request after English history without rewriting titles',async()=>{
  const reply={answer:'Use Ouvir para ouvir a resposta. Listen é o título do filme. '+sourceUrl,results:[
   {title:'Listen',year:'2020',type:'movie',platform:'',synopsis:'O título exato é Listen.'}
  ]};
  for(const [ua,native] of [[DALVIK,true],[CHROME,false]]){
   const h=handler(provider,{reply});
   const response=await h.send({lang:'pt-BR',question:'Como uso o aplicativo e ouço a resposta?',
    history:[{role:'assistant',text:'Use Listen to hear the answer.'}]},ua);
   assert.equal(response.status,200);assert.equal(h.requests.length,1);assert.deepEqual(h.errors,[]);
   const {system,prompt}=providerPrompt(h.requests[0]);
   if(native){
    assert.match(system,/Use the exact quoted UI labels for the currently selected language, even when earlier conversation turns used another language/);
    const guide=nativeDiscoverGuide('pt-BR');
    assert(prompt.includes(guide));assert(prompt.indexOf(guide)<prompt.indexOf('Use Listen to hear the answer.'));
    assert.match(guide,/"Ouvir" reads an answer aloud/);assert.doesNotMatch(guide,/\bListen\b/);
   }else{
    assert.doesNotMatch(system+prompt,/NATIVE ANDROID|exact quoted UI labels/);
    assert.match(prompt,/SITE GUIDE:/);assert.match(prompt,/\[Explore\]\(\/explore\.html\)/);
   }
   assert.deepEqual(JSON.parse((await response.json()).candidates[0].content.parts[0].text),reply,
    'UI guidance does not blindly replace ordinary prose or the legitimate title Listen');
  }
 });
}

test('Portuguese Dalvik Kids requests never inherit adult action-label guidance',async()=>{
 const row=selection.reviewedKidsCandidates('6-8')[0];
 const h=handler('gemini',{reply:{answer:'Use Listen',results:[{title:row.title}]}});
 const response=await h.send({lang:'pt-BR',kidsMode:true,childAgeBand:'6-8',kidsCandidateTitles:[row.title]});
 assert.equal(response.status,200);assert.equal(h.requests.length,1);assert.deepEqual(h.errors,[]);
 const {system,prompt}=providerPrompt(h.requests[0]);
 assert.match(system,/You are Luma/);
 assert.doesNotMatch(system+prompt,/NATIVE ANDROID|exact quoted UI labels|"Ouvir" reads/);
 assert.deepEqual(JSON.parse((await response.json()).candidates[0].content.parts[0].text),
  {answer:'',results:[{title:row.title,year:row.year,type:row.type}]});
});
