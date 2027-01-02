'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const {runInNewContext} = require('node:vm');

const source = readFileSync(require.resolve('../supabase/functions/catalog-vibe-lab/index.ts'), 'utf8');
const code = stripTypeScriptTypes(source.replace(/^import .* from "npm:jose@[^"]+";/, ''));
const repository = 'jonasdesouzajr-maker/matchapp.tv';
const ref = 'refs/heads/main';
const claims = {repository, repository_id:'1335327466', ref, event_name:'workflow_dispatch',
  workflow_ref:repository + '/.github/workflows/catalog-vibe-lab.yml@' + ref};

async function invoke({method='POST', token=true, identity=claims, key='fixture', replies=[], script=code}={}) {
  let handler;
  const calls = [], warnings = [];
  runInNewContext(script, {
    URL, Response, AbortSignal, setTimeout:fn=>fn(),
    console:{warn:message=>warnings.push(message)},
    createRemoteJWKSet:()=>({}),
    jwtVerify:async (_, keys, options)=>{
      assert.equal(options.issuer, 'https://token.actions.githubusercontent.com');
      assert.equal(options.audience, 'matchapp-catalog-vibe-lab');
      assert.deepEqual([...options.algorithms], ['RS256']);
      return {payload:identity};
    },
    Deno:{serve:fn=>{handler=fn}, env:{get:name=>name==='NVIDIA_API_KEY'?key:undefined}},
    fetch:async (url, options)=>{
      const body = JSON.parse(options.body);
      calls.push({url,body,redirect:options.redirect});
      if(calls.length>3) throw Error('unexpected request');
      const reply = replies[calls.length-1];
      if(reply instanceof Error) throw reply;
      if(reply) return reply;
      return Response.json({data:body.input.map((_,index)=>({index,embedding:[1,index]})).reverse()});
    }
  });
  const req = new Request('https://lab.invalid/', {method,headers:token?{authorization:'Bearer fixture'}:{}});
  const res = await handler(req);
  return {status:res.status, report:await res.json(), calls, warnings};
}

test('private handler rejects unauthorized inputs before reaching a provider',async ()=>{
  for(const [options, status] of [
    [{method:'GET'},405], [{token:false},403], [{identity:{...claims,event_name:'pull_request'}},403],
    [{identity:{...claims,repository_id:'different'}},403], [{identity:{...claims,workflow_ref:'other'}},403],
    [{key:''},503]
  ]) {
    const r=await invoke(options);
    assert.equal(r.status,status);
    assert.equal(r.calls.length,0);
  }
});

test('only two fixed batches go to NVIDIA and unordered vectors map back by index',async ()=>{
  const {status,report,calls}=await invoke();
  assert.equal(status,200);
  assert.equal(report.retried,false);
  assert.equal(report.model,'nvidia/nemotron-3.5-embed-1b');
  assert.deepEqual(calls.map(c=>[c.body.input_type,c.body.input.length]),[['passage',7],['query',4]]);
  for (const {url,body,redirect} of calls) {
    assert.equal(url,'https://integrate.api.nvidia.com/v1/embeddings');
    assert.equal(redirect,'error');
    assert.equal(body.model,'nvidia/nemotron-3.5-embed-1b');
    assert.deepEqual(Object.keys(body).sort(),['input','input_type','model']);
    assert.ok(body.input.every(text=>typeof text==='string' && text.length>0));
  }
  assert.equal(report.briefs[0].results[0].en,'The Playlist');
  assert.equal(report.briefs[0].results[0].ptBR,'Girls from Ipanema / Coisa Mais Linda');
});

test('only one transient retry is shared across both batches',async ()=>{
  const temporary=()=>new Response('',{status:503});
  const recovered=await invoke({replies:[temporary()]});
  assert.equal(recovered.status,200);
  assert.equal(recovered.report.retried,true);
  assert.equal(recovered.calls.length,3);
  assert.deepEqual(recovered.calls[0],recovered.calls[1]);
  const failed=await invoke({replies:[temporary(),null,temporary()]});
  assert.equal(failed.status,502);
  assert.equal(failed.calls.length,3);
  assert.match(failed.report.error,/^query: NVIDIA HTTP 503 .*retry used/);
});

test('provider rejections are visible without disclosing upstream data or retrying',async ()=>{
  for (const status of [400,401,403,404,429,503]) {
    const reply=new Response('private text input_type',{status,headers:status===503?{'retry-after':'60'}:{}});
    const r=await invoke({replies:[reply]});
    assert.equal(r.status,502);
    assert.equal(r.calls.length,1);
    assert.equal(r.report.error,'passage: NVIDIA HTTP '+status+' (input type)');
    assert.deepEqual(r.warnings,[r.report.error]);
  }
});

test('degraded or retired models trigger a fresh comparison without mixing vectors',async ()=>{
  for (const [status,body,reason] of [[400,'private id: DEGRADED function cannot be invoked','service degraded'],[410,'private text','model retired']]) {
    const issue=()=>new Response(body,{status});
    const r=await invoke({replies:[issue()]});
    assert.equal(r.status,200);
    assert.equal(r.report.model,'nvidia/nemotron-3.5-embed-8b');
    assert.equal(r.report.retried,true);
    assert.deepEqual([...r.report.outages],['nvidia/nemotron-3.5-embed-1b passage: NVIDIA HTTP '+status+' ('+reason+')']);
    assert.deepEqual(r.calls.map(c=>c.body.model),['nvidia/nemotron-3.5-embed-1b',r.report.model,r.report.model]);
    assert.deepEqual(r.calls.map(c=>c.body.input_type),['passage','passage','query']);
    assert.deepEqual(r.calls[0].body.input,r.calls[1].body.input);
    const failed=await invoke({replies:[issue(),issue()]});
    assert.equal(failed.calls.length,2);
    assert.ok(failed.report.model.includes('TF-IDF'));
    assert.equal(failed.report.outages.length,2);
    assert.doesNotMatch(JSON.stringify([failed.report,failed.warnings]),/private/);
    const query=await invoke({replies:[null,issue()]});
    assert.equal(query.calls.length,2);
    assert.match(query.report.outages[0],/query: NVIDIA HTTP/);
    assert.equal(query.report.model,failed.report.model);
    assert.equal(JSON.stringify(query.report.briefs),JSON.stringify(failed.report.briefs));
  }
});

test('outages run an independent text comparison of the original bilingual briefs',async ()=>{
  const degraded=()=>new Response('DEGRADED function cannot be invoked',{status:400});
  const r=await invoke({replies:[degraded(),degraded()]});
  assert.equal(r.status,200);
  assert.equal(r.report.works,7);
  assert.equal(r.report.localizedNotes,true);
  assert.match(r.report.model,/NVIDIA unavailable/);
  assert.equal(r.report.briefs.flatMap(b=>b.results).length,5);
  assert.ok(r.report.briefs.flatMap(b=>b.results).every(b=>b.bothExpected));
});

test('the baseline rejects a wrong target and cannot resolve empty evidence by catalog order',async ()=>{
  const degraded=()=>new Response('DEGRADED function cannot be invoked',{status:400});
  const wrong=code.replace('screen:"The Playlist"','screen:"Unrelated film"');
  const empty=code.replace(/Take me inside[^"]+/, 'Unrelated vocabulary');
  for(const script of [wrong,empty]) {
    assert.notEqual(script,code);
    const r=await invoke({replies:[degraded(),degraded()],script});
    assert.equal(r.status,502);
    assert.match(r.report.error,/Local comparison missed target|No unique local match|Invalid norm/);
  }
});

test('transient retries and a model change share one budget',async ()=>{
  const degraded=()=>new Response('DEGRADED function cannot be invoked',{status:400});
  const transient=()=>new Response('',{status:503});
  for(const replies of [[transient(),degraded()],[degraded(),transient()]]) {
    const r=await invoke({replies});
    assert.equal(r.status,replies[0].status===503?200:502);
    assert.equal(r.calls.length,2);
  }
});

test('transport and malformed or incompatible vectors cannot produce a false pass',async ()=>{
  for (const reply of [Error('private text'),new Response('private text'),Response.json({data:[]}),
    ...[[0,0],[1,2,3]].map(embedding=>Response.json({data:[0,1,2,3].map(index=>({index,embedding}))}))]) {
    const r=await invoke({replies:[null,reply]});
    assert.equal(r.status,502);
    assert.equal(r.calls.length,2);
    assert.doesNotMatch(JSON.stringify([r.warnings,r.report]),/private text/);
  }
});
