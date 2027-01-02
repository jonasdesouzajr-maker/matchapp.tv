/* Read the existing publisher-owned blocks; never create a second publisher. */
(async function(){
 'use strict';
 var host=document.getElementById('music-sections');if(!host)return;
 // Handle both the initial markup and publisher replacements. Connect only
 // the official artist/playlist requested by opening its own disclosure.
 host.addEventListener('toggle',function(event){
  const fold=event.target;
  if(!fold.open||!fold.matches?.('#swifties-spotify .swifties-player-block > details.ma-density-player-fold'))return;
  const frame=fold.querySelector(':scope > iframe.swifties-embed[data-src]');
  if(!frame||frame.hasAttribute('src'))return;
  let url;
  try{url=new URL(frame.dataset.src);}catch(_){return;}
  if(url.origin!=='https://open.spotify.com'||url.username||url.password||
     !/^\/embed\/(?:artist|playlist)\/[a-zA-Z0-9]{22}$/.test(url.pathname))return;
  frame.src=url.href;
 },true);
 try{
  var response=await fetch('/?music-source=1',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return;
  var source=new DOMParser().parseFromString(await response.text(),'text/html');
  var blocks=['billboard','spotify-videos','swifties-spotify'].map(function(id){return source.getElementById(id)});
  if(blocks.some(function(block){return !block}))return;
  blocks.forEach(function(block){
   block.querySelectorAll('script,button').forEach(function(el){el.remove()});
   block.querySelectorAll('iframe').forEach(function(frame){frame.loading='lazy'});
   var current=host.querySelector('#'+block.id);if(current)current.replaceWith(block);
  });
  document.dispatchEvent(new Event('matchapp:music-rendered'));
 }catch(_){/* Keep the dated, verified committed sections during source outages. */}
})();
