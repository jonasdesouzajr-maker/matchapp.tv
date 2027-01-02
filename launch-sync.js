// Installed web launches only. The existing content readers own their data and validation.
(() => {
  'use strict';
  const kids=/^\/kids\/(index\.html)?$/.test(location.pathname);
  if (!kids && !/^\/(index\.html)?$/.test(location.pathname)) return;
  if (/MatchApp(?:TV|Ai)Android/i.test(navigator.userAgent) || window.MATCHAPP_ANDROID ||
      !(navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches ||
        window.matchMedia?.('(display-mode: fullscreen)').matches)) return;
  const url=new URL(location.href);
  if (url.hash || [...url.searchParams.keys()].some(k=>!['utm_source','source','lang','launchRev','pwa'].includes(k))) return;
  const lang=String(window.MATCH_LANG||document.documentElement.lang||navigator.language).split('-')[0];
  const [checking,ready,partial,skip]=({
    pt:['Atualizando conteúdo','Tudo pronto','Algumas atualizações estão pendentes','Pular'],
    es:['Actualizando contenido','Todo listo','Quedan actualizaciones pendientes','Saltar'],
    fr:['Mise à jour','Prêt','Mise à jour partielle','Passer'],
    de:['Inhalte werden aktualisiert','Bereit','Einige Updates stehen aus','Überspringen'],
    it:['Aggiornamento contenuti','Pronto','Aggiornamenti in sospeso','Salta'],
    tr:['İçerik güncelleniyor','Hazır','Bazı güncellemeler bekliyor','Atla'],
    ru:['Обновляем контент','Готово','Некоторые обновления отложены','Пропустить'],
    ar:['تحديث المحتوى','جاهز','بعض التحديثات معلّقة','تخطي'],
    hi:['सामग्री अपडेट हो रही है','तैयार','कुछ अपडेट बाकी हैं','छोड़ें'],
    id:['Memperbarui konten','Siap','Sebagian pembaruan tertunda','Lewati'],
    ja:['コンテンツを更新中','準備完了','一部の更新は保留中です','スキップ'],
    ko:['콘텐츠 업데이트 중','준비 완료','일부 업데이트 대기 중','건너뛰기'],
    zh:['正在更新内容','准备就绪','部分更新待完成','跳过']
  })[lang]||['Refreshing content','Ready','Some updates are pending','Skip'];
  const pending=new Set(kids?['layout','page','art','links']:['layout','page','titles','music','news']);
  const total=pending.size;
  const panel=document.createElement('section');
  panel.id='matchapp-launch-sync';
  panel.setAttribute('aria-label',kids?'MatchApp Ai Kids':'MatchApp Ai');
  const accent=kids?'#6cf5e6':'#ffd574';
  panel.style.cssText='position:fixed;inset:0;z-index:2147483646;display:grid;place-content:center;text-align:center;justify-items:center;gap:14px;background:radial-gradient(ellipse at 50% 28%,'+(kids?'#422180':'#32224f')+',#100929 55%,#080619);color:white;font:500 15px/1.45 system-ui,sans-serif;padding:16px';
  const icon=document.createElement('img');
  icon.alt='';
  icon.src=kids?'/kids/kids-logo-sm.jpeg':'/assets/brand/matchapp-official-icon-192.png';
  icon.style.cssText='width:min(25vh,98px);aspect-ratio:1;object-fit:cover;border-radius:'+(kids?'50%':'24%')+';box-shadow:0 6px 44px #c69cff30';
  const title=document.createElement('strong');
  title.textContent=kids?'MatchApp Ai Kids':'MatchApp Ai';
  title.style.cssText='color:'+accent+';font:750 23px/1.2 system-ui,sans-serif';
  const bar=document.createElement('progress');
  bar.max=total;
  bar.value=0;
  bar.setAttribute('aria-label',checking);
  bar.style.cssText='accent-color:'+accent+';width:min(76vw,332px);height:15px';
  const status=document.createElement('span');
  status.setAttribute('role','status');
  status.dir='auto';
  let failed=false, visible=false, stopped=false, timer, observer, started=0;
  function hide(){
    stopped=true;
    clearTimeout(timer);
    observer?.disconnect();
    panel.remove();
  }
  function paint(){
    if(!visible || stopped) return;
    bar.value=total-pending.size;
    status.textContent=pending.size?checking+' · '+bar.value+'/'+total:failed?partial:ready;
    if(!pending.size) {
      clearTimeout(timer);
      timer=setTimeout(hide,Math.max(failed?900:320,640-(Date.now()-started)));
    }
  }
  function done(key,ok=true){
    if(stopped || !pending.delete(key)) return;
    if(!ok) failed=true;
    paint();
  }
  window.MatchLaunch={done};
  window.addEventListener('pagehide',hide,{once:true});
  function show(){
    if(stopped || visible) return;
    visible=true;
    started=Date.now();
    panel.replaceChildren(icon,title,bar,status);
    document.documentElement.append(panel);
    timer=setTimeout(()=>{
      if(pending.size) {
        stopped=true;
        status.textContent=partial;
        timer=setTimeout(hide,720);
      }
    },4500);
    paint();
  }
  function kidsIntro(){
    const key='matchapp-kids-intro-seen-v1';
    try{
      if(localStorage.getItem(key) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return show();
      localStorage.setItem(key,'1');
    }catch(_){return show();}
    const video=document.createElement('video');
    const button=document.createElement('button');
    button.type='button';
    button.textContent=skip;
    button.style.cssText='background:#251e49;color:white;border:1px solid #aa9cfe;padding:12px 22px;border-radius:30px;font:600 16px system-ui';
    video.style.cssText='width:min(80vw,64vh,480px);border-radius:50%';
    video.muted=true;
    video.playsInline=true;
    video.src='/kids/kids-launch.mp4';
    panel.append(video,button);
    document.documentElement.append(panel);
    function finish(){
      if(visible || stopped) return;
      clearTimeout(timer);
      video.pause();
      show();
    }
    button.onclick=video.onended=video.onerror=finish;
    timer=setTimeout(finish,4800);
    try{video.play().catch(finish);}catch(_){finish();}
  }
  const intro=document.getElementById('matchapp-launch-intro');
  if(kids) kidsIntro();
  else if(intro){
    observer=new MutationObserver(()=>{
      if(!intro.isConnected){observer.disconnect();show();}
    });
    observer.observe(intro.parentNode,{childList:true});
  } else {
    document.getElementById('matchapp-launch-transition')?.remove();
    show();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>done('page'),{once:true});
  else done('page');
  // Compare only same-origin staged versions. One fresh navigation per changed layout.
  async function layout(){
    const current=document.querySelector('meta[name="matchapp-launch"]')?.content;
    if(!current) return done('layout',false);
    try{
      const r=await fetch('/launch-version.json',{cache:'no-store',credentials:'omit',redirect:'error'});
      if(!r.ok) throw Error();
      const next=(await r.json())[kids?'kids':'home'];
      if(!/^[0-9a-f]{16}$/.test(next)) throw Error();
      if(current===next) return done('layout');
      if(stopped || url.searchParams.has('launchRev') || location.href!==url.href ||
        document.querySelector('input:focus,textarea:focus,[contenteditable]:focus')) return done('layout',false);
      url.searchParams.set('launchRev',next);
      location.replace(url.href);
    }catch(_){done('layout',false);}
  }
  layout();
})();
