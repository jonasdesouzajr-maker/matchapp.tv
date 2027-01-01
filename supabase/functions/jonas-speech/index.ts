import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { adultLanguageTag } from "../_shared/adult-language.mjs";
import { createClient } from "npm:@supabase/supabase-js@2.105.0";
const PROJECT = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = createClient(PROJECT,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const ALLOWED = new Set(["https://matchapp.tv","https://www.matchapp.tv"]);
// Fixed project voice policy: ALWAYS MALE AND CALM, including provider fallbacks.
const JONAS_VOICE_STYLE="a gentle, warm, unmistakably adult male mid-low baritone, calm and soft-spoken, measured and reassuring, with steady unhurried pacing; never feminine, shrill, excited, or shouty";
const languages = new Set(["en","pt-BR","es","fr","de","it","tr","ru","ar","hi","id","ja","ko","zh","zh-TW"]);
const localeMap:Record<string,string>={"en":"en-US","pt-BR":"pt-BR","es":"es-ES","fr":"fr-FR","de":"de-DE","it":"it-IT","tr":"tr-TR","ru":"ru-RU","ar":"ar-SA","hi":"hi-IN","id":"id-ID","ja":"ja-JP","ko":"ko-KR","zh":"zh-CN","zh-TW":"zh-TW"};
const result=(body:unknown,status:number,origin:string)=>Response.json(body,{status,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type,authorization,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"}});
async function fingerprint(value:string){
 const secret=SERVICE.slice(-40);
 const raw=new TextEncoder().encode(secret+":"+value);
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw))).map(b=>b.toString(16).padStart(2,"0")).join("");
}
// Keep the existing buffered contract for older clients. New clients can play
// Cedar's 24 kHz signed little-endian PCM as it arrives, before synthesis ends.
// One bounded modern-voice request. The returned transcript must match the
// supplied text before accepting generated audio.
async function synthModernOpenAI(openai:string,text:string,locale:string):Promise<{audio:Uint8Array,provider:string,mime:string}|null>{
  try{
   const response=await fetch("https://api.openai.com/v1/chat/completions",{
    method:"POST",signal:AbortSignal.timeout(18000),
    headers:{"Authorization":"Bearer "+openai,"Content-Type":"application/json"},
    body:JSON.stringify({
     model:"gpt-audio-1.5",store:false,modalities:["text","audio"],
     audio:{voice:"cedar",format:"mp3"},
     messages:[
      {role:"system",content:"You are a strict text-to-speech renderer, never a conversational assistant. Generate speech ONLY from the exact text supplied in the user message, in "+locale+". Do not speak or describe instructions, your voice, style, or stage directions. Do not add, omit, translate, paraphrase, or answer. Your spoken transcript must match the user message exactly. Produce a calm male Cedar voice: "+JONAS_VOICE_STYLE+"."},
      {role:"user",content:text}
     ]
    })
   });
   if(response.ok){
    const data=await response.json();
    const spoken=data?.choices?.[0]?.message?.audio;
    const normalized=(value:string)=>value.normalize("NFKC").toLocaleLowerCase().replace(/[\p{P}\p{S}\s]/gu,"");
    if(typeof spoken?.transcript==="string"&&normalized(spoken.transcript)===normalized(text)&&
       typeof spoken?.data==="string"&&spoken.data.length<5_400_000){
     const raw=atob(spoken.data);
     if(raw.length>100&&raw.length<4_000_000){
      const bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      return {audio:bytes,provider:"openai-modern",mime:"audio/mpeg"};
     }
    }else {
     // Only log the fixed public canary phrase; never log a real user's text.
     if(text==="Hello from Jonas.")console.error("[jonas-speech] Public canary transcript",String(spoken?.transcript||"").slice(0,120));
     console.error("[jonas-speech] Modern voice rejected",typeof spoken?.data==="string"?"transcript_mismatch_or_invalid_audio":"audio_missing");
    }
   }else console.error("[jonas-speech] Modern OpenAI HTTP",response.status);
  }catch(error){console.error("[jonas-speech] Modern OpenAI unavailable",String(error).slice(0,80));}
 return null;
}
async function synth(text:string,locale:string,stream=false,allowElevenLabs=false,preferModern=false):Promise<{audio:Uint8Array|ReadableStream<Uint8Array>,provider:string,mime:string}|null>{
 const openai=Deno.env.get("OPENAI_API_KEY")?.trim();
 if(openai&&preferModern){const modern=await synthModernOpenAI(openai,text,locale);if(modern)return modern;}
 if(openai){
  try{
   const resp=await fetch("https://api.openai.com/v1/audio/speech",{
    method:"POST",headers:{"Authorization":"Bearer "+openai,"Content-Type":"application/json"},
    signal:AbortSignal.timeout(18000),
    body:JSON.stringify({
     model:"gpt-4o-mini-tts",voice:"cedar",response_format:stream?"pcm":"mp3",speed:1,
     input:text,
     instructions:"Speak ONLY the supplied text in its original language ("+locale+"). Use "+JONAS_VOICE_STYLE+". The voice represents Jonas, the adult entertainment concierge. Speak clearly and naturally, never robotically. Never change the meaning, add speech or switch language."
    })
   });
   if(resp.ok){
    if(stream&&resp.body){
     const reader=resp.body.getReader();
     // Validate the start before committing headers, so empty/error responses
     // still reach the approved Charon fallback. Never buffer the full reply.
     const first=await reader.read();
     if(!first.done&&first.value.length){
      let size=first.value.length;
      const audio=new ReadableStream<Uint8Array>({
       start(controller){controller.enqueue(first.value)},
       async pull(controller){
        try{
         const next=await reader.read();
         if(next.done){controller.close();return}
         size+=next.value.length;
         if(size>=4_000_000)throw new Error("invalid_audio");
         controller.enqueue(next.value);
        }catch(error){await reader.cancel().catch(()=>{});controller.error(error)}
       },
       cancel(reason){return reader.cancel(reason)}
      });
      return {audio,provider:"openai",mime:"audio/pcm;rate=24000"};
     }
    }else{const data=new Uint8Array(await resp.arrayBuffer());if(data.length>100&&data.length<4_000_000)return {audio:data,provider:"openai",mime:"audio/mpeg"};}
   }
   else console.error("[jonas-speech] OpenAI HTTP",resp.status);
  }catch(error){console.error("[jonas-speech] OpenAI unavailable",String(error).slice(0,80));}
 }
 // ElevenLabs is an opt-in, server-side fallback: never expose its key to browsers.
 // MP3 is returned as buffered audio, including to clients that requested PCM.
 // Those clients already decode non-PCM responses using WebAudio.
 const elevenKey=Deno.env.get("ELEVENLABS_API_KEY")?.trim();
 // George is an established male premade voice; never accept an unverified custom/female override.
 const elevenVoice="JBFqnCBsd6RMkjVDRZzb";
 if(elevenKey&&allowElevenLabs){
  try{
   const response=await fetch("https://api.elevenlabs.io/v1/text-to-speech/"+encodeURIComponent(elevenVoice)+"?output_format=mp3_44100_128",{
    method:"POST",signal:AbortSignal.timeout(9000),
    headers:{"xi-api-key":elevenKey,"Content-Type":"application/json"},
    body:JSON.stringify({text,model_id:"eleven_flash_v2_5",voice_settings:{stability:0.70,similarity_boost:0.75,speed:0.92}})
   });
   if(response.ok){
    const data=new Uint8Array(await response.arrayBuffer());
    if(data.length>100&&data.length<4_000_000)return {audio:data,provider:"elevenlabs",mime:"audio/mpeg"};
   }else console.error("[jonas-speech] ElevenLabs HTTP",response.status);
  }catch(error){console.error("[jonas-speech] ElevenLabs unavailable",String(error).slice(0,90));}
 }
 const google=Deno.env.get("GEMINI_API_KEY")?.trim()||Deno.env.get("GEMINI_FREE_API_KEY")?.trim();
 if(google){
  try{
   const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent",{
    method:"POST",signal:AbortSignal.timeout(18000),
    headers:{"x-goog-api-key":google,"Content-Type":"application/json"},
    body:JSON.stringify({
     contents:[{parts:[{text:"Speak verbatim in "+locale+" using "+JONAS_VOICE_STYLE+". Do not add, omit or translate words.\\n"+text}]}],
     generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:"Charon"}}}}
    })
   });
   if(response.ok){
    const data=await response.json();
    const payload=data?.candidates?.[0]?.content?.parts?.find((p:any)=>p.inlineData?.data)?.inlineData;
    if(payload?.data&&typeof payload.data==="string"&&payload.data.length<5_000_000){
     const raw=atob(payload.data);
     const pcm=new Uint8Array(raw.length);
     for(let i=0;i<raw.length;i++)pcm[i]=raw.charCodeAt(i);
     if(pcm.length>200&&pcm.length<4_000_000){
      const wav=new Uint8Array(44+pcm.length),dv=new DataView(wav.buffer);
      const ascii=(off:number,value:string)=>{for(let i=0;i<value.length;i++)wav[off+i]=value.charCodeAt(i)};
      ascii(0,"RIFF");dv.setUint32(4,36+pcm.length,true);ascii(8,"WAVE");ascii(12,"fmt ");
      dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
      dv.setUint32(24,24000,true);dv.setUint32(28,48000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);
      ascii(36,"data");dv.setUint32(40,pcm.length,true);wav.set(pcm,44);
      return {audio:wav,provider:"gemini",mime:"audio/wav"};
     }
    }
   } else console.error("[jonas-speech] Gemini TTS HTTP",response.status);
  }catch(error){console.error("[jonas-speech] Gemini TTS unavailable",String(error).slice(0,90));}
 }
 // Modern OpenAI is tried at the end when normal providers fail.
 if(openai&&!preferModern){const modern=await synthModernOpenAI(openai,text,locale);if(modern)return modern;}
 // Never substitute an unverified voice provider; fail closed. 
 return null;
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":ALLOWED.has(origin)?origin:"https://matchapp.tv","Access-Control-Allow-Headers":"content-type,authorization,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"};
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!ALLOWED.has(origin))return result({error:"origin_denied"},403,"https://matchapp.tv");
 if(req.method!=="POST")return result({error:"method_not_allowed"},405,origin);
 if(!PROJECT||!SERVICE)return result({error:"service_not_ready"},503,origin);
 let body:any;
 try{if(Number(req.headers.get("content-length")||0)>3500)return result({error:"too_long"},413,origin);body=await req.json();}catch{return result({error:"invalid_json"},400,origin)}
 const text=typeof body?.text==="string"?body.text.trim():"";
 const requestedLanguage=adultLanguageTag(body?.lang);
 const language=languages.has(requestedLanguage)?requestedLanguage:"en";
 if(!text||text.length>650||/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text))return result({error:"invalid_text"},400,origin);
 const bearer=String(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
 let userId="";
 // A project key identifies the app, never a signed-in user. Keep the guest quota
 // and skip the user lookup for public project keys. Only Auth can verify a user.
 const projectKey=bearer===Deno.env.get("SUPABASE_ANON_KEY")||bearer.startsWith("sb_publishable_");
 // The gateway can forward a different anonymous JWT. Decoding is only
 // a negative filter. A user bucket still requires a verified Auth response.
 let mayBeUser=false;
 if(bearer&&bearer.length<4096&&!projectKey){
  const parts=bearer.split(".");
  if(parts.length===3){
   try{
    const payload=parts[1].replace(/-/g,"+").replace(/_/g,"/");
    const claims=JSON.parse(atob(payload));
    mayBeUser=claims?.role!=="anon"&&typeof claims?.sub==="string"&&claims.sub.length>0;
   }catch{ /* malformed tokens remain on the guest quota */ }
  }
 }
 if(mayBeUser){
  try{const {data}=await admin.auth.getUser(bearer);userId=data.user?.id||"";}catch{}
 }
 // Server-enforced cost caps, including anonymous requests. No browser flag
 // or client-issued credit claim can raise these limits.
 const trustedIp=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")||"unknown").split(",").slice(-1)[0].trim().slice(0,120);
 const bucket=await fingerprint(userId?"user:"+userId:"guest:"+trustedIp);
 const {data:allowed,error:limitError}=await admin.rpc("jonas_speech_reserve",{p_bucket:bucket,p_limit:userId?35:12,p_global_limit:700});
 if(limitError||allowed!==true)return result({error:"speech_limit_reached"},429,origin);
 const speech=await synth(text,localeMap[language],body?.stream===true,body?.voiceVersion===2,body?.voiceVersion===3);
 if(!speech)return result({error:"speech_provider_unavailable"},503,origin);
 return new Response(speech.audio,{status:200,headers:{...headers,"Content-Type":speech.mime,"X-Jonas-Voice":(speech.provider==="openai"||speech.provider==="openai-modern")?"male-cedar":speech.provider==="elevenlabs"?"male-elevenlabs":"male-charon","X-Jonas-Voice-Backend":speech.provider,"Access-Control-Expose-Headers":"X-Jonas-Voice,X-Jonas-Voice-Backend","Cache-Control":"private,no-store",...(speech.audio instanceof Uint8Array?{"Content-Length":String(speech.audio.length)}:{})}});
});
