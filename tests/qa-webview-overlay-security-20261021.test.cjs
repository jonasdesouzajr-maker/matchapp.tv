'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const source=fs.readFileSync(path.join(__dirname,'../tools/qa-webview-overlay-20261021.cjs'),'utf8');
const overlay=require('../tools/qa-webview-overlay-20261021.cjs');

function withCheckout(run){
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'matchapp-overlay-'));
 const checkout=path.join(parent,'checkout');fs.mkdirSync(checkout);
 try{return run(fs.realpathSync(checkout),parent);}
 finally{fs.rmSync(parent,{recursive:true,force:true});}
}
function treeEntry(file,mode='100644'){return `${mode} blob ${'a'.repeat(40)}\t${file}\0`;}
function definitions(filesystem,subprocess=require('node:child_process')){
 const module={exports:{}};
 vm.runInNewContext(source,{module,__dirname:path.join(__dirname,'../tools'),process:{env:{}},URL,Buffer,
  require(name){return name==='node:fs'?filesystem:name==='node:child_process'?subprocess:require(name);}});
 return module.exports;
}

test('QA overlay accepts only the exact credential-free MatchApp HTTPS origin',()=>{
 for(const url of ['https://matchapp.tv/','https://matchapp.tv:443/how-it-works.html#chapter-9','https://matchapp.tv/profile.html?tab=history'])assert.equal(overlay.isTrustedPage(url),true,url);
 for(const url of ['https://matchapp.tv.evil.example/','https://matchapp.tv@evil.example/','https://evil.example/?https://matchapp.tv','https://user:password@matchapp.tv/','https://matchapp.tv:444/','http://matchapp.tv/','https://www.matchapp.tv/','file:///index.html','/index.html','not a URL',null])assert.equal(overlay.isTrustedPage(url),false,String(url));
});

test('QA debugger can connect only to the fixed loopback ADB port and page path',()=>{
 for(const suffix of ['123','ABCD-0123_456'])assert.equal(overlay.localDebuggerUrl('ws://127.0.0.1:9223/devtools/page/'+suffix),'ws://127.0.0.1:9223/devtools/page/'+suffix);
 for(const url of ['ws://evil.example:9223/devtools/page/123','ws://127.0.0.1.evil.example:9223/devtools/page/123','ws://localhost:9223/devtools/page/123','ws://127.0.0.1:9222/devtools/page/123','wss://127.0.0.1:9223/devtools/page/123','ws://user:password@127.0.0.1:9223/devtools/page/123','ws://127.0.0.1:9223/devtools/page/123?redirect=evil','ws://127.0.0.1:9223/devtools/page/123#fragment','ws://127.0.0.1:9223/devtools/browser/123','ws://127.0.0.1:9223/devtools/page/%2fsecret','ws://127.0.0.1:9223/devtools/page/','not a URL'])assert.throws(()=>overlay.localDebuggerUrl(url),undefined,url);
});

test('QA inventory includes only committed regular files in known public web paths',()=>withCheckout(checkout=>{
 const calls=[];
 const publicFiles=['index.html','app.js','manifest.json','manifest-pt-br.json','release.json','.well-known/assetlinks.json','assets/original.avif','guides/index.html'];
 const excluded=['local-config.json','package.json','package-lock.json','vercel.json','chrome-launcher.js','docs/example.html','patches/private.js','reports/device.json','tools/private.js','tests/fixture.json','android-studio/config.json','private-voice/config.json','oauth/callback.html','callback.html','confirm.html','auth-confirmation.html','purchase.html','.env.json','assets/private.key','unreviewed/config.json','../outside.json'];
 const listing=[...publicFiles,...excluded].map(file=>treeEntry(file)).join('')+treeEntry('assets/alias.svg','120000')+treeEntry('assets/submodule','160000');
 const safe=definitions(fs,{execFileSync(command,args,options){
  calls.push({command,args,options});return args[2]==='rev-parse'?checkout+'\n':listing;
 }});
 assert.deepEqual([...safe.loadPublicAssets(checkout).keys()].sort(),publicFiles.map(file=>'/'+file).sort());
 assert.equal(calls.length,2);assert.ok(calls.every(call=>call.command==='git'&&call.args[0]==='-C'&&call.args[1]===checkout));
 assert.deepEqual(Array.from(calls[1].args),['-C',checkout,'ls-tree','--full-tree','-r','-z','HEAD']);
 assert.equal(calls[1].options.encoding,'utf8');
}));

test('QA pins the public Git snapshot and includes staged edits only by explicit choice',()=>withCheckout(checkout=>{
 const git=(...args)=>execFileSync('git',['-C',checkout,'-c','core.hooksPath=disabled-hooks','-c','user.name=QA','-c','user.email=qa@example.invalid',...args]);
 const file=path.join(checkout,'index.html');
 git('init','-q');
 fs.writeFileSync(file,'Committed');
 git('add','index.html');
 git('commit','--no-gpg-sign','-qm','Fixture');
 fs.writeFileSync(file,'Staged');
 fs.writeFileSync(path.join(checkout,'extra.js'),'STAGED ONLY');
 git('add','index.html','extra.js');
 const head=overlay.loadPublicAssets(checkout);
 const staged=overlay.loadPublicAssets(checkout,true);
 assert.equal(overlay.readPublicSnapshot(checkout,'/',staged).worktreeMatches,true);
 fs.writeFileSync(file,'PRIVATE EDIT');
 git('add','index.html');
 const committed=overlay.readPublicSnapshot(checkout,'/',head);
 assert.equal(committed.body.toString(),'Committed');
 assert.equal(committed.worktreeMatches,false);
 assert.equal(overlay.readPublicSnapshot(checkout,'/',staged).body.toString(),'Staged');
 assert.equal(overlay.readPublicSnapshot(checkout,'/extra.js',staged),null);
 const invalidBlob=definitions(fs,{execFileSync:()=>Buffer.from('Mismatched bytes')});
 assert.throws(()=>invalidBlob.readPublicSnapshot(checkout,'/',staged),/Unexpected QA blob/);
}));

test('QA inventory fails closed for a nested root or a checkout without a committed public home',()=>withCheckout((checkout,parent)=>{
 const nested=definitions(fs,{execFileSync(){return parent+'\n';}});
 assert.throws(()=>nested.loadPublicAssets(checkout),/Git checkout root/);
 const missing=definitions(fs,{execFileSync(command,args){return args[2]==='rev-parse'?checkout+'\n':treeEntry('reports/index.html');}});
 assert.throws(()=>missing.loadPublicAssets(checkout),/no committed public index/);
}));

test('QA overlay serves exact static bytes, directory indexes and supported media',()=>withCheckout(checkout=>{
 fs.writeFileSync(path.join(checkout,'index.html'),'<h1>Home</h1>');
 fs.mkdirSync(path.join(checkout,'guides'));fs.writeFileSync(path.join(checkout,'guides/index.html'),'<h1>Guide</h1>');
 fs.mkdirSync(path.join(checkout,'assets'));const bytes=Buffer.from([0,255,128,71]);fs.writeFileSync(path.join(checkout,'assets/original.avif'),bytes);
 const assets=new Set(['/index.html','/guides/index.html','/assets/original.avif']);
 for(const route of ['/','/index.html'])assert.equal(overlay.readLocalAsset(checkout,route,assets).body.toString(),'<h1>Home</h1>');
 for(const route of ['/guides','/guides/'])assert.equal(overlay.readLocalAsset(checkout,route,assets).body.toString(),'<h1>Guide</h1>');
 const art=overlay.readLocalAsset(checkout,'/assets/original.avif',assets);assert.equal(art.type,'image/avif');assert.deepEqual(art.body,bytes);
 assert.equal(overlay.readLocalAsset(checkout,'/unsupported.secret',assets),null);
}));

test('QA overlay rejects encoded traversal, Windows paths, private files and auth/payment callbacks before reading',()=>withCheckout(checkout=>{
 const readCalls=[];
 const safe=definitions({...fs,readFileSync(file){readCalls.push(file);throw Error('Private data must not be read');}});
 for(const route of ['/../private.json','/%2e%2e%2fprivate.json','/assets/..%2fprivate.json','/assets/%5c..%5cprivate.json','/assets/C%3a/private.json','/asset.json%00','/.env.json','/.git/config.json','/.github/workflows/config.json','/private-voice/config.json','/reports/device.json','/tools/private.js','/tests/fixture.json','/android-studio/config.json','/node_modules/package.json','/api/config.json','/oauth/callback.html','/callback.html','/confirm.html','/auth-confirmation.html','/purchase.html'])assert.equal(safe.readLocalAsset(checkout,route),null,route);
 assert.throws(()=>safe.readLocalAsset(checkout,'/%invalid'));
 assert.equal(readCalls.length,0);
}));

test('QA asset aliases cannot escape the checkout or expose an excluded directory',()=>withCheckout((checkout,parent)=>{
 const outside=path.join(parent,'outside');fs.mkdirSync(outside);fs.writeFileSync(path.join(outside,'secret.json'),'PRIVATE');
 const assets=new Set(['/assets/secret.json','/covers/private.json']);
 fs.symlinkSync(outside,path.join(checkout,'assets'),'junction');
 assert.throws(()=>overlay.readLocalAsset(checkout,'/assets/secret.json',assets),/Outside checkout/);
 fs.mkdirSync(path.join(checkout,'reports'));fs.writeFileSync(path.join(checkout,'reports/private.json'),'PRIVATE');
 fs.symlinkSync(path.join(checkout,'reports'),path.join(checkout,'covers'),'junction');
 assert.equal(overlay.readLocalAsset(checkout,'/covers/private.json',assets),null);
}));

test('QA overlay never opens unlisted files or canonical aliases to private or other asset bytes',()=>withCheckout(checkout=>{
 fs.mkdirSync(path.join(checkout,'assets'));fs.writeFileSync(path.join(checkout,'assets/local-config.json'),'LOCAL ONLY');
 const assets=new Set(['/index.html','/assets/alias.svg','/assets/public.svg']);
 let opened=0;
 for(const target of ['assets/local-config.json','assets/private.key','assets/public.svg']){
  const safe=definitions({...fs,
   realpathSync(){return path.join(checkout,target);},
   openSync(){opened++;throw Error('Private/aliased bytes must not be opened');}
  });
  assert.equal(safe.readLocalAsset(checkout,'/assets/local-config.json',assets),null);
  assert.equal(safe.readLocalAsset(checkout,'/assets/alias.svg',assets),null);
 }
 assert.equal(opened,0);
}));

test('QA serving checks and reads the opened regular-file handle across pathname replacement',()=>withCheckout(checkout=>{
 const file=path.join(checkout,'index.html'),original=path.join(checkout,'opened.html');
 fs.writeFileSync(file,'APPROVED');let opened,closed=0;
 const safe=definitions({...fs,
  openSync(...args){opened=fs.openSync(...args);return opened;},
  fstatSync(fd){const result=fs.fstatSync(fd);fs.renameSync(file,original);fs.writeFileSync(file,'REPLACEMENT');return result;},
  readFileSync(fd){assert.equal(fd,opened);assert.equal(typeof fd,'number');return fs.readFileSync(fd);},
  closeSync(fd){assert.equal(fd,opened);closed++;return fs.closeSync(fd);}
 });
 assert.equal(safe.readLocalAsset(checkout,'/index.html',new Set(['/index.html'])).body.toString(),'APPROVED');
 assert.equal(fs.readFileSync(file,'utf8'),'REPLACEMENT');assert.equal(closed,1);assert.throws(()=>fs.fstatSync(opened),{code:'EBADF'});
}));

test('QA serving closes the descriptor when reading fails or the opened entry is not a regular file',()=>withCheckout(checkout=>{
 fs.writeFileSync(path.join(checkout,'index.html'),'APPROVED');
 for(const nonFile of [false,true]){
  let opened,closed=0;
  const safe=definitions({...fs,
   openSync(...args){opened=fs.openSync(...args);return opened;},
   fstatSync(fd){return nonFile?{isFile:()=>false}:fs.fstatSync(fd);},
   readFileSync(){throw Error('controlled read error');},
   closeSync(fd){closed++;return fs.closeSync(fd);}
  });
  if(nonFile)assert.equal(safe.readLocalAsset(checkout,'/index.html',new Set(['/index.html'])),null);
  else assert.throws(()=>safe.readLocalAsset(checkout,'/index.html',new Set(['/index.html'])),/controlled read error/);
  assert.equal(closed,1);assert.throws(()=>fs.fstatSync(opened),{code:'EBADF'});
 }
}));

test('QA overlay startup and interception keep file bytes on the loopback debugger and pass excluded requests through',async()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'matchapp-overlay-flow-'));
 try{
  const checkout=path.join(parent,'checkout');fs.mkdirSync(checkout);fs.writeFileSync(path.join(checkout,'index.html'),'APPROVED HOME');
  fs.mkdirSync(path.join(checkout,'assets'));fs.writeFileSync(path.join(checkout,'assets/local-config.json'),'LOCAL ONLY');
  const sent=[],connections=[],fetches=[],module={exports:{}};let socket,ready;
  const started=new Promise(resolve=>{ready=resolve;});
  class LocalSocket{
   constructor(url){connections.push(url);socket=this;this.listeners={};}
   addEventListener(name,callback){this.listeners[name]=callback;if(name==='open')queueMicrotask(callback);}
   send(data){const message=JSON.parse(data);sent.push(message);queueMicrotask(()=>this.listeners.message({data:JSON.stringify({id:message.id,result:{}})}));}
   close(){}
  }
  const snapshot=Buffer.from('APPROVED HOME');
  const oid=crypto.createHash('sha1').update('blob '+snapshot.length+'\0').update(snapshot).digest('hex');
  function localRequire(name){return name==='node:child_process'?{execFileSync(command,args){
   if(args[2]==='rev-parse')return checkout+'\n';
   if(args[2]==='ls-tree')return treeEntry('index.html').replace('a'.repeat(40),oid);
   assert.deepEqual(Array.from(args),['-C',checkout,'--no-replace-objects','cat-file','blob',oid]);
   return snapshot;
  }}:require(name);}localRequire.main=module;
  vm.runInNewContext(source,{module,require:localRequire,__dirname:path.join(__dirname,'../tools'),URL,Buffer,AbortSignal,
   process:{env:{MATCHAPP_QA_ROOT:checkout,MATCHAPP_QA_OUTPUT:path.join(parent,'evidence')},once(){}},
   console:{log:ready,error(error){assert.fail(error.message);}},setTimeout(){return 0;},WebSocket:LocalSocket,
   async fetch(url,options){fetches.push({url,options});return {ok:true,json:async()=>[
    {url:'https://matchapp.tv.evil.example/',webSocketDebuggerUrl:'ws://evil.example/devtools/page/1'},
    {url:'https://matchapp.tv/',webSocketDebuggerUrl:'ws://127.0.0.1:9223/devtools/page/123'}
   ]};}
  });
  await started;
  fs.writeFileSync(path.join(checkout,'index.html'),'UNPUBLISHED LOCAL EDIT');
  assert.deepEqual(connections,['ws://127.0.0.1:9223/devtools/page/123']);
  assert.equal(fetches[0].url,'http://127.0.0.1:9223/json/list');assert.equal(fetches[0].options.redirect,'error');assert.ok(fetches[0].options.signal);
  for(const [id,url,method] of [['public','https://matchapp.tv/','GET'],['foreign','https://matchapp.tv.evil.example/','GET'],['private','https://matchapp.tv/reports/private.json','GET'],['untracked','https://matchapp.tv/assets/local-config.json','GET'],['post','https://matchapp.tv/','POST'],['malformed','https://matchapp.tv/%invalid','GET']])socket.listeners.message({data:JSON.stringify({method:'Fetch.requestPaused',params:{requestId:id,request:{url,method}}})});
  await new Promise(resolve=>setImmediate(resolve));
  const fulfilled=sent.filter(message=>message.method==='Fetch.fulfillRequest');
  assert.equal(fulfilled.length,1);assert.equal(fulfilled[0].params.requestId,'public');assert.equal(Buffer.from(fulfilled[0].params.body,'base64').toString(),'APPROVED HOME');
  assert.deepEqual(sent.filter(message=>message.method==='Fetch.continueRequest').map(message=>message.params.requestId).sort(),['foreign','malformed','post','private','untracked']);
  const evidence=JSON.parse(fs.readFileSync(path.join(parent,'evidence/webview-overlay-served.json'),'utf8'));
  assert.equal(evidence.resources.length,1);assert.equal(evidence.resources[0].path,'/');assert.equal(evidence.resources[0].bytes,13);
  assert.equal(evidence.resources[0].objectId,oid);assert.equal(evidence.resources[0].worktreeMatches,false);
  assert.equal(JSON.stringify(sent).includes(Buffer.from('UNPUBLISHED LOCAL EDIT').toString('base64')),false);
 }finally{fs.rmSync(parent,{recursive:true,force:true});}
});
