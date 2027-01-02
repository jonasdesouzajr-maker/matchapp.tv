'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(f,'utf8');
const tick=()=>new Promise(resolve=>setTimeout(resolve,15));
const phone='+14155552671', user={id:'first',phone:phone.slice(1),phone_confirmed_at:'confirmed'};
function page(t,profile=false) {
  const markup=read(profile?'profile/profile.html':'index.html');
  const start=profile?'<div id="verified-settings"':'<div id="phone-auth-panel"';
  const end=profile?'</section>':'<div class="auth-divider"';
  const part=markup.slice(markup.indexOf(start),markup.indexOf(end,markup.indexOf(start)));
  const {window:w}=new JSDOM('<div id="main-auth-modal">'+part+'</div>',{runScripts:'outside-only',url:'https://matchapp.tv/'});
  t.after(()=>w.close());
  w.libphonenumber=require('../libphonenumber-max-1.12.25.js');
  w.eval(read('verified-access.js'));
  const el=id=>w.document.getElementById('verified-'+id);
  if(!profile) {
    w.document.getElementById('phone-auth-panel').hidden=false;
    el('switch').click();
    el('country').value='US';
    el('number').value='415 555 2671';
    el('password').value='  sample spaces  ';
  }
  return {w,el};
}
for(const scenario of ['wrong password','unverified','other number','other user','account switch','duplicate submit','closed']) {
 test('verified login protects shared sessions and avoids SMS on '+scenario,async t=>{
   const {w,el}=page(t);
   let calls=0,installed=0,sms=0,reads=0;
   const candidate={...user};
   if(scenario==='unverified')candidate.phone_confirmed_at=null;
   if(scenario==='other number')candidate.phone='12025550119';
   const session={access_token:'fixture',refresh_token:'fixture',user:candidate};
   w.supabaseClient={auth:{
     signInWithOtp(){sms++;},
     getSession:async()=>({data:{session:++reads>1 && scenario==='account switch'?session:null}}),
     setSession:async()=>{installed++;return {error:new Error('fixture')};}
   }};
   let input,settings;
   w.supabase={createClient(a,b,options){
     settings=options.auth;
     return {auth:{
       signInWithPassword:async creds=>{input=creds;calls++;return {data:{session},error:scenario==='wrong password'?{}:null};},
       getUser:async()=>({data:{user:scenario==='other user'?{...user,id:'other'}:user}})
     }};
   }};
   el('login').requestSubmit();
   el('login').requestSubmit();
   if(scenario==='closed')el('switch').click();
   await tick();
   assert.equal(sms,0);
   assert.equal(el('password').value,'');
   assert.equal(installed,scenario==='duplicate submit'?1:0);
   if(scenario!=='closed'){
     assert.equal(calls,1);
     assert.equal(input.phone,phone);
     assert.equal(input.password,'  sample spaces  ');
     assert.equal(settings.persistSession,false);
     assert.equal(settings.detectSessionInUrl,false);
     assert.match(el('message').textContent,/Could not sign in/);
     assert.equal(w.localStorage.length+w.sessionStorage.length,0);
   }
 });
}
test('only confirmed owner can deliberately change shared password, revoke form on switch',async t=>{
  const {w,el}=page(t,true);
  let state=null,server=user,changes=[];
  const sync=w.MatchVerifiedAccess.bindProfile(()=>state);
  w.supabaseClient={auth:{getUser:async()=>({data:{user:server}}),
    updateUser:async data=>{changes.push(Object.keys(data));return {data:{user:server}};}}};
  sync();
  assert.equal(el('settings').hidden,true);
  state={uid:user.id,phone}; sync();
  assert.equal(el('settings').hidden,false);
  async function save(p='valid long example',q=p){
    el('new').value=p;el('repeat').value=q;
    el('save').requestSubmit();await tick();
  }
  await save('short');
  await save('valid long example','different');
  server={...user,id:'other'};await save();
  assert.deepEqual(changes,[]);
  server=user;await save();
  assert.deepEqual(changes,[['password']]);
  assert.match(el('result').textContent,/Password saved/);
  el('new').value='not retained';
  state=null;sync();
  assert.equal(el('settings').hidden,true);
  assert.equal(el('new').value,'');
  assert.equal(el('result').textContent,'');
});
