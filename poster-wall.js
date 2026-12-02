/* Browser collage uses existing original MatchApp illustrations (2026-11-05).
   Native source-art behavior remains unchanged; never shown in Kids.
   Historical source-art implementation notes follow:
   The wall is a dense, tilted key-art grid that fills the viewport. It needs
   far more tiles than the original sixteen, so every reviewed poster the site
   already ships is pooled: the wall list, the identity list, the verified
   poster map in app.js and the covers already in the trending rail. All of it
   is MatchApp's own reviewed catalogue.

   Tiles are requested at background renditions (w154/w185) rather than the
   w500 the rail uses, so each one costs a fraction of a rail cover.

   Tile count is chosen per breakpoint: just enough to fill the rotated grid on
   that screen and no more, because the wall is pinned to the viewport and so
   every tile it creates is on screen. For the same reason the tiles load
   eagerly at low priority — inside a rotated, clipped container the lazy
   heuristic under-loads and leaves visible holes in the collage. */
(function(){'use strict';
  if(!document.getElementById('ma-wall-fill-20260923')){
    var s=document.createElement('style');
    s.id='ma-wall-fill-20260923';
    s.textContent="html body:not(.kids-body) .poster-wall{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;min-height:100dvh!important;z-index:0!important;pointer-events:none!important;overflow:hidden!important}html body:not(.kids-body) .poster-wall-grid{position:absolute!important;inset:-36% -30%!important;display:grid!important;grid-template-columns:repeat(8,minmax(0,1fr))!important;gap:8px!important;transform:rotate(-11deg) scale(1.24)!important;opacity:.56!important;animation:none!important;will-change:auto!important}html body:not(.kids-body) .poster-wall-tile{position:relative!important;top:auto!important;left:auto!important;right:auto!important;bottom:auto!important;width:auto!important;aspect-ratio:2/3!important;opacity:1!important;transform:none!important;animation:none!important;will-change:auto!important}html body:not(.kids-body) .poster-wall-tile>img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:center center!important}@media(max-width:700px){html body:not(.kids-body) .poster-wall-grid{inset:-30% -42%!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;transform:rotate(-9deg) scale(1.32)!important;opacity:.48!important}}html body .install-btn{min-height:32px!important;height:32px!important;padding:0 12px!important;font-size:12px!important;border-radius:999px!important}@media(min-width:901px){html body .install-wrap{display:none!important}}";
    (document.head||document.documentElement).appendChild(s);
  }
  // Columns per breakpoint must match poster-wall.css.
 // 2026-10-23 (Jonas): small, flat, identifiable covers. Tile widths must
 // match ui-fixes-20261023.css: 66px phones, 88px tablets, 100px desktop.
 function tileTarget(){
  const viewport=window.innerWidth||1280;
  const w=viewport*1.24,h=Math.max(window.innerHeight||800,(window.screen&&screen.height)||0)*1.55;
  // Breakpoints use viewport width, just like CSS, before adding tilt overscan.
  const t=viewport<=700?66:(viewport<=1099?88:100),gap=viewport<=700?4:6;
  const cols=Math.max(1,Math.floor((w+gap)/(t+gap)));
  const tile=((w-gap*(cols-1))/cols)*1.5+gap;
  const rows=Math.ceil(h/tile)+1;
  return Math.min(cols*rows,320);
 }
 const SAFE=/^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+\/[A-Za-z0-9_.-]+$/;
 const FILE=/^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+\/([A-Za-z0-9_.-]+)$/;
 function kids(){return location.pathname.startsWith('/kids/')||document.body.classList.contains('kids-body');}
 function themeHidesWall(){
  const root=document.documentElement,body=document.body;
  // Match the approved theme's display:none scopes before fetching artwork.
  // Legacy visible walls, including the secondary-page legacy opt-out, retain
  // their existing real-art rendering path.
  // 2026-10-23: Jonas asked for the collage back on every adult page; the
  // reference theme no longer hides it (ui-fixes-20261023.css shows it).
  void root;void body;return false;
 }
 async function load(url){try{const r=await fetch(url,{cache:'force-cache'});return r.ok?await r.json():null;}catch(_){return null;}}
 const OWNED_ART=Object.freeze(['ask-this-old-house','die-hart','honest-renovations','martha-cooks','side-hustlers','the-great-american-baking-show','this-old-house','weird-the-al-yankovic-story'].map(name=>'/covers/'+name+'.svg'));
 function nativeSurface(){return !!window.MATCHAPP_ANDROID||!!window.MatchAppNativeStartup||/MatchAppTVAndroid|MatchAppAiAndroid|MatchAppAiKidsAndroid/i.test(navigator.userAgent||'')||document.documentElement.classList.contains('matchapp-android');}
 async function boot(){
  // Home uses the same wall as the rest of the site: real title posters, one
  // node each, with all motion disabled by poster-wall.css.
  if(kids()||document.querySelector('.poster-wall'))return;
  if(themeHidesWall())return;
  try{
   const native=nativeSurface();
   // Decorative reuse of third-party posters is not covered by attribution.
   // Browsers retain the same grid using existing original MatchApp covers.
   const [wallList,identities,watchIds]=native?await Promise.all([
    load('/data/poster-wall.json'),
    load('/data/poster-identities.json'),
    load('/data/watch-poster-identities.json')
   ]):[[],[],null];
   const seen=new Set(),files=[];
   const add=value=>{
    if(typeof value!=='string'||!SAFE.test(value))return;
    const match=FILE.exec(value);if(!match)return;
    if(seen.has(match[1]))return;
    seen.add(match[1]);files.push(match[1]);
   };
   function railPosters(){
    document.querySelectorAll('#trending-rail .marquee-item[data-loop-copy="0"] img[src]').forEach(img=>add(img.getAttribute('src')||''));
   }
   if(native){
   (Array.isArray(wallList)?wallList:[]).forEach(entry=>{if(entry)add(entry.poster);});
   (Array.isArray(identities)?identities:[]).forEach(entry=>{if(entry&&entry.adult!==true)add(entry.poster);});
   ((watchIds&&Array.isArray(watchIds.entries))?watchIds.entries:[]).forEach(entry=>{if(entry&&entry.adult!==true)add(entry.poster);});
   try{if(typeof VERIFIED_POSTERS==='object'&&VERIFIED_POSTERS)Object.keys(VERIFIED_POSTERS).forEach(k=>add(VERIFIED_POSTERS[k]));}catch(_){}
   document.querySelectorAll('#trending-rail .marquee-item img[src]').forEach(img=>add(img.getAttribute('src')));
   }else{
    railPosters();
    // Pages without a title rail keep the original MatchApp covers. Home uses
    // the posters already on the rail, so the wall does not fetch a catalogue.
    if(!files.length)files.push(...OWNED_ART);
   }
   if(!files.length||themeHidesWall())return;
   // Enough tiles to fill the tilted grid at every breakpoint. With the pooled
   // catalogue this is reached without repeating; the modulo only matters if a
   // source is unavailable.
   const posters=[];
   function extend(){const target=tileTarget();for(let i=posters.length;i<target;i++)posters.push(files[i%files.length]);}
   extend();

   const wall=document.createElement('div');wall.className='poster-wall';wall.setAttribute('aria-hidden','true');wall.inert=true;
   const grid=document.createElement('div');grid.className='poster-wall-grid';
   wall.append(grid);document.body.prepend(wall);

   // Tiles are inserted in small batches across idle callbacks. Creating all of
   // them at once decodes dozens of images in a single task; filling in chunks
   // spreads that cost and keeps startup responsive. Bounded by construction:
   // a finite counter, no observer and no interval.
   const CHUNK=10;
   let cursor=0,filling=false,resizeTimer=0;
   function fillChunk(){
    filling=true;
    if(themeHidesWall())return;
    const stop=Math.min(cursor+CHUNK,posters.length);
    const batch=document.createDocumentFragment();
    for(let i=cursor;i<stop;i++){
     const tile=document.createElement('div');tile.className='poster-wall-tile';
     const img=document.createElement('img');
     const base='https://image.tmdb.org/t/p/';
     const file=posters[i];
     const owned=typeof file==='string'&&file.charAt(0)==='/';
     // Background renditions only. The tiles sit at ~100-170px behind a scrim,
     // so w185 is the largest rendition worth fetching even on retina.
     img.src=native?base+'w154/'+file:(owned?file:base+'w185/'+file);
     // Small tiles, but sharp on 2x/3x screens: w342 covers 100px at 3x.
     if(!owned)img.srcset=base+'w154/'+file+' 154w, '+base+'w185/'+file+' 185w, '+base+'w342/'+file+' 342w';
     img.sizes='(max-width:700px) 66px, (max-width:1099px) 88px, 100px';
     img.alt='';img.loading='eager';img.decoding='async';img.fetchPriority='low';
     img.onerror=()=>{tile.hidden=true;};
     tile.append(img);batch.append(tile);
    }
    grid.append(batch);
    cursor=stop;
    if(cursor<posters.length){
     if('requestIdleCallback' in window)requestIdleCallback(fillChunk,{timeout:300});
     else setTimeout(fillChunk,32);
    }else {filling=false;document.dispatchEvent(new Event('matchapp:posterwall'));}
   }
   fillChunk();
   // Rotation and window resizing may need extra rows. Reuse decoded tiles,
   // append only the missing bounded batch, and never animate the poster layer.
   function resized(){clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{extend();if(!filling&&cursor<posters.length)fillChunk();},180);}
   window.addEventListener('resize',resized,{passive:true});
   window.addEventListener('pagehide',event=>{if(!event.persisted){clearTimeout(resizeTimer);window.removeEventListener('resize',resized);}},{once:true});
  }catch(_){/* The selected theme remains complete when decorative images cannot load. */}
 }
 function refreshFromRail(){
  if(nativeSurface()||kids())return;
  const seen=new Set(),files=[];
  document.querySelectorAll('#trending-rail .marquee-item[data-loop-copy="0"] img[src]').forEach(img=>{
    const src=img.getAttribute('src')||'';
    if(!SAFE.test(src))return;
    const match=FILE.exec(src);if(!match||seen.has(match[1]))return;
    seen.add(match[1]);files.push(match[1]);
  });
  const grid=document.querySelector('.poster-wall-grid');
  if(!grid||files.length<6)return;
  const base='https://image.tmdb.org/t/p/';
  grid.querySelectorAll('img').forEach((img,i)=>{
    const file=files[i%files.length];
    img.src=base+'w185/'+file;
    img.srcset=base+'w154/'+file+' 154w, '+base+'w185/'+file+' 185w, '+base+'w342/'+file+' 342w';
  });
 }
 document.addEventListener('matchapp:trendingpainted',refreshFromRail);
 function scheduleBoot(){
  let queued=false,fallback=0;
  const run=()=>boot();
  const queue=()=>{if(queued)return;queued=true;clearTimeout(fallback);setTimeout(()=>{
    if('requestIdleCallback' in window)requestIdleCallback(run,{timeout:1600});
    else setTimeout(run,0);
  },250);};
  // Give critical artwork a head start, but a slow external embed must not
  // leave the entire backdrop blank indefinitely while window.load waits.
  if(document.readyState==='complete')queue();
  else {
   window.addEventListener('load',queue,{once:true});
   const arm=()=>{if(!queued)fallback=setTimeout(queue,3500);};
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arm,{once:true});else arm();
  }
 }
 function loadShareGuard(){
  if(document.querySelector('script[data-share-guard]'))return;
  var el=document.createElement('script');
  el.src='/share-guard.js?v=20260923-share2';
  el.defer=true;
  el.setAttribute('data-share-guard','1');
  (document.body||document.documentElement).appendChild(el);
 }
 if(document.readyState==='complete')loadShareGuard();
 else window.addEventListener('load',loadShareGuard,{once:true});
 if(nativeSurface())scheduleBoot();
})();
