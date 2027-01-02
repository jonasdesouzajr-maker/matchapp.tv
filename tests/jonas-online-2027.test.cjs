'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const code=stripTypeScriptTypes(fs.readFileSync('supabase/functions/gemini-proxy/openai-primary.ts','utf8')).replace(/\bexport /g,'');
function boot({available=true,complete=true,blocked=false,noCitations=false,sources=[]}={}){
 let used=0,req=[];
 const service=vm.createContext({Response,Request,URL,AbortController,setTimeout,clearTimeout,
  Deno:{env:{get:()=>''}},console:{info(){},warn(){}},
  fetch:async(url,init)=>{
   assert.equal(url,'https://api.openai.com/v1/responses');
   const payload=JSON.parse(init.body);req.push(payload);
   const answer=payload.text.format.name==='matchapp_rank_candidates'?{ids:['known','forged']}:
     payload.text.format.name==='matchapp_match_proposals'?{results:[]}:{answer:'Verified.',results:[]};
   return Response.json({status:'completed',output:[
    {type:'web_search_call',status:complete?'completed':'failed',action:{type:'search',sources}},
    {type:'message',content:[{type:'output_text',text:JSON.stringify(answer),annotations:noCitations?[]:[
      {type:'url_citation',url:'https://publisher.example/item'},
      {type:'url_citation',url:'javascript:alert(1)'},
      {type:'url_citation',url:'https://user:pass@invalid.example/private'}
    ]}]}]});
  }});
 vm.runInContext(code+';this.invoke=callOpenAIPrimary',service);
 return {req,used:()=>used,ask:(mode='discover',country='BR')=>service.invoke({req:new Request('https://matchapp.tv'),
   mode,key:'test-only',prompt:'Compare editions',country,webLookup:true,allowedCandidateIds:['known'],
   system:'You are Jonas.',reserve:async()=>{used++;return available;},cors:()=>({}),blockXXX:()=>blocked,explicitXXX:()=>false})};
}
test('Adult search requires current public evidence and gives safe sources for shopping and books',async()=>{
 const h=boot(),reply=await(await h.ask()).json(),body=h.req[0];
 assert.equal(body.model,'gpt-6.3-astra');assert.equal(body.store,false);assert.equal(body.tools[0].type,'web_search');
 assert.equal(body.tools[0].external_web_access,true);assert.equal(body.tool_choice,'required');
 assert.equal(body.max_tool_calls,1);assert.equal(body.tools[0].user_location.country,'BR');
 assert.match(body.instructions,/ISBN/);assert.match(body.instructions,/warranty/);assert.match(body.instructions,/You are Jonas/);
 assert.equal(h.used(),1);assert.equal(reply._webSearched,true);
 assert.equal(JSON.parse(reply.candidates[0].content.parts[0].text).answer,'Verified.\nhttps://publisher.example/item');
});
test('Missing web completion or refused reservation never masquerades as an online result',async()=>{
 const off=boot({complete:false});assert.equal(await off.ask(),null);
 const capped=boot({available:false});assert.equal(await capped.ask(),null);assert.equal(capped.req.length,0);
 const denied=boot({blocked:true});const res=await denied.ask('discover','bogus');
 assert.equal(denied.req[0].tools[0].user_location,undefined);
 assert.equal(res,null);
 assert.equal(await boot({noCitations:true}).ask(),null);
 assert.equal(await boot({noCitations:true,sources:[{type:'url',url:'http://invalid.example/'}]}).ask(),null);
});
test('safe tool sources survive strict-format messages without annotations and empty proposals fail over',async()=>{
 const h=boot({noCitations:true,sources:[{type:'url',url:'https://publisher.example/edition'}]});
 const response=await(await h.ask()).json();
 assert.equal(h.req[0].text.format.strict,true);
 assert.deepEqual(h.req[0].include,['web_search_call.action.sources']);
 assert.equal(JSON.parse(response.candidates[0].content.parts[0].text).answer,'Verified.\nhttps://publisher.example/edition');
 assert.equal(await h.ask('match_proposals'),null);
});
test('A ranked source list is never forwarded to search and cannot gain invented IDs',async()=>{
 const h=boot(),data=await(await h.ask('rank_candidates')).json();
 assert.equal(h.req[0].tools,undefined);assert.equal(data._webSearched,false);
 assert.deepEqual(JSON.parse(data.candidates[0].content.parts[0].text).ids,['known']);
});
