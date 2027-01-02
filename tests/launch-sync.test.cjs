'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {JSDOM}=require('jsdom');
const {stampLaunchAssets}=require('../tools/launch-assets.cjs');
const script=fs.readFileSync('launch-sync.js','utf8');
function boot(t,url='/',installed=true,extra=''){
 const {window:w}=new JSDOM('<meta name="matchapp-launch" content="aaaaaaaaaaaaaaaa"><body>'+extra,{url:'https://matchapp.tv'+url,runScripts:'outside-only'});
 t.after(()=>w.close());
 w.matchMedia=q=>({matches:installed&&q.includes('standalone')});
 w.fetch=async()=>({ok:true,json:async()=>({home:'aaaaaaaaaaaaaaaa',kids:'aaaaaaaaaaaaaaaa'})});
 w.HTMLMediaElement.prototype.play=async()=>{};
 w.HTMLMediaElement.prototype.pause=()=>{};
 w.eval(script);
 return w;
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
test('browser, callbacks and account deep links remain untouched',t=>{
 for(const w of [boot(t,'/',false),boot(t,'/?phoneVerify=1'),boot(t,'/#access_token=fake'),boot(t,'/profile/')])assert.equal(w.MatchLaunch,undefined);
});
test('first adult launch waits for video removal, counts readers once and indicates fallback',async t=>{
 const w=boot(t,'/?utm_source=pwa',true,'<div id="matchapp-launch-intro"></div>');
 const panel=()=>w.document.querySelector('#matchapp-launch-sync');
 assert.equal(panel(),null);
 w.MatchLaunch.done('titles');w.MatchLaunch.done('titles');
 w.document.querySelector('#matchapp-launch-intro').remove();await tick();
 assert.equal(panel().querySelector('progress').value,3);
 w.MatchLaunch.done('news',false);w.MatchLaunch.done('music');
 assert.match(panel().textContent,/pending/);
 w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(panel(),null);
});
test('Kids has its own skippable first-run clip, no adult data, and a repeat launch goes to the meter',async t=>{
 const w=boot(t,'/kids/?utm_source=pwa');
 assert.match(w.document.querySelector('video').src,/kids\/kids-launch.mp4/);
 w.document.querySelector('button').click();await tick();
 w.MatchLaunch.done('art');w.MatchLaunch.done('links');
 assert.match(w.document.body.parentNode.textContent,/Ready/);
 w.dispatchEvent(new w.Event('pagehide'));
 w.eval(script);await tick();
 assert.ok(w.document.querySelector('progress'));
 assert.equal(w.document.querySelector('video'),null);
});
test('only changed local resources receive new URLs, with independent Kids versions',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'app-stage-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'kids'));
 const write=(name,data)=>fs.writeFileSync(path.join(root,name),data);
 const base='<head><script src="/launch-sync.js?v=1"></script><script src="https://example.org/test.js"></script></head>';
 write('launch-sync.js','a');write('home.css','a');
 function stage(){
   write('index.html',base+'<link href="/home.css?v=1">');write('kids/index.html',base);
   stampLaunchAssets(root);
   assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/home.css\?v=1&amp;maRev=/);
   assert.ok(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('src="https://example.org/test.js"'));
   return JSON.parse(fs.readFileSync(path.join(root,'launch-version.json')));
 }
 const a=stage();write('home.css','b');const b=stage();
 assert.equal(a.kids,b.kids);assert.notEqual(a.home,b.home);
});
test('staging respects script boundaries and does not rewrite embedded markup',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'launch-parse-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const script='<script src="/launch-sync.js?v=1"></script>';
 const inline='<script>const markup=\'<link href="/theme.css">\';</script\t data-old>';
 fs.writeFileSync(path.join(root,'index.html'),'<head>'+inline+script+'<!-- <link href="/theme.css"> --></head>');
 fs.writeFileSync(path.join(root,'theme.css'),'body{}');
 fs.writeFileSync(path.join(root,'launch-sync.js'),'');
 stampLaunchAssets(root);
 const staged=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(staged.includes(inline));
 assert.match(staged,/launch-sync\.js\?v=1&amp;maRev=/);
 assert.equal((staged.match(/maRev=/g)||[]).length,1);
});
