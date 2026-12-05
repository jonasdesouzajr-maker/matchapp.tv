'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function write(root,name,content){const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);}
function fixture(run){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'matchapp-audit-'));
 try{
  write(root,'tools/audit-site.js',fs.readFileSync(path.join(__dirname,'../tools/audit-site.js'),'utf8'));
  write(root,'sitemap.xml','<urlset><url><loc>https://matchapp.tv/</loc></url></urlset>');
  write(root,'manifest.json',JSON.stringify({icons:[]}));
  run(root);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
function audit(root,expectedStatus){
 const result=spawnSync(process.execPath,['--max-old-space-size=128',path.join(root,'tools/audit-site.js')],{
  encoding:'utf8',timeout:60000,
  env:{...process.env,NODE_PATH:[path.dirname(path.dirname(require.resolve('jsdom/package.json'))),process.env.NODE_PATH].filter(Boolean).join(path.delimiter)}
 });
 assert.ifError(result.error);
 assert.equal(result.status,expectedStatus,result.stderr||result.stdout);
 return JSON.parse(fs.readFileSync(path.join(root,'audit-results.json'),'utf8'));
}
test('site audit checks many linked pages within a bounded heap',()=>fixture(root=>{
 write(root,'index.html','<a href="/page-179.html#item-95">last</a><a href="/#latest-news">news</a><a href="/kids/#kids-match-stage">kids</a><a href="https://example.test/source">source</a><script>window.__auditProbe=true;</script>');
 write(root,'kids/index.html','<a href="/index.html">Home</a>');
 for(let page=0;page<180;page++){
  const elements=Array.from({length:96},(_,i)=>'<div id="item-'+i+'">Content '+i+'</div>').join('');
  write(root,'page-'+page+'.html',elements+'<a href="/page-'+((page+1)%180)+'.html#item-95">next</a><noscript><a href="/index.html">Home</a></noscript>');
 }
 const report=audit(root,0);
 assert.equal(report.html,182);
 assert.deepEqual(report.issues,[]);
 assert.deepEqual(report.externalUrls,['https://example.test/source']);
}));
test('site audit retains exact fragments and every existing failure category',()=>fixture(root=>{
 write(root,'index.html','<a href="/other.html#named">legacy</a><a href="/other.html#quote%22%5D">literal</a><a href="/other.html#missing">missing</a><a href="/other.html#quote%22%5Dmissing">missing literal</a><img src="/missing.png"><noscript><a href="/missing-noscript.html">fallback</a></noscript><div id="same"></div><div id="same"></div><script type="application/ld+json">{bad}</script><script>const = ;</script><a href="http://[invalid">invalid</a>');
 write(root,'other.html','<a name="named"></a><div id="quote&quot;]"></div><a href="/index.html#same">back</a>');
 write(root,'broken.js','const = ;');
 write(root,'sitemap.xml','<urlset><url><loc>https://matchapp.tv/not-in-tree.html</loc></url></urlset>');
 write(root,'manifest.json',JSON.stringify({icons:[{src:'/missing-icon.png'}]}));
 const report=audit(root,1),details=kind=>report.issues.filter(x=>x.kind===kind).map(x=>x.detail);
 assert.equal(report.html,2);
 assert.deepEqual(details('missing-fragment'),['/other.html#missing','/other.html#quote%22%5Dmissing']);
 assert.deepEqual(details('duplicate-id'),['same']);
 assert.deepEqual(details('missing-local'),['/missing.png','/missing-noscript.html']);
 assert.deepEqual(details('invalid-url'),['http://[invalid']);
 assert.deepEqual(details('missing-page'),['https://matchapp.tv/not-in-tree.html']);
 assert.deepEqual(details('missing-icon'),['/missing-icon.png']);
 for(const kind of ['syntax','inline-syntax','structured-data'])assert.equal(details(kind).length,1,kind);
 assert.equal(report.issues.length,11);
}));
