#!/usr/bin/env node
'use strict';
// Use the Play app-signing certificate from App integrity, never an upload key.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const PACKAGE='com.jonas.papercup';
const KIDS_PACKAGE='tv.matchapp.kids';
const RELATION='delegate_permission/common.handle_all_urls';
const FILES=['.well-known/assetlinks.json','android-studio/play/assetlinks.json'];
function normalizeFingerprint(input){
 const value=String(input||'').trim().toUpperCase();
 if(!/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(value))
  throw new Error('PLAY_APP_SIGNING_SHA256 must contain exactly 32 colon-separated hex bytes from Play Console > App integrity.');
 return value;
}
function allowedPackage(packageName){
 if(![PACKAGE,KIDS_PACKAGE].includes(packageName)) throw new Error('Unknown MatchApp Android package: '+packageName);
 return packageName;
}
function matches(row,packageName){
 return row?.target?.namespace==='android_app' && row.target.package_name===packageName && row.relation?.includes(RELATION);
}
function mergeDocument(existing,fingerprint,packageName=PACKAGE){
 allowedPackage(packageName);
 const normalized=normalizeFingerprint(fingerprint);
 if(!Array.isArray(existing)) throw new Error('Invalid Digital Asset Links document');
 const doc=structuredClone(existing);
 const found=doc.filter(row=>matches(row,packageName));
 if(found.length>1) throw new Error('Duplicate package association: '+packageName);
 if(found.length){
  const fingerprints=found[0].target.sha256_cert_fingerprints;
  if(!Array.isArray(fingerprints)) throw new Error('Invalid existing fingerprints');
  fingerprints.forEach(normalizeFingerprint);
  if(!fingerprints.includes(normalized)) fingerprints.push(normalized);
 }else{
  doc.push({relation:[RELATION],target:{namespace:'android_app',package_name:packageName,sha256_cert_fingerprints:[normalized]}});
 }
 return doc;
}
function mergeAssetLinks(existing,fingerprint,packageName=PACKAGE){return JSON.stringify(mergeDocument(existing,fingerprint,packageName),null,2)+'\n';}
function buildAssetLinks(fingerprint){return mergeAssetLinks([],fingerprint);}
function readMirroredLinks(base=root){
 const [site,android]=FILES.map(relative=>JSON.parse(fs.readFileSync(path.join(base,relative),'utf8')));
 assert.deepEqual(site,android,'Hosted association and Android template disagree; reconcile before editing.');
 return site;
}
function writeVerifiedLinks(fingerprint,packageName=PACKAGE,base=root){
 const content=mergeAssetLinks(readMirroredLinks(base),fingerprint,packageName);
 for(const relative of FILES) fs.writeFileSync(path.join(base,relative),content,'utf8');
 return content;
}
async function checkLiveLinks(doc,fetcher=fetch){
 const expected=doc.filter(row=>[PACKAGE,KIDS_PACKAGE].some(p=>matches(row,p)));
 if(!expected.some(row=>matches(row,PACKAGE))) throw new Error('Missing adult association in source');
 const kids=expected.filter(row=>matches(row,KIDS_PACKAGE));
 if(!kids.length) throw new Error('Missing Kids association in source: obtain its Play app-signing SHA-256 before claiming verification.');
 // Both hosts are declared by the Kids manifest in this repository.
 for(const [host,rows] of [['matchapp.tv',expected],['www.matchapp.tv',kids]]){
  const url='https://'+host+'/.well-known/assetlinks.json';
  const res=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert.equal(res.status,200,url+' must serve directly without redirects');
  assert.match(res.headers.get('content-type')||'',/^application\/json(?:\s*;|$)/i,url+' must serve JSON');
  const live=await res.json();
  assert.ok(Array.isArray(live),url+' must return a JSON array');
  for(const row of rows){
   const found=live.filter(candidate=>matches(candidate,row.target.package_name));
   assert.equal(found.length,1,url+' must contain one association for '+row.target.package_name);
   for(const fp of row.target.sha256_cert_fingerprints) assert.ok(found[0].target.sha256_cert_fingerprints.includes(normalizeFingerprint(fp)),url+' is missing a source signing certificate for '+row.target.package_name);
  }
 }
}
if(require.main===module){
 if(process.argv.includes('--check-live')){
  Promise.resolve().then(()=>checkLiveLinks(readMirroredLinks())).then(()=>console.log('Both Android App Links hosts verified.')).catch(e=>{console.error(e.message);process.exitCode=2;});
 }else if(!process.argv.includes('--write')||!process.argv.includes('--confirmed-play-signing')){
  console.error('Refusing to modify production association. Check Play Console > App integrity first.');
  console.error('PLAY_APP_SIGNING_SHA256="<fingerprint>" node tools/prepare-android-app-links.cjs --write --confirmed-play-signing [--kids]');
  process.exitCode=2;
 }else{
  try{const pkg=process.argv.includes('--kids')?KIDS_PACKAGE:PACKAGE;writeVerifiedLinks(process.env.PLAY_APP_SIGNING_SHA256,pkg);console.log('Updated Digital Asset Links for '+pkg+'; publish only after review.');}
  catch(e){console.error(e.message);process.exitCode=2;}
 }
}
module.exports={PACKAGE,KIDS_PACKAGE,normalizeFingerprint,buildAssetLinks,mergeAssetLinks,readMirroredLinks,writeVerifiedLinks,checkLiveLinks};
