'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const files=['index.html','explore.html','discover.html',...["music-discovery/index.html","music-discovery/pt-br/index.html","trending/first-episodes/index.html","trending/first-episodes/pt-br/index.html","trending/movie-night/index.html","trending/movie-night/pt-br/index.html","watch-night/index.html","pt-br/noite-de-filme/index.html","ferramentas/index.html","ferramentas/en/what-to-watch-in-47-minutes.html","ferramentas/o-que-assistir-em-47-minutos.html","ferramentas/assistir-com-a-mae.html","ferramentas/casal-sem-briga.html","ferramentas/por-pais-e-idioma.html","ferramentas/por-tempo-e-humor.html","ferramentas/sem-spoiler.html"]];
const read=file=>fs.readFileSync(file,'utf8');
const source=read('patches/browser-benefits.js');
test('each invitation has a real free registration and adult Play destination outside advertising and controls',()=>{
  for(const f of files){
    const d=JSDOM.fragment(read(f));
    assert.equal(d.querySelectorAll('[data-ma-benefits]').length,1,f);
    const card=d.querySelector('[data-ma-benefits]');
    assert.equal(card.closest('form,dialog,[data-browser-banner],#chat-log,.composer,button,a'),null,f);
    assert.equal(card.querySelector('[data-ma-join] a').getAttribute('href'),'/?openAuth=1');
    assert.equal(card.querySelector('[data-ma-play] a').getAttribute('href'),'https://play.google.com/store/apps/details?id=com.jonas.papercup');
    assert.equal(d.querySelectorAll('script[src^="/patches/browser-benefits.js"]').length,1,f);
    for(const ad of d.querySelectorAll('[data-browser-banner]'))assert.equal(ad.closest('form,dialog,#chat-log,.composer,button,a,[data-ma-benefits],#md-game'),null,f);
  }
});
function fixture(t,init=()=>{}){
  const card=JSDOM.fragment(read('explore.html')).querySelector('[data-ma-benefits]');
  const dom=new JSDOM('<html lang="pt-BR"><body>'+card.outerHTML+'</body></html>',{url:'https://matchapp.tv/explore.html',runScripts:'outside-only'});
  const w=dom.window,doc=w.document;
  t.after(()=>w.close());
  init(w);
  w.eval(source);
  return {w,doc,join:doc.querySelector('[data-ma-join]'),play:doc.querySelector('[data-ma-play]'),panel:doc.querySelector('[data-ma-benefits]')};
}
test('an explicit signup click opens signup once, without displaying it for signed in users',t=>{
 const {w,doc,join,play}=fixture(t);
 assert.equal(join.hidden,false);
 assert.match(join.textContent,/Criar conta grátis/);
 doc.body.insertAdjacentHTML('beforeend','<div id="main-auth-modal"><div id="tab-signup"></div></div>');
 const actions=[];
 w.openAuthModal=()=>actions.push('open');
 w.switchAuthTab=tab=>actions.push(tab);
 assert.equal(join.querySelector('a').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true})),false);
 assert.deepEqual(actions,['open','signup']);
 doc.dispatchEvent(new w.CustomEvent('matchapp:authchange',{detail:{signedIn:true}}));
 assert.equal(join.hidden,true);
 w.MATCH_LANG='en';
 doc.dispatchEvent(new w.Event('matchapp:langchange'));
 assert.match(play.textContent,/Google Play/);
 assert.equal(join.hidden,true);
 doc.dispatchEvent(new w.CustomEvent('matchapp:authchange',{detail:{signedIn:false}}));
 assert.equal(join.hidden,false);
});
test('account and install state independently suppress the appropriate invitation',t=>{
 const a=fixture(t,w=>{w.matchProfileState={status:'loading'}});
 assert.equal(a.join.hidden,true);
 assert.equal(a.play.hidden,false);
 const b=fixture(t,w=>w.localStorage.setItem('matchapp_play_banner_dismissed_v1','1'));
 assert.equal(b.play.hidden,true);
 assert.equal(b.join.hidden,false);
 const c=fixture(t,w=>w.localStorage.setItem('sb-local-auth-token','stub'));
 assert.equal(c.join.hidden,true);
 c.w.dispatchEvent(new c.w.Event('appinstalled'));
 assert.equal(c.panel.hidden,true);
});
test('native clients and Kids do not render public browser invitations',t=>{
 assert.equal(fixture(t,w=>{w.MatchAppNativeAuth={}}).panel.hidden,true);
 assert.equal(fixture(t,w=>w.localStorage.setItem('match_kids_mode','true')).panel.hidden,true);
 assert.equal(fixture(t,w=>{w.navigator.standalone=true}).panel.hidden,true);
});