const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
function htmlFiles(dir=root){
 const out=[];
 for(const name of fs.readdirSync(dir,{withFileTypes:true})){
  if(name.name==='node_modules'||name.name==='tests'||name.name==='.git')continue;
  const p=path.join(dir,name.name);
  if(name.isDirectory())out.push(...htmlFiles(p));
  else if(name.name.endsWith('.html'))out.push(p);
 }
 return out;
}
test('hreflang never advertises query-string language duplicates',()=>{
 const bad=[];
 for(const file of htmlFiles()){
  const t=fs.readFileSync(file,'utf8');
  if(/\bhreflang\s*=\s*["'][^"']+["'][^>]*\?lang=/i.test(t)||/\?lang=[^"']*["'][^>]*hreflang/i.test(t))bad.push(path.relative(root,file));
 }
 assert.deepEqual(bad,[],'query-string hreflang must not appear');
});
test('runtime i18n keeps the clean canonical and does not rewrite it to ?lang=',()=>{
 const src=read('i18n.js');
 assert.match(src,/split\('\?'\)\[0\]/);
 assert.doesNotMatch(src,/\?lang='\s*\+\s*qp/);
 assert.doesNotMatch(src,/base\s*\+\s*'\?lang='/);
});
test('sitemaps list real public documents on matchapp.tv and never ads.txt',()=>{
 const sm=read('sitemap.xml'),legal=read('legal-sitemap.xml');
 for(const doc of [sm,legal]){
  assert.match(doc,/https:\/\/matchapp\.tv\//);
  assert.doesNotMatch(doc,/matchapp\.cc/);
  assert.doesNotMatch(doc,/ads\.txt/);
 }
 for(const page of ['about.html','cookies.html','copyright.html','privacy.html','terms.html','links/']){
  assert.match(sm,new RegExp('/'+page.replace('.','\\.')+'</loc>'));
 }
 assert.match(read('robots.txt'),/Disallow:\s*\/oauth\//);
 const robots=read('robots.txt');
 assert.match(robots,/Sitemap: https:\/\/matchapp\.tv\/sitemaps\.xml/);
 assert.doesNotMatch(robots,/Sitemap: https:\/\/matchapp\.tv\/sitemap\.xml/);
 const index=read('sitemaps.xml');
 assert.match(index,/https:\/\/matchapp\.tv\/sitemap\.xml/);
 assert.doesNotMatch(index,/https:\/\/matchapp\.tv\/legal-sitemap\.xml/);
 assert.equal((index.match(/<sitemap>/g)||[]).length,1,'canonical sitemap index must not duplicate URL inventory');
 assert.doesNotMatch(robots,/Disallow:\s*\/register\.html/);
 assert.doesNotMatch(robots,/Disallow:\s*\/profile\//);
});
test('each registered tools sitemap entry declares its public canonical',()=>{
 const {JSDOM}=require('jsdom');
 const xml=new JSDOM(read('sitemap-tools.xml'),{contentType:'text/xml'});
 for(const loc of xml.window.document.querySelectorAll('loc')){
  const url=new URL(loc.textContent);
  const pathname=url.pathname.slice(1);
  const file=pathname.endsWith('/')?pathname+'index.html':pathname;
  const page=new JSDOM(read(file));
  const canonicals=[...page.window.document.querySelectorAll('link[rel~="canonical"]')];
  assert.deepEqual(canonicals.map(link=>link.getAttribute('href')),[url.href],file);
  page.window.close();
 }
 xml.window.close();
});
test('directory stubs stop /pricing/ and /profile/ from 404ing',()=>{
 const pricing=read('pricing/index.html'),profile=read('profile/index.html');
 assert.match(pricing,/canonical[^>]+https:\/\/matchapp\.tv\/pricing\/pricing\.html/);
 assert.match(pricing,/pricing\/pricing\.html/);
 assert.match(pricing,/noindex/i);
 assert.match(profile,/canonical[^>]+https:\/\/matchapp\.tv\/profile\/profile\.html/);
 assert.match(profile,/noindex/i);
 assert.equal(fs.existsSync(path.join(root,'_redirects')),false);
 assert.equal(fs.existsSync(path.join(root,'_headers')),false);
 const preview=JSON.parse(read('vercel.json'));
 assert.equal(preview.outputDirectory,'.');
 assert.equal('redirects' in preview,false);
});
test('legacy .cc host is bounced to the canonical .tv host',()=>{
 const settings=read('settings.js'),i18n=read('i18n.js'),four=read('404.html');
 for(const src of [settings,i18n,four]){
  assert.match(src,/matchapp\.cc/);
  assert.match(src,/https:\/\/matchapp\.tv/);
 }
});
test('core pages carry unique 2026 entertainment keywords and stay ads/search ready',()=>{
 const home=read('index.html'),discover=read('discover.html'),pricing=read('pricing/pricing.html');
 const kids=read('kids/index.html'),together=read('together.html');
 assert.match(home,/name="keywords"[^>]+K-drama/);
 assert.match(home,/micro-drama/);
 assert.doesNotMatch(home,/google-adsense-account" content="ca-pub-9541435081010948"/);
 assert.match(home,/dateModified":"2026-\d{2}-\d{2}"/);
 assert.match(discover,/where to stream a title/);
 assert.match(discover,/micro-drama finder/);
 assert.match(pricing,/Ask AI credits/);
 assert.match(pricing,/OfferCatalog/);
 assert.match(kids,/MatchApp Ai KIDS/);
 assert.match(together,/what should we watch tonight/);
 assert.match(home,/<title>MatchApp Ai — What to Watch Tonight &amp; Where to Stream<\/title>/);
 const pairTitle='Match Together – Movie Picker for Couples | MatchApp Ai';
 assert.ok(together.includes('<title>'+pairTitle+'</title>'));
 assert.ok(together.includes('property="og:title" content="'+pairTitle+'"'));
 assert.ok(together.includes('name="twitter:title" content="'+pairTitle+'"'));
 assert.equal(require('../tools/discovery-metadata.js').enrichMetadata(together,'together.html'),together);
 const runtimeMeta=read('build-meta.js');
 assert.match(runtimeMeta,/name: 'MatchApp Ai',[\s\S]{0,220}alternateName: \['MatchApp', 'MatchApp\.tv'\]/);
 assert.match(runtimeMeta,/Ask AI What to Watch \| MatchApp Ai/);
 assert.doesNotMatch(runtimeMeta,/publisher: \{ '@type': 'Organization', name: 'MatchApp',/);
 assert.match(read('purchase.html'),/noindex/);
 assert.match(read('ads.txt'),/OWNERDOMAIN=matchapp.tv/);
 const llms=read('llms.txt');
 assert.match(llms,/https:\/\/matchapp\.tv\/discover\.html/);
 assert.match(llms,/\/purchase\.html/);
 assert.match(read('robots.txt'),/llms\.txt/);
 assert.doesNotMatch(read('sitemap.xml'),/llms\.txt/);
 assert.doesNotMatch(read('sitemap.xml'),/purchase\.html/);
});

test('current discovery pages have crawlable internal links and structured data',()=>{
 const home=read('index.html'),about=read('about.html'),android=read('android/index.html');
 assert.match(home,/href="\/guides\/streaming-music-books-october-2026\/"/);
 assert.match(home,/href="\/anime\.html"/);
 assert.match(about,/"@type":"AboutPage"/);
 assert.match(about,/href="\/android\/"/);
 assert.match(android,/"@type":"SoftwareApplication"/);
 assert.match(android,/play\.google\.com\/store\/apps\/details\?id=com\.jonas\.papercup/);
 assert.match(android,/href="\/guides\/streaming-music-books-october-2026\/"/);
});


test('public navigation uses canonical root instead of index.html',()=>{
 for(const file of ['privacy.html','terms.html','callback.html']){
  const src=read(file);
  assert.doesNotMatch(src,/href=["']\/?index\.html["']/i,file+' must not link to the alternate home URL');
  assert.doesNotMatch(src,/location\.href\s*=\s*["']\/?index\.html["']/i,file+' must not navigate to the alternate home URL');
 }
});


test('anime finder keeps crawlable regional discovery depth',()=>{
 const anime=read('anime.html');
 assert.match(anime,/Start with a viewing goal, not a popularity chart/);
 for(const href of ['/where-to-watch/frieren-beyond-journey-s-end/','/where-to-watch/jujutsu-kaisen/','/where-to-watch/hell-s-paradise/','/collections/anime/']) assert.ok(anime.includes('href="'+href+'"'),href);
 assert.match(anime,/"dateModified":"2026-10-07"/);
 assert.match(anime,/"mainEntity":\{"@type":"ItemList"/);
});
