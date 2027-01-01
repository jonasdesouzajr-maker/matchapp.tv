/* Adult browser install discovery. Home's shared masthead owns one static
   Android download header. Without that masthead, Apple/desktop remain
   notification-bell only and Android retains its bounded legacy invitation. */
(function(){
  'use strict';
  if(window.__maBrowserInstallOffer)return;
  window.__maBrowserInstallOffer=true;

  const VISITS='matchapp_install_prompt_visits_v2';
  const MAX_VISITS=2;
  const PLAY='https://play.google.com/store/apps/details?id=com.jonas.papercup';
  const DELAY=1100;
  const FEATURE_DISMISSED='matchapp_play_banner_dismissed_v1';
  function useFeaturedHomePlay(){
    if(!android()||/Android TV|GoogleTV|AFT[\w]+|Smart-TV|; wv\)/i.test(navigator.userAgent||''))return false;
    try{return localStorage.getItem(FEATURE_DISMISSED)!=='1';}catch(_){return true;}
  }
  let queued=false,completed=false,homePlay=null,homePlayClaimed=false,homeInstallConfirmed=false;

  function nativeShell(){
    return /MatchAppTVAndroid|MatchAppAiAndroid|MatchAppAiKidsAndroid/i.test(navigator.userAgent||'') ||
      document.documentElement.matches('.matchapp-android, .matchapp-ai-android') ||
      Boolean(window.MatchAppNativeAuth || window.MatchAppFx);
  }
  function standalone(){
    return navigator.standalone===true ||
      !!(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);
  }
  function android(){
    return /Android/i.test(navigator.userAgent||'')&&!nativeShell();
  }
  function apple(){
    const ua=navigator.userAgent||'';
    const ipad=/Macintosh/i.test(ua)&&Number(navigator.maxTouchPoints||0)>1;
    const ios=/iPhone|iPad|iPod/i.test(ua)||ipad;
    const mac=/Macintosh|Mac OS X/i.test(ua)&&!ios;
    return {ios,mac};
  }
  function home(){
    return document.body?.classList.contains('page-home')&&(location.pathname==='/'||location.pathname==='/index.html');
  }
  function installed(){
    return standalone()||nativeShell()||
      !!(window.matchAppInstallState&&window.matchAppInstallState.isInstalled&&window.matchAppInstallState.isInstalled());
  }
  async function relatedInstalled(){
    if(typeof navigator.getInstalledRelatedApps!=='function')return false;
    try{
      const apps=await Promise.race([
        navigator.getInstalledRelatedApps(),
        new Promise(resolve=>setTimeout(()=>resolve([]),1400))
      ]);
      return Array.isArray(apps)&&apps.some(app=>
        (app.platform==='play'&&app.id==='com.jonas.papercup')||
        (app.platform==='webapp'&&(app.id==='https://matchapp.tv/'||/manifest(?:-pt-br)?\.json$/i.test(String(app.url||''))))
      );
    }catch(_){return false;}
  }
  function locale(){
    const raw=String(window.MATCH_LANG||document.documentElement.lang||navigator.language||'en').toLowerCase();
    return raw.startsWith('pt')?'pt-BR':'en';
  }
  const DESKTOP_PLAY_COPY={
  "en": [
    "Get MatchApp Ai on Google Play",
    "Use MatchApp Ai on your Android phone or tablet. Open the official Google Play listing to download the app."
  ],
  "pt-BR": [
    "Baixe o MatchApp Ai no Google Play",
    "Use o MatchApp Ai no seu celular ou tablet Android. Abra a página oficial no Google Play para baixar o app."
  ],
  "es": [
    "Descarga MatchApp Ai en Google Play",
    "Usa MatchApp Ai en tu teléfono o tableta Android. Abre la página oficial de Google Play para descargar la app."
  ],
  "fr": [
    "Téléchargez MatchApp Ai sur Google Play",
    "Utilisez MatchApp Ai sur votre téléphone ou tablette Android. Ouvrez la fiche officielle Google Play pour télécharger l’application."
  ],
  "de": [
    "MatchApp Ai bei Google Play herunterladen",
    "Nutze MatchApp Ai auf deinem Android-Smartphone oder -Tablet. Öffne den offiziellen Google-Play-Eintrag, um die App herunterzuladen."
  ],
  "it": [
    "Scarica MatchApp Ai da Google Play",
    "Usa MatchApp Ai sul tuo telefono o tablet Android. Apri la pagina ufficiale di Google Play per scaricare l’app."
  ],
  "tr": [
    "MatchApp Ai uygulamasını Google Play’den indirin",
    "MatchApp Ai uygulamasını Android telefonunuzda veya tabletinizde kullanın. İndirmek için resmi Google Play sayfasını açın."
  ],
  "ru": [
    "Скачайте MatchApp Ai в Google Play",
    "Пользуйтесь MatchApp Ai на телефоне или планшете Android. Откройте официальную страницу Google Play, чтобы скачать приложение."
  ],
  "ar": [
    "نزّل MatchApp Ai من Google Play",
    "استخدم MatchApp Ai على هاتفك أو جهازك اللوحي بنظام Android. افتح الصفحة الرسمية على Google Play لتنزيل التطبيق."
  ],
  "hi": [
    "Google Play से MatchApp Ai डाउनलोड करें",
    "अपने Android फ़ोन या टैबलेट पर MatchApp Ai इस्तेमाल करें। ऐप डाउनलोड करने के लिए Google Play की आधिकारिक सूची खोलें।"
  ],
  "id": [
    "Unduh MatchApp Ai di Google Play",
    "Gunakan MatchApp Ai di ponsel atau tablet Android Anda. Buka halaman resmi Google Play untuk mengunduh aplikasi."
  ],
  "ja": [
    "Google Play で MatchApp Ai をダウンロード",
    "Android スマートフォンやタブレットで MatchApp Ai を使えます。Google Play の公式ページを開いてアプリをダウンロードしてください。"
  ],
  "ko": [
    "Google Play에서 MatchApp Ai 다운로드",
    "Android 휴대전화나 태블릿에서 MatchApp Ai를 사용하세요. Google Play 공식 페이지를 열어 앱을 다운로드하세요."
  ],
  "zh": [
    "从 Google Play 下载 MatchApp Ai",
    "在 Android 手机或平板电脑上使用 MatchApp Ai。打开 Google Play 官方页面下载应用。"
  ], "zh-TW": ["從 Google Play 下載 MatchApp Ai","在 Android 手機或平板電腦上使用 MatchApp Ai。開啟 Google Play 官方頁面下載應用。"]
};
  function playLocale(){
    const raw=String(window.MATCH_LANG||document.documentElement.lang||navigator.language||'en').toLowerCase().replace(/_/g,'-');
    const lang=raw.startsWith('pt')?'pt-BR':(globalThis.MatchAppHanLocale?.normalize(raw) ||
      (/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(raw)?'zh-TW':raw.split('-')[0]));
    return DESKTOP_PLAY_COPY[lang]?lang:'en';
  }
  function desktopPlayCopy(){
    const lang=playLocale(),text=DESKTOP_PLAY_COPY[lang];
    return {lang,title:text[0],body:text[1]};
  }
  const HOME_PLAY_TITLE={
    en:'Get the Android app','pt-BR':'Baixe o app Android',es:'Descarga la app Android',fr:'Téléchargez l’app Android',
    de:'Android-App herunterladen',it:'Scarica l’app Android',tr:'Android uygulamasını indir',ru:'Скачать приложение Android',
    ar:'نزّل تطبيق Android',hi:'Android ऐप डाउनलोड करें',id:'Unduh aplikasi Android',
    ja:'Androidアプリをダウンロード',ko:'Android 앱 다운로드',zh:'下载 Android 应用','zh-TW':'下載 Android 應用'
  };
  function homePlayCopy(){
    if(!homePlay)return;
    const c=desktopPlayCopy();
    homePlay.lang=c.lang;homePlay.dir=c.lang==='ar'?'rtl':'ltr';
    homePlay.setAttribute('aria-label',c.title);
    homePlay.querySelector('strong').textContent=HOME_PLAY_TITLE[c.lang];
    const featured=homePlay.classList.contains('ma-play-featured');
    homePlay.querySelector('.ma-home-play-description').textContent=featured
      ? ({en:'Immersive view. No web banners.', 'pt-BR':'Tela imersiva, sem banners da web.'}[c.lang]||'MatchApp Ai · Android')
      : 'MatchApp Ai · Android';
    const link=homePlay.querySelector('a');link.setAttribute('aria-label',c.title);
    const badge=link.querySelector('img');badge.alt=c.title;
    badge.src=c.lang==='pt-BR'
      ? '/assets/brand/google-play-badge-pt-br.png' : '/assets/brand/google-play-badge-en.png';
    homePlay.querySelector('.ma-play-close')?.setAttribute('aria-label',CLOSE[c.lang]);
    window.MatchAppReferenceHeader?.measure?.();
  }
  function removeHomePlayHeader(){
    if(!homePlay)return;
    homePlay.remove();homePlay=null;
    window.MatchAppReferenceHeader?.measure?.();
  }
  function mountHomePlayHeader(masthead){
    if(homeInstallConfirmed||installed()||!home()||!masthead.isConnected)return;
    if(homePlay?.isConnected){homePlayCopy();return;}
    const box=document.createElement('aside');box.id='ma-home-play-header';
    box.setAttribute('role','region');box.setAttribute('data-ma-pill-exclude','');
    const icon=document.createElement('img');icon.className='ma-home-play-icon ma-brand-orb';
    icon.src='/assets/brand/matchapp-icon-approved.png';icon.alt='';icon.width=44;icon.height=44;icon.decoding='async';
    const copy=document.createElement('div');copy.className='ma-home-play-copy';
    const title=document.createElement('strong');title.id='ma-home-play-title';
    const description=document.createElement('span');description.className='ma-home-play-description';
    copy.append(title,description);
    const link=document.createElement('a');link.className='ma-home-play-link';
    link.href=PLAY;link.target='_blank';link.rel='noopener noreferrer';
    const badge=document.createElement('img');badge.className='ma-home-play-badge';
    badge.src='/assets/brand/google-play-badge-en.png';badge.width=129;badge.height=50;badge.decoding='async';
    link.append(badge);box.append(icon,copy,link);homePlay=box;
    if(useFeaturedHomePlay()){
      box.classList.add('ma-play-featured');
      const popcorn=document.createElement('img');popcorn.className='ma-play-popcorn';
      popcorn.src='/assets/brand/play-banner-popcorn.svg';popcorn.alt='';popcorn.width=30;popcorn.height=30;
      copy.prepend(popcorn);
      const close=document.createElement('button');close.className='ma-play-close';
      close.type='button';close.textContent='×';
      close.addEventListener('click',()=>{
        try{localStorage.setItem(FEATURE_DISMISSED,'1');}catch(_){}
        if(document.activeElement===close)link.focus({preventScroll:true});
        close.remove();popcorn.remove();box.classList.remove('ma-play-featured');homePlayCopy();
      });
      box.append(close);
    }
    homePlayCopy();masthead.prepend(box);
    window.MatchAppReferenceHeader?.measure?.();
  }
  function startHomePlayHeader(){
    const masthead=document.getElementById('ma-reference-header');
    if(!home()||!masthead||installed())return false;
    // Claim Home before asynchronous installation detection. Other promotion
    // owners yield to this script, so no floating prompt or reminder is queued.
    homePlayClaimed=true;completed=true;clearTimeout(bubbleTimer);
    document.getElementById('ma-smart-play-prompt')?.remove();
    document.addEventListener('matchapp:langchange',homePlayCopy);
    window.addEventListener('storage',event=>{if(event.key==='match_lang')homePlayCopy();});
    if(typeof navigator.getInstalledRelatedApps==='function'){
      void relatedInstalled().then(found=>{
        if(found){homeInstallConfirmed=true;removeHomePlayHeader();return;}
        mountHomePlayHeader(masthead);
      });
    }else mountHomePlayHeader(masthead);
    return true;
  }
  const CLOSE={en:'Close', 'pt-BR':'Fechar',es:'Cerrar',fr:'Fermer',de:'Schließen',it:'Chiudi',tr:'Kapat',ru:'Закрыть',ar:'إغلاق',hi:'बंद करें',id:'Tutup',ja:'閉じる',ko:'닫기',zh:'关闭', "zh-TW": "關閉"};
  const SESSION='matchapp_play_bubble_session_v1';
  let bubble=null,bubbleTimer=null,bubbleStarted=false;
  let session={count:0,next:0,stopped:false};
  try{const saved=JSON.parse(sessionStorage.getItem(SESSION));if(saved&&Number.isInteger(saved.count)&&saved.count>=0&&saved.count<=3&&Number.isFinite(saved.next))session={count:saved.count,next:saved.next,stopped:saved.stopped===true};}catch(_){}
  function persist(){try{sessionStorage.setItem(SESSION,JSON.stringify(session));}catch(_){} }
  function busy(){
    return document.visibilityState==='hidden'||window.innerHeight<420||
      [...document.querySelectorAll('dialog[open],[role="dialog"]:not([hidden])')].some(node=>{
        for(let current=node;current;current=current.parentElement){const style=getComputedStyle(current);if(current.hidden||style.display==='none'||style.visibility==='hidden')return false;}
        return true;
      })||
      !!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  }
  function bubbleCopy(){
    if(!bubble)return;
    const raw=String(window.MATCH_LANG||document.documentElement.lang||'en').toLowerCase();
    const lang=raw.startsWith('pt')?'pt-BR':(globalThis.MatchAppHanLocale?.normalize(raw) || raw.split('-')[0]),c=desktopPlayCopy();
    bubble.lang=lang;bubble.dir=lang==='ar'?'rtl':'ltr';
    bubble.querySelector('strong').textContent=window.MatchAppPlayHeadline?.(lang) || c.title;
    bubble.querySelector('p').textContent=c.body;
    bubble.querySelector('button').setAttribute('aria-label',CLOSE[lang]||CLOSE.en);
    bubble.querySelector('a').setAttribute('aria-label',c.title);
    if(bubble.isConnected&&!fitBubble(bubble))dismissBubble();
  }
  function fitBubble(box){
    // Measure the actual chrome, including translated/user-scaled headers.
    // Keep both actions visible; a short invitation may omit its helper copy.
    const masthead=document.getElementById('ma-reference-header');
    if (masthead) {
      if (box.parentElement !== masthead) masthead.append(box);
      box.querySelector('p').hidden=true;
      const dock=document.querySelector('.ma-cinema-dock,.ma-reference-dock');
      const dockTop=dock?.getBoundingClientRect().top;
      return masthead.getBoundingClientRect().bottom + 44 < (dockTop > 0 ? dockTop : innerHeight);
    }
    if(!box.getBoundingClientRect().height)return true;
    const headerBottom=Math.max(0,...[...document.querySelectorAll('.app-header,#ma-reference-header')]
      .map(node=>node.getBoundingClientRect()).filter(r=>r.height>0).map(r=>r.bottom));
    const dockTop=Math.min(innerHeight,...[...document.querySelectorAll('.ma-cinema-dock,.ma-reference-dock')]
      .map(node=>node.getBoundingClientRect()).filter(r=>r.height>0&&r.top>=0).map(r=>r.top));
    const available=Math.floor(dockTop-headerBottom-16),body=box.querySelector('p');
    box.style.bottom=Math.max(18,innerHeight-dockTop+8)+'px';
    box.style.maxHeight=Math.max(0,available)+'px';
    body.hidden=false;body.style.removeProperty('display');
    if(box.scrollHeight>box.clientHeight+1){body.hidden=true;body.style.setProperty('display','none','important');}
    const r=box.getBoundingClientRect();
    return available>0&&box.scrollHeight<=box.clientHeight+1&&r.top>=headerBottom+8&&
      r.bottom<=dockTop-8+.5&&r.left>=0&&r.right<=innerWidth;
  }
  function bubbleTargetsReachable(box){
    if(typeof document.elementFromPoint!=='function')return true;
    return [...box.querySelectorAll('button,a')].every(control=>{
      const r=control.getBoundingClientRect();
      return r.width>=44&&r.height>=44&&control.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    });
  }
  function dismissBubble(stop=false){
    if(!bubble)return;
    const close=bubble.querySelector('button'),restore=document.activeElement===close;
    bubble.remove();bubble=null;
    session.stopped=stop||session.count>=3;
    session.next=Date.now()+5*60*1000;
    persist();
    if(restore)document.querySelector('.app-header a[href="/"]')?.focus({preventScroll:true});
    scheduleBubble();
  }
  function scheduleBubble(){
    clearTimeout(bubbleTimer);
    if(homePlayClaimed||session.stopped||(session.count>=3&&session.next>0)||installed())return;
    bubbleTimer=setTimeout(showBubble,Math.max(0,session.next-Date.now()));
  }
  function showBubble(){
    if(homePlayClaimed||bubble||session.stopped||(session.count>=3&&session.next>0)||!home()||installed())return;
    if(busy()){bubbleTimer=setTimeout(showBubble,15000);return;}
    const box=document.createElement('aside');box.id='ma-install-offer';box.setAttribute('role','region');
    box.style.maxHeight='calc(100dvh - 110px - env(safe-area-inset-bottom,0px))';
    box.setAttribute('aria-labelledby','ma-play-invitation-title');
    const head=document.createElement('div');head.className='ma-offer-head';head.style.paddingRight='0';head.style.paddingInlineEnd='44px';
    const copy=document.createElement('div'),title=document.createElement('strong'),body=document.createElement('p');
    title.id='ma-play-invitation-title';title.className='ma-offer-title';body.className='ma-offer-description';
    copy.append(title,body);head.append(copy);
    const close=document.createElement('button');close.type='button';close.className='ma-offer-close';close.textContent='×';close.style.minWidth=close.style.minHeight='44px';
    close.addEventListener('click',()=>dismissBubble());
    const actions=document.createElement('div');actions.className='ma-offer-actions';actions.style.gridTemplateColumns='1fr';
    const link=document.createElement('a');link.className='ma-offer-play';link.href=PLAY;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Google Play';
    link.addEventListener('click',()=>dismissBubble(true));actions.append(link);box.append(head,close,actions);
    bubble=box;bubbleCopy();box.style.visibility='hidden';(document.getElementById('ma-reference-header') || document.body).append(box);
    if(!fitBubble(box)){box.remove();bubble=null;bubbleTimer=setTimeout(showBubble,15000);return;}
    box.style.removeProperty('visibility');
    if(!bubbleTargetsReachable(box)){box.remove();bubble=null;bubbleTimer=setTimeout(showBubble,15000);return;}
    if(session.count===0||session.next>0)session.count++;session.next=0;persist();
  }
  function startAndroidBubble(){
    if(!/\bMobile\b/i.test(navigator.userAgent||'')||/\bTablet\b/i.test(navigator.userAgent||'')||bubbleStarted)return;bubbleStarted=true;scheduleBubble();
    document.addEventListener('matchapp:langchange',bubbleCopy);
    document.addEventListener('focusin',()=>{if(bubble&&busy())dismissBubble();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&bubble&&!busy())dismissBubble();});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!bubble)scheduleBubble();});
    window.addEventListener('resize',()=>{if(bubble&&(busy()||!fitBubble(bubble)))dismissBubble();else if(!bubble)scheduleBubble();});
    document.fonts?.addEventListener?.('loadingdone',()=>{if(bubble&&!fitBubble(bubble))dismissBubble();});
    // Decorative animation and poster hydration do not change the invitation's
    // available space. Only remeasure when its header, dock or viewport changes.
    const chromeSelector='.app-header,#ma-reference-header,.ma-cinema-dock,.ma-reference-dock';
    const dialogSelector='dialog,[role="dialog"]';
    let frame=0;
    function checkBubble(){
      if(!bubble || frame)return;
      frame=(typeof requestAnimationFrame==="function"?requestAnimationFrame:setTimeout)(()=>{
        frame=0;
        if(bubble && (installed() || busy() || !fitBubble(bubble)))dismissBubble(installed());
      });
    }
    function dialogChanged(){
      if(bubble && busy())dismissBubble();
      else checkBubble();
    }
    const chromeResize=typeof ResizeObserver==='function'?new ResizeObserver(checkBubble):null;
    document.querySelectorAll(chromeSelector).forEach(node=>chromeResize?.observe(node));
    new MutationObserver(records=>{
      for(const record of records){
        if(bubble && (record.target===bubble || bubble.contains(record.target)))continue;
        if(record.type==='attributes'){
          if(bubble && (record.target.matches(dialogSelector)||record.target.querySelector(dialogSelector)))dialogChanged();
          else if(record.target.matches(chromeSelector))checkBubble();
          continue;
        }
        for(const node of record.addedNodes){
          if(node.nodeType!==1)continue;
          if(node.matches(chromeSelector)){chromeResize?.observe(node);checkBubble();}
          node.querySelectorAll(chromeSelector).forEach(el=>{chromeResize?.observe(el);checkBubble();});
          if(bubble && (node.matches(dialogSelector)||node.querySelector(dialogSelector)))dialogChanged();
        }
        for(const node of record.removedNodes)if(node.nodeType===1 && node.matches(chromeSelector))checkBubble();
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','aria-expanded','style','class']});
  }
  function copy(kind,visit){
    if(kind==='desktop')return desktopPlayCopy();
    const pt=locale()==='pt-BR';
    if(kind==='android')return pt?{
      title:'Baixe o MatchApp Ai no Google Play',
      body:(visit===1?'O app oficial do MatchApp Ai já está disponível. ':'Último lembrete: ')+
        'toque aqui para baixar pelo Google Play — sem instalar pelo navegador.'
    }:{
      title:'Get MatchApp Ai on Google Play',
      body:(visit===1?'The official MatchApp Ai Android app is ready. ':'One last reminder: ')+
        'tap here to download it from Google Play instead of installing from the browser.'
    };
    if(kind==='ios')return pt?{
      title:'Adicione o MatchApp Ai à Tela de Início',
      body:(visit===1?'Tenha acesso mais rápido no iPhone ou iPad. ':'Último lembrete: ')+
        'toque aqui para ver como adicionar o MatchApp Ai à Tela de Início.'
    }:{
      title:'Add MatchApp Ai to your Home Screen',
      body:(visit===1?'Get faster access on your iPhone or iPad. ':'One last reminder: ')+
        'tap here for the real Add to Home Screen steps.'
    };
    return pt?{
      title:'Adicione o MatchApp Ai ao seu Mac',
      body:(visit===1?'Abra o MatchApp Ai como um app no Mac. ':'Último lembrete: ')+
        'toque aqui para usar a opção Adicionar ao Dock/Apps do navegador.'
    }:{
      title:'Add MatchApp Ai to your Mac',
      body:(visit===1?'Open MatchApp Ai like an app on your Mac. ':'One last reminder: ')+
        'tap here for the browser Add to Dock / app steps.'
    };
  }
  function readVisits(){try{return Math.max(0,Number(localStorage.getItem(VISITS)||0)||0)}catch(_){return 0}}
  function writeVisits(value){try{localStorage.setItem(VISITS,String(value))}catch(_){}}
  function pushWhenReady(item,nextVisit,attempt){
    const api=window.MatchNotifications;
    if(api&&typeof api.pushLocal==='function'){
      if(api.pushLocal(item)!==false)writeVisits(nextVisit);
      completed=true;
      return;
    }
    if(attempt<20)setTimeout(()=>pushWhenReady(item,nextVisit,attempt+1),100);
  }
  async function notify(){
    if(completed||!home()||installed())return;
    const a=apple();
    const device=android()?'android':a.ios?'ios':a.mac?'mac':'desktop';
    if(!device)return;
    if(await relatedInstalled()||installed())return;
    if(device==='android'){startAndroidBubble();return;}
    const current=readVisits();
    if(current>=MAX_VISITS)return;
    const visit=current+1;
    const c=copy(device,visit);
    pushWhenReady({
      id:'install-prompt:'+device+':'+visit,
      localKey:'install-prompt-v2-'+device+'-'+visit,
      kind:'install',
      title:c.title,
      body:c.body,
      action:device==='desktop'?'open':'install',
      href:device==='android'||device==='desktop'?PLAY:'',
      createdAt:new Date().toISOString(),
      payload:{installPrompt:true,platform:device,visit}
    },visit,0);
  }
  function boot(){
    document.getElementById('ma-install-offer')?.remove();
    document.getElementById('ma-install-chip')?.remove();
    document.getElementById('chrome-install-card')?.remove();
    if(queued||completed||!home()||installed())return;
    if(startHomePlayHeader())return;
    queued=true;
    setTimeout(()=>{queued=false;void notify();},DELAY);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('appinstalled',()=>{homeInstallConfirmed=true;removeHomePlayHeader();completed=true;session.stopped=true;clearTimeout(bubbleTimer);dismissBubble(true);persist();});
  window.addEventListener('matchapp:installstate',()=>{if(installed()){homeInstallConfirmed=true;removeHomePlayHeader();completed=true;clearTimeout(bubbleTimer);dismissBubble(true);}});
})();
