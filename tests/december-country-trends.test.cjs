const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');
const site='https://matchapp.tv';
const routes={en:'/guides/netflix-weekly-top-movie-series-by-country-december-2026/','pt-BR':'/guides/filmes-series-em-alta-dezembro-2026/'};
for(const [lang,route] of Object.entries(routes)){
  test('December editorial chart '+lang+': metadata, coverage and local navigation',()=>{
    const win=new JSDOM(fs.readFileSync(path.join(root,route,'index.html'),'utf8'),{url:site+route}).window;
    try {
      const d=win.document, url=site+route;
      assert.equal(d.documentElement.lang,lang);
      assert.equal(d.querySelectorAll('h1').length,1);
      assert.equal(d.querySelector('link[rel="canonical"]').href,url);
      assert.equal(d.querySelector('meta[property="og:url"]').content,url);
      assert.ok(d.querySelector('meta[name="description"]').content.length>90);
      for(const [locale,alternate] of Object.entries({...routes,'x-default':routes.en})){
        const links=d.querySelectorAll('link[hreflang="'+locale+'"]');
        assert.equal(links.length,1);
        assert.equal(links[0].href,site+alternate);
      }
      assert.equal(JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent).mainEntityOfPage['@id'],url);
      const rows=[...d.querySelectorAll('tbody tr')];
      assert.equal(rows.length,93);
      assert.equal(new Set(rows.map(r=>r.id)).size,93);
      for(const row of rows) assert.ok([...row.cells].every(c=>c.textContent.trim()));
      assert.match(d.querySelector('#country-br').textContent,/Rio 2.*Stranded with my Mother-in-Law/);
      assert.match(d.querySelector('#country-us').textContent,/The Super Mario Galaxy Movie.*The Hunting Wives/);
      assert.ok(!d.querySelector('#country-cn'));
      const fallback=[...d.querySelectorAll('[data-apple-market]')];
      assert.deepEqual(fallback.map(x=>x.dataset.appleMarket),['AL','BA','DZ','GH','IQ','ME','MK','NA','TN']);
      for(const item of fallback){
        const market=item.dataset.appleMarket.toLowerCase();
        assert.ok(!d.querySelector('#country-'+market));
        assert.equal(item.querySelector('a').href,'https://itunes.apple.com/'+market+'/rss/topmovies/limit=10/json');
      }
      assert.ok(d.querySelector('a[href^="https://www.netflix.com/tudum/top10/data/"]'));
      for(const a of d.querySelectorAll('a[href]')){
        const dest=new URL(a.href);
        if(dest.origin!==site) continue;
        const filename=path.join(root,dest.pathname,dest.pathname.endsWith('/')?'index.html':'');
        assert.ok(fs.existsSync(filename),a.href);
        if(dest.pathname===route&&dest.hash) assert.ok(d.getElementById(dest.hash.slice(1)),a.href);
      }
      assert.ok(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').includes('<loc>'+url+'</loc>'));
    } finally {win.close();}
  });
}
