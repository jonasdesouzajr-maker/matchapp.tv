// Build an identity-checked artwork backup. TMDB uses the secure existing proxy.
// Only title/year/type matches from public TMDB, TVMaze and Apple artwork are admitted.
const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'kids/kids.js'),'utf8');const start=source.indexOf('  const LIBRARY = [')+'  const LIBRARY = '.length,end=source.indexOf('\n  ];',start)+4;
const library=vm.runInNewContext(source.slice(start,end));const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const {origin:url,publicKey}=require('./public-catalog-client.cjs');
const {publish}=require('./checked-publication.cjs');
const anon=publicKey(app);
if(!anon)throw Error('Missing MatchApp public client configuration');
const norm=t=>String(t||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');const slug=t=>String(t).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,'-');
const wait=ms=>new Promise(r=>setTimeout(r,ms));const titles={};
async function json(u,options={},retries=2){
 const target=new URL(u);
 const proxy=target.href===url+'/functions/v1/tmdb-proxy';
 const search=(target.origin==='https://api.tvmaze.com'&&target.pathname==='/search/shows')||
              (target.origin==='https://itunes.apple.com'&&target.pathname==='/search');
 if(target.username||target.password||(!proxy&&(!search||options.headers||options.body)))throw Error('Unexpected artwork source');
 const r=await fetch(target,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
 if(r.status===429&&retries>0){await wait(60000);return json(u,options,retries-1);}
 if(!r.ok)return null;
 return r.json();
}
function validPoster(value,provider){
 if(typeof value!=='string'||value.length>2048)return false;
 try{
  const u=new URL(value);
  if(u.username||u.password||u.protocol!=='https:'||u.port||!/\.(?:jpe?g|png|webp)$/i.test(u.pathname))return false;
  if(provider==='TMDB')return u.hostname==='image.tmdb.org'&&/^\/t\/p\/(?:w\d+|original)\/[\w.-]+$/.test(u.pathname);
  if(provider==='TVMaze')return u.hostname==='static.tvmaze.com'&&u.pathname.startsWith('/uploads/images/');
  return provider==='Apple'&&/^is[1-5]-ssl\.mzstatic\.com$/.test(u.hostname)&&u.pathname.startsWith('/image/');
 }catch{return false;}
}
(async()=>{
 let tmdb=0,secondary=0,local=0;
 for(const item of library){
  if(item.tmdb===false){local++;continue;}const kind=item.type==='movie'?'movie':'tv';let poster=null,provider=null;
  try{
   const data=await json(url+'/functions/v1/tmdb-proxy',{method:'POST',headers:{'Content-Type':'application/json',apikey:anon,Authorization:'Bearer '+anon},body:JSON.stringify({query:item.title,year:item.year,kind,lang:'en-US'})});
   const result=data?.results?.find(r=>r.adult!==true&&r.kind===kind&&[r.title,r.originalTitle].some(t=>norm(t)===norm(item.title))&&(!item.year||Math.abs(Number(r.year)-Number(item.year))<=1)&&/^https:\/\/image\.tmdb\.org\//.test(r.poster||''));
   if(result&&validPoster(result.poster,'TMDB')){
    poster=validPoster(result.posterLarge,'TMDB')?result.posterLarge:result.poster;
    provider='TMDB';tmdb++;
   }
   if(!poster&&kind==='tv'){
    const data=await json('https://api.tvmaze.com/search/shows?q='+encodeURIComponent(item.title));
    const show=data?.map(r=>r.show).find(r=>norm(r.name)===norm(item.title)&&String(r.premiered||'').slice(0,4)===item.year&&/^https:\/\/static\.tvmaze\.com\//.test(r.image?.original||''));
    if(show&&validPoster(show.image.original,'TVMaze')){poster=show.image.original;provider='TVMaze';secondary++;}
   }
   if(!poster&&kind==='movie'){
    const data=await json('https://itunes.apple.com/search?media=movie&entity=movie&limit=12&term='+encodeURIComponent(item.title));
    const hit=data?.results?.find(r=>norm(r.trackName)===norm(item.title)&&String(r.releaseDate||'').slice(0,4)===item.year&&/^https:\/\/is[1-5]-ssl\.mzstatic\.com\//.test(r.artworkUrl100||''));
    if(hit&&validPoster(hit.artworkUrl100,'Apple')){poster=hit.artworkUrl100.replace('100x100bb','600x900bb');provider='Apple';secondary++;}
   }
  }catch(_){/* A local, title-specific original cover always remains available. */}
  if(poster)titles[slug(item.title)]={title:item.title,year:item.year,type:item.type,poster,source:provider};else{local++;console.log('Local original:',item.title,item.year);}
  await wait(1150);
 }
 if(!Object.keys(titles).length)throw Error('No verified posters available. Keeping previous artwork.');
 publish(root,'kids/artwork.json',JSON.stringify({updatedAt:new Date().toISOString(),titles},null,2)+'\n');
 console.log(JSON.stringify({tmdb,secondary,local,total:library.length}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
