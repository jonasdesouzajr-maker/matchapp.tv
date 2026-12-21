const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const links=require('../tools/prepare-android-app-links.cjs');
const fp=n=>Array(32).fill(n).join(':');
const adult=JSON.parse(links.buildAssetLinks(fp('11')));
adult[0].target.sha256_cert_fingerprints.push(fp('22'));
const both=JSON.parse(links.mergeAssetLinks(adult,fp('33'),links.KIDS_PACKAGE));
test('adding Kids preserves both adult signing certificates and existing associations',()=>{
 assert.deepEqual(both[0],adult[0]);
 assert.equal(both[1].target.package_name,links.KIDS_PACKAGE);
 assert.deepEqual(both[1].target.sha256_cert_fingerprints,[fp('33')]);
 assert.deepEqual(JSON.parse(links.mergeAssetLinks(both,fp('33'),links.KIDS_PACKAGE)),both);
 assert.deepEqual(JSON.parse(links.mergeAssetLinks(both,fp('44'),links.PACKAGE))[1],both[1]);
 assert.throws(()=>links.mergeAssetLinks(adult,'invalid',links.KIDS_PACKAGE));
 assert.throws(()=>links.mergeAssetLinks(adult,fp('33'),'example.other'));
});
test('mirrored files remain identical and mismatches block writes',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'matchapp-links-'));
 try{
  for(const f of ['.well-known/assetlinks.json','android-studio/play/assetlinks.json']){
   const full=path.join(dir,f);mkdirSync(path.dirname(full),{recursive:true});writeFileSync(full,JSON.stringify(adult));
  }
  links.writeVerifiedLinks(fp('33'),links.KIDS_PACKAGE,dir);
  assert.deepEqual(links.readMirroredLinks(dir),both);
  const site=path.join(dir,'.well-known/assetlinks.json');
  const original=readFileSync(site,'utf8');
  writeFileSync(path.join(dir,'android-studio/play/assetlinks.json'),'[]');
  assert.throws(()=>links.writeVerifiedLinks(fp('44'),links.PACKAGE,dir),/disagree/);
  assert.equal(readFileSync(site,'utf8'),original);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('live verifier requires both declared hosts, JSON, no redirects, and all certificates',async()=>{
 const seen=[];
 const response=(status=200,body=both,type='application/json')=>({status,headers:new Headers({'content-type':type}),json:async()=>body});
 await links.checkLiveLinks(both,async(url,opts)=>{seen.push(url);assert.equal(opts.redirect,'manual');return response();});
 assert.deepEqual(seen,['https://matchapp.tv/.well-known/assetlinks.json','https://www.matchapp.tv/.well-known/assetlinks.json']);
 await assert.rejects(links.checkLiveLinks(adult,async()=>response()),/Missing Kids/);
 await assert.rejects(links.checkLiveLinks(both,async url=>url.includes('www.')?response(301):response()),/without redirects/);
 await assert.rejects(links.checkLiveLinks(both,async()=>response(200,adult)),/tv.matchapp.kids/);
 await assert.rejects(links.checkLiveLinks(both,async()=>response(200,both,'text/html')),/serve JSON/);
});
