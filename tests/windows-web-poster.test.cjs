const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const script = fs.readFileSync('desktop/windows-poster.js','utf8');
const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/129.0';
function setup(t, {agent=ua, path='/', standalone=false, guide=false}={}) {
  const dom = new JSDOM('<main '+(guide?'id="win-guide"':'')+'><div id="ma-windows" hidden></div></main>',{
    runScripts:'outside-only',url:'https://matchapp.tv'+path
  });
  t.after(()=>dom.window.close());
  const w=dom.window;
  Object.defineProperty(w.navigator,'userAgent',{value:agent});
  w.matchMedia=()=>({matches:standalone});
  w.secureInstallContext=()=>true;
  const host=w.document.getElementById('ma-windows');
  w.eval(script);
  const find=s=>host.shadowRoot?.querySelector(s);
  find('link')?.dispatchEvent(new w.Event('load'));
  return {w,host,find};
}
test('Home and Windows page share the web app installer, not a private binary',()=>{
  for(const file of ['index.html','desktop/windows.html']){
    const html=fs.readFileSync(file,'utf8');
    assert.equal(html.split('id="ma-windows"').length,2);
    assert.match(html,/src="\/install\.js\?/);
    assert.match(html,/\/desktop\/windows-poster\.js\?/);
    assert.doesNotMatch(html,/href="[^"]+\.(zip|msix|exe)"/i);
  }
  assert.ok(fs.statSync('desktop/windows-cinema.webp').size < 250000);
});
test('Windows Home preserves user activation and confirms only on appinstalled',t=>{
  const {w,host,find}=setup(t);
  assert.equal(host.hidden,false);
  let calls=0;
  w.installMatchApp=async()=>{calls++;w.deferredInstallPrompt=null;};
  w.deferredInstallPrompt={};
  w.dispatchEvent(new w.Event('beforeinstallprompt'));
  assert.equal(calls,0);
  find('button').click();
  assert.equal(calls,1);
  assert.equal(host.hidden,false);
  find('button').click();
  assert.equal(find('#win-help').hidden,false);
  assert.equal(calls,1);
  w.dispatchEvent(new w.Event('appinstalled'));
  assert.equal(host.hidden,true);
});
test('Menu instructions and selected language work without a pending prompt',t=>{
  const {w,find}=setup(t,{guide:true,path:'/desktop/windows.html'});
  assert.equal(find('a'),null);
  w.dispatchEvent(new w.CustomEvent('matchapp:langchange',{detail:'pt-BR'}));
  assert.match(find('button').textContent,/Instalar app web/);
  find('button').click();
  assert.match(find('#win-help').textContent,/Edge/);
  assert.equal(find('button').getAttribute('aria-expanded'),'true');
  w.dispatchEvent(new w.CustomEvent('matchapp:langchange',{detail:{lang:'ar'}}));
  assert.equal(find('.copy').dir,'rtl');
  w.dispatchEvent(new w.Event('appinstalled'));
  assert.equal(find('button').hidden,true);
  assert.equal(find('[role=status]').hidden,false);
});
test('Exclude other platforms, native, standalone, and Kids on Home',t=>{
  for(const cfg of [{agent:'Android Chrome'},{agent:'Macintosh'}, {agent:ua+' MatchAppAiAndroid'}, {path:'/kids/'},{standalone:true}]) {
    assert.equal(setup(t,cfg).host.hidden,true);
  }
});
test('Free registration opens the existing signup flow for guests and hides on login',t=>{
  const {w,host}=setup(t,{agent:'Android Chrome'});
  const offer=w.document.getElementById('ma-free-account');
  const root=offer.shadowRoot;
  root.querySelector('link').dispatchEvent(new w.Event('load'));
  const cta=root.querySelector('a');
  assert.equal(host.hidden,true);
  assert.equal(offer.hidden,false);
  assert.equal(cta.href,'https://matchapp.tv/?openAuth=1');
  w.dispatchEvent(new w.CustomEvent('matchapp:langchange',{detail:'pt-BR'}));
  assert.equal(cta.textContent,'Criar conta grátis');
  const calls=[];
  w.openAuthModal=()=>calls.push('open');
  w.switchAuthTab=which=>calls.push(which);
  assert.deepEqual(calls,[]);
  cta.click();
  assert.deepEqual(calls,['open','signup']);
  for (const signedIn of [true,false]) {
    w.document.dispatchEvent(new w.CustomEvent('matchapp:authchange',{detail:{signedIn}}));
    assert.equal(offer.hidden,signedIn);
  }
});
test('Membership promotion stays off Kids and native Android',t=>{
  for (const options of [{path:'/kids/'},{agent:'MatchAppAiAndroid'}]) {
    assert.equal(setup(t,options).w.document.getElementById('ma-free-account'),null);
  }
});
