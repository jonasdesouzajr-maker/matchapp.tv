'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const home=source('index.html');
const template=home.match(/<template id="ma-studio-template">[\s\S]*?<\/template>/)[0];
async function start(t, plain=true) {
  const dom=new JSDOM('<html lang="pt-BR" class="'+(plain?'ma-plain-browser':'')+'"><body class="page-home">'+
    template+'<article id="questionnaire-box"><h2>Title</h2><div class="q-grid--primary"></div></article>'+
    '<article id="result-box"><div class="res-info-col"></div><div class="ma-result-trust"></div>'+
    '<a id="res-direct-link" href="https://example.org/movie">Watch</a></article></body></html>',
    {url:'https://matchapp.tv/?minutes=47', runScripts:'outside-only'});
  const w=dom.window, doc=w.document;
  t.after(()=>w.close());
  const $=s=>doc.querySelector(s);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  const state={};
  w.setMatchCriteria=patch=>Object.assign(state,patch);
  w.getMatchCriteria=()=>state;
  const action=$('#res-direct-link'), trust=$('.ma-result-trust');
  let clicks=0;
  action.addEventListener('click',e=>{e.preventDefault();clicks++;});
  w.eval(source('patches/browser-screen.js'));
  await new Promise(resolve=>setImmediate(resolve));
  return {w,$,doc,state,action,trust,clicks:()=>clicks};
}
test('Music page opens only the requested Spotify player, including after a publisher refresh',{timeout:10000},async t=>{
  const dom=new JSDOM(source('music.html'),{url:'https://matchapp.tv/music.html',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  let publish;
  w.fetch=()=>new Promise(resolve=>{publish=resolve;});
  if(!w.AbortSignal.timeout)w.AbortSignal.timeout=()=>new w.AbortController().signal;
  w.eval(source('patches/music-hub.js'));
  function open(index,override){
    const frames=d.querySelectorAll('#swifties-spotify .swifties-player-block iframe.swifties-embed');
    assert.equal(frames.length,2);
    const frame=frames[index];
    const details=d.createElement('details');
    details.className='ma-density-player-fold';
    frame.before(details);
    details.appendChild(frame);
    if(override)frame.dataset.src=override;
    assert.equal(frame.hasAttribute('src'),false);
    details.open=true;details.dispatchEvent(new w.Event('toggle'));
    assert.equal(frame.getAttribute('src'),override?null:frame.dataset.src);
    return frames;
  }
  assert.equal(open(0)[1].hasAttribute('src'),false);
  const done=new Promise(resolve=>d.addEventListener('matchapp:music-rendered',resolve,{once:true}));
  publish({ok:true,text:async()=>home});
  await done;
  open(0,'https://open.spotify.com.example.org/embed/artist/06HL4z0CvFAxyc27GXpf02');
  open(1);
});

test('the browser puts the same provider link and evidence beside the result, retaining its handler',async t=>{
  const {$,doc,action,trust,clicks}=await start(t);
  assert.equal(doc.querySelectorAll('#res-direct-link').length,1);
  assert.equal($('.res-info-col #res-direct-link'),action);
  assert.equal(action.previousElementSibling,trust);
  assert.equal(action.href,'https://example.org/movie');
  action.click();
  assert.equal(clicks(),1);
});
test('Portuguese touch shortcuts retain compatible time limits, clear incompatible limits and update language',async t=>{
  const {w,doc,$,state}=await start(t);
  const buttons=doc.querySelectorAll('.studio-type-grid button');
  assert.equal(buttons.length,7);
  assert.equal($('.studio-kids').getAttribute('href'),'/kids/');
  assert.equal(state.maxMinutes,47);
  buttons[5].click();
  assert.equal(state.genre[0],'Family');
  assert.equal(state.maxMinutes,47);
  buttons[2].click();
  assert.equal(state.maxMinutes,null);
  assert.equal(state.genre.length,0);
  assert.equal(buttons[2].textContent,'Música');
  w.MATCH_LANG='en';
  doc.dispatchEvent(new w.Event('matchapp:langchange'));
  assert.equal(buttons[2].textContent,'Music');
});
test('the browser redesign leaves the installed client action and criteria in place',async t=>{
  const {$,state,action}=await start(t,false);
  assert.equal($('.studio-entry'),null);
  assert.equal(action.parentElement.id,'result-box');
  assert.equal(Object.keys(state).length,0);
});

test('Explore game descriptions and accessible labels follow the language and keep the official Play targets',async t=>{
  const section=source('explore.html').match(/<section class="explore-publisher"[\s\S]*?<\/section>/)[0];
  const dom=new JSDOM('<html lang="pt-BR" class="ma-plain-browser"><body>'+section+'</body></html>',
    {url:'https://matchapp.tv/explore.html',runScripts:'outside-only'});
  const w=dom.window,doc=w.document;
  t.after(()=>w.close());
  const card=doc.querySelector('a[href*="com.jonas.luminamatch"]');
  const url=card.href;
  w.eval(source('patches/browser-screen.js'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(doc.querySelector('.explore-publisher-heading a').textContent,/Ver todos os apps/);
  assert.match(card.querySelector('p').textContent,/pares de animais/);
  assert.match(card.getAttribute('aria-label'),/^Baixar MEMORUNA/);
  for(const [code,word] of [['es','Descargar'],['en','Download']]){
    w.MATCH_LANG=code;
    w.dispatchEvent(new w.Event('matchapp:languagechange'));
    assert.ok(card.getAttribute('aria-label').startsWith(word));
    assert.equal(card.href,url);
  }
});

for (const [route, label] of [['','1 performance'],['pt-br/','1 apresentação']]) {
  test('Music archive handles one match, no results and reset, with a playable quiz in '+label,async t=>{
    const dom=new JSDOM(source('music-discovery/'+route+'index.html'),{
      url:'https://matchapp.tv/music-discovery/'+route+'#performances',runScripts:'outside-only'
    });
    const w=dom.window,doc=w.document;
    t.after(()=>w.close());
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.fetch=async url=>{
      assert.match(url,/^\/music-discovery\/archive\.json/);
      return {ok:true,json:async()=>JSON.parse(source('music-discovery/archive.json'))};
    };
    const get=id=>doc.getElementById('md-'+id);
    w.eval(source('music-discovery/discovery.js'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(get('grid').children.length,6);
    get('more').click();
    assert.equal(get('grid').children.length,12);
    const search=term=>{
      get('query').value=term;
      get('query').dispatchEvent(new w.Event('input',{bubbles:true}));
    };
    search('Dolly');
    assert.equal(get('count').textContent,label);
    assert.equal(get('grid').children.length,1);
    assert.equal(get('more').hidden,true);
    assert.match(get('grid').textContent,/Dolly Parton/);
    search('nonexistent123');
    assert.equal(get('grid').children.length,0);
    assert.equal(get('pick').disabled,true);
    get('clear').click();
    assert.equal(get('grid').children.length,6);
    assert.equal(get('pick').disabled,false);
    get('timed').checked=false;
    get('play').click();
    for(let i=0;i<5;i++){
      const answers=get('answers').querySelectorAll('button');
      assert.equal(answers.length,4);
      answers[0].click();
      assert.equal(get('next').hidden,false);
      get('next').click();
    }
    assert.match(get('question').textContent,/\/ 50$/);
    get('stop').click();
    assert.equal(get('start').hidden,false);
  });
}
