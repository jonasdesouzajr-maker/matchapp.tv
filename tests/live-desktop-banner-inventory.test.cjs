'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const {isAdRequest,isVisitMeasurement,desktopInventory,auditDesktopInventory}=require('../tools/live-production-deep-matching.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

function home(t,url='https://matchapp.tv/'){
 // Run just the two real Home ad controls. No network, injected consent or creative.
 const {window:w}=new JSDOM(read('index.html'),{url,runScripts:'outside-only'});
 t.after(()=>w.close());
 w.innerWidth=1180;
 const doc=w.document;
 w.eval(doc.getElementById('ma-review-ad-visibility-20261121').textContent);
 doc.dispatchEvent(new w.Event('DOMContentLoaded'));
 w.eval(read('browser-banner.js'));
 return {doc,inspect:w.eval('('+desktopInventory.toString()+')')};
}
function checks(snapshot,requests=0){
 const results=[];
 auditDesktopInventory(snapshot,requests,(_,ok)=>results.push(ok),()=>results.push('unverified'));
 return results;
}

test('1180px Home has four ordered banner hosts and five inert legacy slots before opt-in',t=>{
 const {doc,inspect}=home(t);
 const fresh=inspect();
 assert.deepEqual(checks(fresh),[true]);
 assert.equal(fresh.initialized,true);
 const preview=home(t,'http://127.0.0.1:8899/').inspect();
 assert.equal(preview.initialized,false);
 assert.deepEqual(checks(preview),[true]);
 assert.deepEqual(checks(fresh,1),[false],'even a transient ad request fails');
 assert.deepEqual(checks({...fresh,scrollWidth:1181}),[false]);
 assert.deepEqual(checks({...fresh,viewport:1179}),[false]);
 assert.deepEqual(checks({...fresh,initialized:false}),[false]);
 const primary=doc.querySelector('[data-browser-banner]');
 const loader=doc.querySelector('script[src^="/browser-banner.js"]');
 const first=doc.querySelector('ins.adsbygoogle');
 const left=doc.querySelector('.sidebar-ad-left'),right=doc.querySelector('.sidebar-ad-right');
 function rejects(label,mutate,restore){
  mutate();
  assert.deepEqual(checks(inspect()),[false],label);
  restore();
 }
 const frame=doc.createElement('iframe'),engine=doc.createElement('script');
 engine.src='/ads-init.js';
 rejects('unexpected frame',()=>primary.append(frame),()=>frame.remove());
 rejects('legacy engine',()=>doc.head.append(engine),()=>engine.remove());
 rejects('missing loader',()=>loader.remove(),()=>doc.head.append(loader));
 const duplicate=loader.cloneNode();
 rejects('second loader',()=>doc.head.append(duplicate),()=>duplicate.remove());
 rejects('placement order',()=>primary.dataset.browserBanner='match',()=>primary.dataset.browserBanner='');
 rejects('reversed side rails',()=>left.before(right),()=>left.after(right));
 rejects('wrong slot',()=>first.dataset.adSlot='0',()=>first.dataset.adSlot='2595698117');
 rejects('missing slot',()=>first.remove(),()=>left.append(first));
 rejects('lost suppression',()=>doc.documentElement.classList.remove('ads-empty'),()=>doc.documentElement.classList.add('ads-empty'));
 assert.deepEqual(checks(inspect()),[true]);
});

test('legacy width threshold and unknown inventory remain separately observable',()=>{
 const old={viewport:1180,adsEmpty:false,placements:[],loaders:0};
 const units=[{displayed:true,usableWidth:120},{displayed:true,usableWidth:120}];
 assert.deepEqual(checks({...old,units}),[true]);
 units[0].usableWidth=116;
 assert.deepEqual(checks({...old,units}),[false]);
 units[0].displayed=false;
 assert.deepEqual(checks({...old,units}),['unverified']);
});

test('network guard counts provider requests without counting the local banner controller',()=>{
 const visit='https://googleads.g.doubleclick.net/pagead/viewthroughconversion/16532998474/?test=1';
 assert.equal(isVisitMeasurement(visit),true);
 assert.equal(isAdRequest(visit),false);
 assert.equal(isVisitMeasurement('https://googleads.g.doubleclick.net/pagead/ads'),false);
 assert.equal(isAdRequest('https://googleads.g.doubleclick.net/pagead/viewthroughconversion/999/'),true);
 assert.equal(isAdRequest('https://bancadeltempoidea.org/pagead/viewthroughconversion/16532998474/'),true);
 for(const url of ['https://bancadeltempoidea.org/21/unit','https://bancadeltempoidea.org/22/unit',
  'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js','https://googleads.g.doubleclick.net/pagead/ads',
  'https://matchapp.tv/ads-init.js?v=1'])assert.equal(isAdRequest(url),true,url);
 for(const url of ['https://matchapp.tv/browser-banner.js?v=1','https://www.googletagmanager.com/gtm.js',
  'https://matchapp.tv/?next=https://bancadeltempoidea.org/22/unit'])assert.equal(isAdRequest(url),false,url);
});
