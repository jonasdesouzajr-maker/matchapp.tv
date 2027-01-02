'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const source=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/jonas-speech/index.ts'),'utf8');
const {adultLanguageTag}=require('../supabase/functions/_shared/adult-language.mjs');
function server(modernStatus=200,geminiStatus=200,elevenStatus=503,transcript='Olá, sou o Jonas.'){
 const calls=[];let handler;
 const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-service-role',OPENAI_2027_API_KEY:'test-openai',GEMINI_API_KEY:'test-gemini',ELEVENLABS_API_KEY:'test-eleven'};
 const context=vm.createContext({adultLanguageTag,Response,Request,AbortSignal,TextEncoder,Uint8Array,DataView,atob,btoa,crypto:require('node:crypto').webcrypto,console:{error(){}},
  createClient:()=>({rpc:async()=>({data:true,error:null})}),
  Deno:{env:{get:name=>env[name]},serve:fn=>handler=fn},
  fetch:async(url,options)=>{
   calls.push({url,body:JSON.parse(options.body)});
   if(url.endsWith('/v1/chat/completions'))return new Response(modernStatus===200?JSON.stringify({choices:[{message:{audio:{data:btoa('a'.repeat(400)),transcript}}}]}):'',{status:modernStatus});
   if(new URL(url).origin==='https://api.elevenlabs.io')return new Response(elevenStatus===200?new Uint8Array(400):'',{status:elevenStatus});
   if(new URL(url).origin!=='https://generativelanguage.googleapis.com')throw Error('unexpected voice endpoint');
   return new Response(JSON.stringify({candidates:[{content:{parts:[{inlineData:{data:btoa('a'.repeat(400))}}]}}]}),{status:geminiStatus});
  }});
 vm.runInContext(stripTypeScriptTypes(source.replace(/^import .*;\s*$/gm,'')),context);
 return {calls,request:(lang='pt-BR',voiceVersion=undefined)=>handler(new Request('https://example.test',{method:'POST',headers:{Origin:'https://matchapp.tv','Content-Type':'application/json'},body:JSON.stringify({text:'Olá, sou o Jonas.',lang,voice:'female',voiceVersion})}))};
}
test('OpenAI always uses Cedar and refuses client voice overrides',async()=>{
 const s=server(),r=await s.request();assert.equal(r.status,200);
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].body.audio.voice,'cedar');
 assert.match(s.calls[0].body.messages[0].content,/pt-BR/);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('Access-Control-Expose-Headers'),'X-Jonas-Voice,X-Jonas-Voice-Backend');
});
test('Cedar receives distinct spoken locales for Traditional Chinese, Simplified Chinese and Korean',async()=>{
 for(const [lang,locale] of [['zh-TW','zh-TW'],['zh-HK','zh-TW'],['zh-Hant','zh-TW'],['zh-Hans-HK','zh-CN'],['ko-KR','ko-KR']]){
  const s=server(),r=await s.request(lang);assert.equal(r.status,200);
  assert.ok(s.calls[0].body.messages[0].content.includes('in '+locale+'.'),lang);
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
 assert.equal(s.calls.length,2);assert.equal(r.headers.get('X-Jonas-Voice'),null);
 assert.equal((await r.json()).error,'speech_provider_unavailable');
});

test('modern OpenAI is primary and keeps Cedar voice and private, verbatim output',async()=>{
 const s=server(),r=await s.request();
 assert.equal(r.status,200);assert.equal(s.calls.length,1);
 assert.equal(s.calls[0].url,'https://api.openai.com/v1/chat/completions');
 const modern=s.calls[0].body;
 assert.equal(modern.messages[1].content,'Olá, sou o Jonas.');
 assert.match(modern.messages[0].content,/calm/);
 assert.equal(modern.model,'gpt-audio-1.5');
 assert.equal(modern.audio.voice,'cedar');
 assert.equal(modern.store,false);
 assert.equal(modern.modalities[1],'audio');
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('Content-Type'),'audio/mpeg');
});

test('modern migration canary uses gpt-audio-1.5 first and retains Cedar identity',async()=>{
 const s=server(),r=await s.request('en',3);
 assert.equal(r.status,200);
 assert.equal(s.calls.length,1);
 assert.equal(s.calls[0].body.model,'gpt-audio-1.5');
 assert.equal(s.calls[0].body.audio.voice,'cedar');
 assert.equal(s.calls[0].body.store,false);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(r.headers.get('X-Jonas-Voice-Backend'),'openai-modern');
});
test('failed modern migration canary falls back to Charon without retrying retired speech',async()=>{
 const s=server(503),r=await s.request('en',3);
 assert.equal(r.status,200);
 assert.equal(s.calls.length,2);
 assert.equal(s.calls[1].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Charon');
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-charon');
 assert.equal(r.headers.get('X-Jonas-Voice-Backend'),'gemini');
});

test('all Jonas voice providers stay locked to calm adult male delivery',async()=>{
 const s=server(),r=await s.request();
 assert.equal(r.status,200);
 assert.equal(s.calls[0].body.audio.voice,'cedar');
 assert.match(s.calls[0].body.messages[0].content,/male mid-low baritone/);
 assert.match(s.calls[0].body.messages[0].content,/calm/);
 const gemini=server(503),fallback=await gemini.request();
 assert.equal(fallback.status,200);
 assert.match(gemini.calls[1].body.contents[0].parts[0].text,/calm/);
 assert.equal(gemini.calls[1].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Charon');
});
test('a different transcript is rejected even if the Cedar audio bytes are present',async()=>{
 const s=server(200,200,200,'Not the requested words.'),r=await s.request();
 assert.equal(s.calls.length,2);
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-charon');
 assert.equal(r.headers.get('Content-Type'),'audio/wav');
});
test('voice version 2 opts in to ElevenLabs only after Cedar fails, then falls back to Charon',async()=>{
 const s=server(503,200,200),r=await s.request('en',2);
 assert.equal(r.status,200);assert.equal(s.calls.length,2);
 assert.equal(s.calls[0].body.audio.voice,'cedar');
 assert.equal(s.calls[1].body.model_id,'eleven_flash_v2_5');
 assert.equal(r.headers.get('X-Jonas-Voice'),'male-elevenlabs');
 assert.equal(r.headers.get('Content-Type'),'audio/mpeg');
 const failed=server(503,200,503),fallback=await failed.request('en',2);
 assert.equal(failed.calls.length,3);
 assert.equal(failed.calls[1].body.model_id,'eleven_flash_v2_5');
 assert.equal(fallback.headers.get('X-Jonas-Voice'),'male-charon');
});
