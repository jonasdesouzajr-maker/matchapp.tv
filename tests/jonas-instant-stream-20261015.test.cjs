'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const {adultLanguageTag}=require('../supabase/functions/_shared/adult-language.mjs');
function service(upstream,allowed=true){
 let handler,reservations=0;const calls=[];
 const ctx={adultLanguageTag,Response,Request,ReadableStream,AbortSignal,TextEncoder,Uint8Array,DataView,atob,btoa,crypto:require('node:crypto').webcrypto,console:{error(){}},
  createClient:()=>({rpc:async()=>{reservations++;return{data:allowed,error:null}}}),
  Deno:{env:{get:key=>({SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-only',OPENAI_2027_API_KEY:'test-openai',GEMINI_API_KEY:'test-gemini'})[key]},serve:fn=>handler=fn},
  fetch:async(url,opts)=>{calls.push(JSON.parse(opts.body));return upstream(url)}};
 vm.runInNewContext(stripTypeScriptTypes(read('supabase/functions/jonas-speech/index.ts').replace(/^import .*;\s*$/gm,'')),ctx);
 return{calls,reservations:()=>reservations,request:(options={})=>handler(new Request('https://example.test',{method:'POST',headers:{Origin:'https://matchapp.tv','Content-Type':'application/json'},body:JSON.stringify({text:'A verified answer.',lang:'en',stream:true,...options})}))};
}
const greeting=JSON.parse(read('jonas/greetings/manifest.json')).clips.en;
const mp3=fs.readFileSync(path.join(root,'jonas/greetings',greeting.file));
const audioJson=JSON.stringify({choices:[{message:{audio:{transcript:greeting.text,data:mp3.toString('base64')}}}]});
test('stream clients get verified Cedar MP3 only after the complete provider JSON, with one reservation',{timeout:5000},async()=>{
 let closed=false;
 const s=service(()=>new Response(new ReadableStream({async start(c){
  const bytes=new TextEncoder().encode(audioJson);
  c.enqueue(bytes.subarray(0,4800));
  await new Promise(resolve=>setImmediate(resolve));
  c.enqueue(bytes.subarray(4800));c.close();closed=true;
 }})));
 const response=await s.request({text:greeting.text});
 assert.equal(closed,true);assert.equal(response.status,200);
 assert.equal(response.headers.get('X-Jonas-Voice'),'male-cedar');
 assert.equal(response.headers.get('X-Jonas-Voice-Backend'),'openai-modern');
 assert.equal(response.headers.get('Content-Type'),'audio/mpeg');
 assert.equal(response.headers.get('Content-Length'),String(mp3.length));
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),mp3);
 assert.deepEqual(s.calls[0].audio,{voice:'cedar',format:'mp3'});
 assert.equal(s.calls.length,1);assert.equal(s.reservations(),1);
});
test('a streaming client can cancel buffered Cedar playback without a second request or reservation',{timeout:5000},async()=>{
 const s=service(()=>new Response(audioJson)),response=await s.request({text:greeting.text});
 assert.equal(response.headers.get('Content-Type'),'audio/mpeg');
 const reader=response.body.getReader();await reader.cancel();
 assert.equal((await reader.read()).done,true);
 assert.equal(s.calls.length,1);assert.equal(s.reservations(),1);
});
test('streaming retains the speech cap and never calls a provider when allowance is denied',async()=>{
 const s=service(()=>{throw Error('must not call')},false),r=await s.request();assert.equal(r.status,429);assert.equal(s.calls.length,0);
});
test('streaming falls back to truthful Charon WAV if Cedar fails before audio',async()=>{
 const s=service(url=>url.includes('openai')?new Response('',{status:503}):new Response(JSON.stringify({candidates:[{content:{parts:[{inlineData:{data:btoa('a'.repeat(400))}}]}}]})));
 const r=await s.request();assert.equal(r.headers.get('X-Jonas-Voice'),'male-charon');assert.equal(r.headers.get('Content-Type'),'audio/wav');assert.equal(s.calls.length,2);
 const wav=Buffer.from(await r.arrayBuffer());
 assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');
 assert.equal(wav.readUInt32LE(24),24000);assert.equal(wav.readUInt32LE(40),400);
});
test('every supported greeting is a small verified Cedar recording with exact integrity',()=>{
 const m=JSON.parse(read('jonas/greetings/manifest.json')),crypto=require('node:crypto');assert.equal(Object.keys(m.clips).length,14);
 for(const clip of Object.values(m.clips)){
  const bytes=fs.readFileSync(path.join(root,'jonas/greetings',clip.file));assert.ok(bytes.length>100&&bytes.length<200000);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),clip.sha256);assert.equal(clip.voice,'cedar');assert.equal(clip.provider,'openai');
 }
});
