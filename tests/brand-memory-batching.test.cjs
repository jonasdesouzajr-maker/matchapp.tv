'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const {brandBatches}=require('../tools/finalize-brand.js');
const runner=path.join(__dirname,'../tools/finalize-brand.js');

test('the Brand CLI covers the full site with ordered, bounded independent batches',()=>{
 const files=Array.from({length:1959},(_,i)=>'fixture/'+i+'/index.html');
 const groups=brandBatches(files);
 assert.deepEqual(groups.map(group=>group.length).slice(0,3),[96,96,96]);
 assert.equal(groups.at(-1).length,39);
 assert.equal(groups.length,21);
 assert.ok(groups.every(group=>group.length>0&&group.length<=96));
 assert.deepEqual(groups.flat(),files);
 assert.deepEqual(brandBatches([]),[]);
 assert.deepEqual(brandBatches(['a.html','b.html','c.html'],2),[['a.html','b.html'],['c.html']]);
});

test('Brand worker rejects invalid or oversized file batches',()=>{
 for(const invalid of [null,{},'list'])assert.throws(()=>brandBatches(invalid),TypeError);
 for(const size of [0,-1,97,1.5])assert.throws(()=>brandBatches(['a.html'],size),TypeError);
 const worker=spawnSync(process.execPath,[runner,'--worker'],{
  input:JSON.stringify(['../outside.html']),encoding:'utf8',timeout:15000
 });
 assert.notEqual(worker.status,0);
 assert.match(worker.stderr,/Invalid Brand worker file list/);
});

test('full Brand CLI starts bounded-heap subprocesses without changing editorial scope',()=>{
 const source=fs.readFileSync(runner,'utf8');
 assert.match(source,/spawnSync\(process\.execPath,\['--max-old-space-size=2048',__filename,'--worker'\]/);
 assert.match(source,/const paths=files\(ROOT\)\.map/);
 assert.match(source,/BRAND_WORKER_COUNT=/);
 assert.match(source,/if\(require\.main===module\)runBrandCli\(\)/);
});


test('Brand worker leaves the paused sponsor route untouched while branding ordinary pages',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'matchapp-brand-sponsor-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 fs.mkdirSync(path.join(tmp,'tools'));fs.mkdirSync(path.join(tmp,'sponsor'));
 const script=path.join(tmp,'tools','finalize-brand.js');
 fs.copyFileSync(runner,script);
 const retired=fs.readFileSync(path.join(__dirname,'../sponsor/index.html'),'utf8');
 const sponsor=path.join(tmp,'sponsor','index.html');
 const ordinary=path.join(tmp,'ordinary.html');
 fs.writeFileSync(sponsor,retired);
 fs.writeFileSync(ordinary,retired);
 const worker=spawnSync(process.execPath,[script,'--worker'],{
  input:JSON.stringify(['sponsor/index.html','ordinary.html']),
  encoding:'utf8',timeout:15000,
  env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('jsdom/package.json')))}
 });
 assert.equal(worker.status,0,worker.stderr);
 assert.match(worker.stdout,/BRAND_WORKER_COUNT=1/);
 assert.equal(fs.readFileSync(sponsor,'utf8'),retired);
 assert.match(fs.readFileSync(ordinary,'utf8'),/script defer src="\/patches\/reference-system\.js/);
 const {cinemaAssets}=require('../tools/finalize-brand.js');
 assert.equal(cinemaAssets(retired,'sponsor/index.html'),retired);
});
