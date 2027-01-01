(()=>{'use strict';const form=document.querySelector('.w2w-search');const input=document.getElementById('w2w-title-search');const status=document.getElementById('w2w-search-status');const nav=document.querySelector('nav[aria-label="Title availability guides"]');if(!form||!input||!status||!nav)return;const links=[...nav.querySelectorAll('a[href^="/where-to-watch/"]')];const clean=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Move the original list, keeping link identity and the unfiltered reading order.
const home=document.createComment('Title directory');
nav.before(home);
function apply(raw){
 const q=clean(raw);
 const target=q?status:home;
 if(target.nextSibling!==nav)target.after(nav);
 let shown=0;
 for(const link of links){
  const hit=!q||clean(link.textContent).includes(q);
  link.hidden=!hit;
  if(hit)shown++;
 }
 status.textContent=!q?'':shown===1?'1 title found':shown+' titles found';
}
const params=new URLSearchParams(location.search);const initial=params.get('q')||'';function showMatches(){
 if(!status.textContent)return;
 // Keep the count and first title between the fixed header and bottom dock.
 const center=()=>status.scrollIntoView?.({block:'center',behavior:'instant'});
 center();
 // Android can restore the old scroll offset after dismissing the keyboard.
 // Correct that once only when the result would still sit behind the dock.
 const query=input.value;
 window.setTimeout(()=>{
  if(input.value!==query||document.activeElement===input||!status.textContent)return;
  const first=nav.querySelector('a:not([hidden])')||status;
  if(first.getBoundingClientRect().bottom>window.innerHeight-108)center();
 },450);
}
if(initial){input.value=initial;apply(initial);window.addEventListener('load',showMatches,{once:true});}form.addEventListener('submit',e=>{e.preventDefault();const q=input.value.trim();const url=new URL(location.href);if(q)url.searchParams.set('q',q);else url.searchParams.delete('q');history.replaceState(null,'',url.pathname+url.search);apply(q);if(document.activeElement===input)input.blur();showMatches();});input.addEventListener('input',()=>apply(input.value));})();
