const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Kids hub SEO uses current high-intent age, rating and where-to-watch language',()=>{const doc=new JSDOM(read('kids/index.html')).window.document,k=doc.querySelector('meta[name=keywords]').content,d=doc.querySelector('meta[name=description]').content;for(const term of ['cartoons age range','kids movie age rating','classic cartoons where to watch','where to watch kids shows','interactive kids movie picker'])assert.match(k,new RegExp(term));assert.match(d,/age-appropriate kids movies/);assert.match(d,/educational shows/);assert.match(d,/where-to-watch/);const ld=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);assert(Array.isArray(ld['@graph'][0].keywords));assert.match(doc.querySelector('.kids-search-guide').textContent,/age range/i);});
test('Kids sitemap generator and output carry the refreshed hub date',()=>{
  const generator=read('tools/update-sitemap.js');
  assert.match(generator,/u\.lastmod \|\| gitLastmodForUrl\(u\.loc,/);
  const entries=[...read('sitemap.xml').matchAll(/<url>\s*<loc>https:\/\/matchapp\.tv\/kids\/<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)];
  assert.equal(entries.length,1,'expected one Kids hub canonical with a modification date');
  const hub=Date.parse(entries[0][1]);
  assert.ok(hub>=Date.parse('2027-01-01T00:00:00Z'),'Kids touch and PIN release must be included');
  const index=read('sitemaps.xml').match(/<loc>https:\/\/matchapp\.tv\/sitemap\.xml<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
  assert.ok(index,'sitemap index lastmod');
  assert.ok(Date.parse(index[1])>=hub,'the sitemap index must include the latest Kids hub refresh');
});