'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync(path.join(__dirname,'..','notifications.js'),'utf8');
const gift=(n=1)=>({
  id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),kind:'account',
  payload:{campaign:'jonas_new_year_2027',credits:30},title:'Server title',body:'Server body',
  createdAt:'2027-01-02T15:00:00Z',readAt:null,href:''
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function inbox(t,{muted=false,reduce=false,route='/',signed=true}={}){
  const dom=new JSDOM('<!doctype html><body><header><nav></nav></header></body>',{
    url:'https://matchapp.tv'+route,runScripts:'outside-only',pretendToBeVisual:true
  });
  t.after(()=>dom.window.close());
  const w=dom.window,d=w.document;
  const result={w,d,tones:0,vibrations:0,items:[gift()],prefs:{},hidden:false};
  w.isUserLoggedIn=signed;
  w.MATCH_LANG='en';
  w.matchMedia=query=>({matches:reduce&&query.includes('prefers-reduced-motion')});
  w.setTimeout=w.setInterval=()=>0;
  w.fetch=async()=>({ok:false});
  Object.defineProperty(d,'hidden',{get:()=>result.hidden});
  if(muted)w.localStorage.setItem('match_soundEnabled','false');
  w.navigator.vibrate=()=>{result.vibrations++;};
  w.AudioContext=class{
    constructor(){this.state='suspended';this.currentTime=0;}
    async resume(){this.state='running';}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
    createOscillator(){return {frequency:{setValueAtTime(){}},connect(){},start(){result.tones++;},stop(){}};}
  };
  result.reply=()=>({data:{notifications:result.items.slice(),preferences:{
    timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,...result.prefs
  }}});
  w.supabaseClient={rpc:async()=>result.reply()};
  w.eval(script);
  d.dispatchEvent(new w.Event('DOMContentLoaded'));
  result.api=w.MatchNotifications;
  result.button=d.querySelector('.matchapp-notification-button');
  result.act=async(type='pointerdown')=>{d.dispatchEvent(new w.Event(type));await tick();};
  result.auth=value=>{w.isUserLoggedIn=value;d.dispatchEvent(new w.CustomEvent('matchapp:authchange',{detail:{signedIn:value}}));};
  return result;
}
test('first unread server gift waits for interaction, rings once, and stays unread across refresh',async t=>{
  const f=inbox(t);
  await f.api.refresh();
  assert.equal(f.tones,0);
  assert.equal(f.button.classList.contains('notification-arrived'),false);
  await f.act('keydown');
  assert.equal(f.tones,3); // one existing three-tone notification sound
  assert.equal(f.vibrations,1);
  assert.ok(f.button.classList.contains('notification-arrived'));
  assert.equal(f.w.localStorage.getItem('match_notification_rang_'+gift().id),'1');
  await f.api.refresh();await f.act();f.api.open();
  assert.equal(f.tones,3);
  assert.equal(f.d.querySelectorAll('.is-unread').length,1);
  const revisit=inbox(t);
  revisit.w.localStorage.setItem('match_notification_rang_'+gift().id,'1');
  await revisit.api.refresh();await revisit.act();
  assert.equal(revisit.tones,0);
});
test('a gift arriving after interaction rings once and normal arrivals still ring',async t=>{
  const f=inbox(t);
  f.items=[];await f.api.refresh();await f.act();
  f.items=[gift()];await f.api.refresh();
  assert.equal(f.tones,3);
  await f.api.refresh();assert.equal(f.tones,3);
  f.items.push({id:'regular',kind:'purchase',title:'Purchase'});
  await f.api.refresh();assert.equal(f.tones,6);
});
test('read, local, absent and guest gifts do not trigger a gift signal',async t=>{
  const f=inbox(t);
  f.items=[{...gift(),readAt:'2027-01-02T16:00:00Z'}];
  await f.api.refresh();await f.act();
  f.api.pushLocal({...gift(2),localKey:'fake'});
  await f.act();assert.equal(f.tones,0);
  assert.equal(f.w.localStorage.getItem('match_notification_rang_'+gift(2).id),null);
  f.auth(false);await tick();await f.act();assert.equal(f.tones,0);
  const kids=inbox(t,{route:'/kids/'});await kids.api.refresh();await kids.act();
  assert.equal(kids.button,null);assert.equal(kids.tones,0);
});
test('mute, account preferences, reduced motion and hidden tabs are respected',async t=>{
  const muted=inbox(t,{muted:true});
  await muted.api.refresh();await muted.act();assert.equal(muted.tones,0);assert.equal(muted.vibrations,0);
  const off=inbox(t);off.prefs.purchases=false;
  await off.api.refresh();await off.act();assert.equal(off.tones,0);assert.equal(off.vibrations,0);
  const still=inbox(t,{reduce:true});
  await still.api.refresh();await still.act();
  assert.equal(still.tones,3);assert.equal(still.vibrations,0);
  assert.equal(still.button.classList.contains('notification-arrived'),false);
  const hidden=inbox(t);hidden.hidden=true;
  await hidden.api.refresh();await hidden.act();assert.equal(hidden.tones,0);
  hidden.hidden=false;await hidden.api.refresh();assert.equal(hidden.tones,3);
});
test('sign-out discards queued and in-flight notices and a new account uses its own receipt',async t=>{
  const f=inbox(t);await f.api.refresh();
  let resolveOld;
  const oldReply=f.reply();
  f.w.supabaseClient.rpc=()=>new Promise(resolve=>{resolveOld=resolve;});
  const stale=f.api.refresh();
  f.auth(false);await tick();await f.act();
  assert.equal(f.tones,0);assert.equal(f.d.querySelectorAll('article').length,0);
  f.items=[gift(2)];
  f.w.supabaseClient.rpc=async()=>f.reply();
  f.auth(true);await tick();
  resolveOld(oldReply);await stale;
  assert.equal(f.d.querySelector('article').dataset.notificationKey,gift(2).id);
  assert.equal(f.tones,0);await f.act();assert.equal(f.tones,3);
  assert.equal(f.w.localStorage.getItem('match_notification_rang_'+gift().id),null);
  assert.equal(f.w.localStorage.getItem('match_notification_rang_'+gift(2).id),'1');
});
test('gift title and message follow all 15 app languages without mutating server data or replaying the bell',async t=>{
  const f=inbox(t);
  await f.api.refresh();await f.act();
  const bodies=new Set();
  for(const lang of ['en','pt-BR','es','fr','de','it','tr','ru','ar','hi','id','ja','ko','zh','zh-TW']){
    f.w.MATCH_LANG=lang;await f.act('matchapp:langchange');
    const row=f.d.querySelector('.matchapp-notification-copy');
    assert.match(row.querySelector('strong').textContent,/2027/);
    const body=row.querySelector('span').textContent;
    assert.match(body,/30/);bodies.add(body);
    if(lang==='pt-BR')assert.match(body,/30 créditos grátis/);
  }
  assert.equal(bodies.size,15);
  assert.equal(f.items[0].title,'Server title');
  assert.equal(f.tones,3);
});
