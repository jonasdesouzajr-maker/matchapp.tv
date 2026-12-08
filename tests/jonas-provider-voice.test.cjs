'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const source=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/jonas-speech/index.ts'),'utf8');
const {adultLanguageTag}=require('../supabase/functions/_shared/adult-language.mjs');
function server(openStatus=200,geminiStatus=200,modernStatus=503){
 const calls=[];let handler;
 const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-service-role',OPENAI_API_KEY:'test-openai',GEMINI_API_KEY:'test-gemini'};
 const context=vm.createContext({adultLanguageTag,Response,Request,AbortSignal,TextEncoder,Uint8Array,DataView,atob,btoa,crypto:require('node:crypto').webcrypto,console:{error(){}},
  createClient:()=>({rpc:async()=>({data:true,error:null})}),
  Deno:{env:{get:name=>env[name]},serve:fn=>handler=fn},
  fetch:async(url,options)=>{
   calls.push({url,body:JSON.parse(options.body)});
   if(url.endsWith('/v1/chat/completions'))return new Response(modernStatus===200?JSON.stringify({choices:[{message:{audio:{data:btoa('a'.repeat(400)),transcript:'Olá, sou o Jonas.'}}}]}):'',{status:modernStatus});
   if(new URL(url).origin==='https://api.openai.com')return new Response(openStatus===200?new Uint8Array(400):'',{status:openStatus});
   return new Response(JSON.stringify({candidates:[{content:{parts:[{inlineData:{data:btoa('a'.repeat(400))}}]}}]}),{status:geminiStatus});
  }});
 vm.runInContext(stripTypeScriptTypes(source.replace(/^import .*;\s*$/gm,'')),context);
 return {calls,request:(lang='pt-BR',voiceVersion=undefined)=>handler(new Request('https://example.test',{method:'POST',headers:{Origin:'https://matchapp.tv','Content-Type':'application/json'},body:JSON.stringify({text:'Olá, sou o Jonas.',lang,voice:'female',voiceVersion})}))};
}
test('OpenAI always uses Cedar and refuses client voice overrides',async()=>{
 const s=server(),r=await s.request();assert.equal(r.status,200);
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].body.voice,'cedar');
 assert.match(s.calls[0].body.instructions,/pt-BR/);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('Access-Control-Expose-Headers'),'X-Jonas-Voice,X-Jonas-Voice-Backend');
});
test('Cedar receives distinct spoken locales for Traditional Chinese, Simplified Chinese and Korean',async()=>{
 for(const [lang,locale] of [['zh-TW','zh-TW'],['zh-HK','zh-TW'],['zh-Hant','zh-TW'],['zh-Hans-HK','zh-CN'],['ko-KR','ko-KR']]){
  const s=server(),r=await s.request(lang);assert.equal(r.status,200);
  assert.ok(s.calls[0].body.instructions.includes('('+locale+')'),lang);
 }
});
test('Gemini male Charon is only used after OpenAI fails, with truthful identity metadata',async()=>{
 const s=server(503),r=await s.request();assert.equal(r.status,200);
 assert.equal(s.calls.length,2);assert.equal(s.calls[1].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Charon');
 assert.match(s.calls[1].body.contents[0].parts[0].text,/pt-BR/);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-charon');
 assert.equal(r.headers.get('Content-Type'),'audio/wav');
});
test('failure of all approved voice paths produces text-only recovery',async()=>{
 const s=server(503,503),r=await s.request();assert.equal(r.status,503);
 assert.equal(s.calls.length,3);assert.equal(r.headers.get('X-Jonas-Voice'),null);
});

test('modern OpenAI fallback keeps Cedar voice and private, verbatim output after both regular providers fail',async()=>{
 const s=server(503,503,200),r=await s.request();
 assert.equal(r.status,200);assert.equal(s.calls.length,3);
 const modern=s.calls[2].body;
 assert.equal(modern.model,'gpt-audio-1.5');
 assert.equal(modern.audio.voice,'cedar');
 assert.equal(modern.store,false);
 assert.equal(modern.modalities[1],'audio');
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('Content-Type'),'audio/mpeg');
});

test('modern migration canary uses gpt-audio-1.5 first and retains Cedar identity',async()=>{
 const s=server(200,200,200),r=await s.request('en',3);
 assert.equal(r.status,200);
 assert.equal(s.calls.length,1);
 assert.equal(s.calls[0].body.model,'gpt-audio-1.5');
 assert.equal(s.calls[0].body.audio.voice,'cedar');
 assert.equal(s.calls[0].body.store,false);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('X-Jonas-Voice-Backend'),'openai-modern');
});
test('failed modern migration canary still falls back to working legacy Cedar',async()=>{
 const s=server(200,200,503),r=await s.request('en',3);
 assert.equal(r.status,200);
 assert.equal(s.calls.length,2);
 assert.equal(s.calls[1].body.model,'gpt-4o-mini-tts');
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
});

test('all Jonas voice providers stay locked to calm adult male delivery',async()=>{
 const s=server(),r=await s.request();
 assert.equal(r.status,200);
 assert.equal(s.calls[0].body.voice,'cedar');
 assert.match(s.calls[0].body.instructions,/male mid-low baritone/);
 assert.match(s.calls[0].body.instructions,/calm/);
 const gemini=server(503),fallback=await gemini.request();
 assert.equal(fallback.status,200);
 assert.match(gemini.calls[1].body.contents[0].parts[0].text,/calm/);
 assert.equal(gemini.calls[1].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Charon');
 const modern=server(503,503,200),modernResponse=await modern.request();
 assert.equal(modernResponse.status,200);
 assert.equal(modern.calls[2].body.audio.voice,'cedar');
 assert.match(modern.calls[2].body.messages[0].content,/calm/);
});
