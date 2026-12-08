'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {auditLiveSearch}=require('../tools/live-search-readiness.cjs');
const base='https://matchapp.tv';
const page='<title>Public guide</title><meta name="description" content="Source-based viewing guide"><link rel="canonical" href="'+base+'/guide/"><h1>Viewing guide</h1><p>Public original content.</p>';
function transport(change={}){
 const pages={
  '/robots.txt':'User-agent: *\nAllow: /\nSitemap: '+base+'/sitemaps.xml',
  '/sitemaps.xml':'<sitemapindex><sitemap><loc>'+base+'/sitemap.xml</loc></sitemap></sitemapindex>',
  '/sitemap.xml':'<urlset><url><loc>'+base+'/guide/</loc></url></urlset>',
  '/guide/':page,...change};
 return async(url)=>new Response(pages[new URL(url).pathname],{status:change.status||200,headers:change.headers||{}});
}
test('live readiness checks declared public pages rather than assuming a deployed sitemap is crawlable',async()=>{
 assert.deepEqual(await auditLiveSearch(base,transport()),{checkedUrls:1,issues:[]});
 for(const change of [
  {'/guide/':page.replace(base+'/guide/',base+'/wrong/')},
  {'/guide/':page+'<meta name="robots" content="noindex">'},
  {headers:{'x-robots-tag':'noindex'}},
  {'/robots.txt':'User-agent: *\nDisallow: /\nSitemap: '+base+'/sitemaps.xml'}
 ])assert.ok((await auditLiveSearch(base,transport(change))).issues.length);
 await assert.rejects(auditLiveSearch(base,transport({status:503})),/HTTP 503/);
 await assert.rejects(auditLiveSearch(base,transport({'/sitemap.xml':'<urlset><url><loc>https://untrusted.example/</loc></url></urlset>'})).then(r=>{if(r.issues.length)throw Error(r.issues[0]);}),/Noncanonical/);
});

test('PR crawler checks fetch candidate files locally while enforcing the production canonical host',async()=>{
 const local='http://127.0.0.1:8899',seen=[];
 const request=async url=>{seen.push(url);assert.equal(new URL(url).origin,local);return transport()(url);};
 assert.deepEqual(await auditLiveSearch(local,request,base),{checkedUrls:1,issues:[]});
 assert.deepEqual(seen,[local+'/robots.txt',local+'/sitemaps.xml',local+'/sitemap.xml',local+'/guide/']);
 const bad=await auditLiveSearch(local,transport({'/guide/':page.replace(base+'/guide/',local+'/guide/')}),base);
 assert.ok(bad.issues.some(x=>x.startsWith('Canonical mismatch')));
 await assert.rejects(auditLiveSearch(local,transport({'/sitemaps.xml':'<sitemapindex><sitemap><loc>https://untrusted.example/sitemap.xml</loc></sitemap></sitemapindex>'}),base),/Noncanonical/);
});

test('canonical sitemap targets cannot hide redirects behind a valid final page',async t=>{
 const healthy=transport(),destinations=[];
 let redirectStatus=301;
 const server=createServer(async(req,res)=>{
  if(req.url==='/guide/'){
   res.writeHead(redirectStatus,{location:'/destination/'});res.end();return;
  }
  if(req.url==='/destination/'){
   destinations.push(req.url);res.writeHead(200,{'content-type':'text/html'});res.end(page);return;
  }
  const response=await healthy(base+req.url);
  res.writeHead(response.status);res.end(await response.text());
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const local='http://127.0.0.1:'+server.address().port;
 for(const status of [301,302,307,308]){
  redirectStatus=status;
  const result=await auditLiveSearch(local,fetch,base);
  assert.deepEqual(result,{checkedUrls:1,issues:[base+'/guide/: HTTP '+status+' '+base+'/guide/']});
 }
 assert.deepEqual(destinations,[],'a final 200 with the requested canonical must not conceal a redirect');
});

test('crawler retries transient failures with bounded backoff, never masking persistent HTTP errors',async()=>{
 const healthy=transport();let calls=0;
 const retry=async(url,options)=>{
  if(new URL(url).pathname==='/guide/'&&++calls===1)throw new DOMException('request timed out','TimeoutError');
  return healthy(url,options);
 };
 assert.deepEqual(await auditLiveSearch(base,retry),{checkedUrls:1,issues:[]});
 assert.equal(calls,2);
 calls=0;
 const fail=async(url,options)=>{
  if(new URL(url).pathname==='/guide/'){calls++;throw new DOMException('request timed out','TimeoutError');}
  return healthy(url,options);
 };
 const result=await auditLiveSearch(base,fail);
 assert.equal(calls,4);
 assert.deepEqual(result.issues,[base+'/guide/: request timed out (after 4 attempts)']);
 calls=0;
 const slower=async(url,options)=>{
  if(new URL(url).pathname==='/guide/'&&++calls<4)throw new DOMException('slow connection','TimeoutError');
  return healthy(url,options);
 };
 assert.deepEqual(await auditLiveSearch(base,slower),{checkedUrls:1,issues:[]});
 assert.equal(calls,4);
 let missingCalls=0;
 const missing=async(url,options)=>{
  if(new URL(url).pathname==='/guide/'){missingCalls++;return new Response('missing',{status:404});}
  return healthy(url,options);
 };
 const missingResult=await auditLiveSearch(base,missing);
 assert.equal(missingCalls,1,'permanent HTTP 404 must never be retried');
 assert.deepEqual(missingResult.issues,[base+'/guide/: HTTP 404 '+base+'/guide/']);
});
