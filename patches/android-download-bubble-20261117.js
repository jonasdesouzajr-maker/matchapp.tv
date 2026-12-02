/* Persistent Android smartphone Play Store prompt — 2026-11-30
   Appears periodically or after engagement while browsing the web version.
   Fixed in the viewport; stays until dismissed, with shared five-minute reminders.
   Official logo + artwork, strong CTA, dismissible with X.
   Does not touch AdSense, matching logic, or protected systems. */
(function () {
  'use strict';
  if (window.top !== window) return;
  if (/MatchApp(?:TV|Ai(?:Kids)?)Android\//.test(navigator.userAgent)) return;
  if (/^\/(kids|private-voice|oauth)(\/|$)|^\/(callback|confirm)\.html$/.test(location.pathname)) return;
  if (document.getElementById('ma-smart-play-prompt')) return;
  // Home already owns a localized, accessibility-tested Google Play invitation.
  // Keep a single CTA owner; this richer prompt serves Explore and other adult pages.
  if (/^\/(?:index\.html)?$/.test(location.pathname) &&
      document.querySelector('script[data-browser-install-offer="1"]')) return;

  const STORE = 'https://play.google.com/store/apps/details?id=com.jonas.papercup';
  const ICON = '/assets/brand/matchapp-ai-icon-192.png';
  const KEY = 'matchapp_play_bubble_session_v1';
  const MAX_SHOWS = 3;
  const COOLDOWN = 5 * 60 * 1000;

  let state = { count: 0, next: 0, stopped: false };
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    if (Number.isInteger(saved.count) && saved.count >= 0) state.count = Math.min(MAX_SHOWS, saved.count);
    if (Number.isFinite(saved.next)) state.next = saved.next;
    state.stopped = saved.stopped === true;
  } catch (_) {}

  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} }
  function now() { return Date.now(); }
  function isAndroid() { const ua=navigator.userAgent||''; return /Android/i.test(ua) && /\bMobile\b/i.test(ua) && !/\bTablet\b|;\s*wv\)|MatchApp|Papercup/i.test(ua); }
  function installed(){return navigator.standalone===true || !!window.matchMedia?.('(display-mode: standalone)').matches || !!window.matchAppInstallState?.isInstalled?.();}
  function exhausted(){return state.stopped || (state.count>=MAX_SHOWS && state.next>0);}
  if (!isAndroid() || installed()) return; // Focus on Android web visitors

  let clicks = 0;
  let timer = null;
  let shown = false;

  function hasVisibleDialog() {
    // Hidden modal shells remain in the live page DOM with role="dialog".
    // Only a dialog that is actually visible should suppress the promotion.
    const candidates = document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden])');
    return Array.from(candidates).some(dialog => {
      for (let node = dialog; node && node.nodeType === 1; node = node.parentElement) {
        if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return false;
        const style = window.getComputedStyle(node);
        const opacity = Number.parseFloat(style.opacity);
        if (style.display === 'none' || style.visibility === 'hidden' ||
            style.visibility === 'collapse' || (Number.isFinite(opacity) && opacity <= 0)) return false;
      }
      return true;
    });
  }

  function canShow() {
    return !exhausted() && !installed() && now() >= state.next && !shown && !busy();
  }

  function busy() {
    return document.visibilityState !== 'visible' || window.innerHeight < 420 ||
      hasVisibleDialog() || !!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  }
  function place(bubble) {
    const masthead=document.getElementById('ma-reference-header');
    if (masthead) {
      if (bubble.parentElement !== masthead) masthead.append(bubble);
      bubble.hidden=busy();
      return;
    }
    const dockTop=Math.min(window.innerHeight,...Array.from(document.querySelectorAll('.ma-cinema-dock,.ma-reference-dock')).map(el=>el.getBoundingClientRect()).filter(r=>r.height>0&&r.top>=0).map(r=>r.top));
    const headerBottom=Math.max(0,...Array.from(document.querySelectorAll('.app-header,#ma-reference-header')).map(el=>el.getBoundingClientRect()).filter(r=>r.height>0).map(r=>r.bottom));
    bubble.style.top='max('+headerBottom+'px, env(safe-area-inset-top, 0px))';
    bubble.style.bottom='auto';
    const rect=bubble.getBoundingClientRect();
    bubble.style.visibility=busy()||rect.height>0&&rect.bottom>dockTop?'hidden':'visible';
  }

  function show() {
    if (!canShow() || document.getElementById('ma-smart-play-prompt')) return;
    shown = true;
    if (state.count===0 || state.next>0) state.count++;
    state.next=0;
    save();
    const bubble = document.createElement('aside');
    bubble.id = 'ma-smart-play-prompt';
    bubble.setAttribute('role', 'complementary');
    bubble.setAttribute('aria-label', 'Download the official MatchApp Ai Android app');
    bubble.innerHTML = `
      <button type="button" class="ma-spp-close" aria-label="Close">×</button>
      <div class="ma-spp-art">
        <img src="${ICON}" alt="MatchApp Ai official app icon" width="56" height="56">
        <div class="ma-spp-playbadge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22"><path fill="#4285F4" d="M3.6 2.4c-.4.3-.6.8-.6 1.4v16.4c0 .6.2 1.1.6 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1z"/><path fill="#34A853" d="M16.4 14.1l-3.5-3.5v-.2l3.5-3.5.1.1 4.1 2.3c1.2.7 1.2 1.8 0 2.5l-4.1 2.3-.1 0z"/><path fill="#FBBC04" d="M16.5 14.1l-3.6-3.6L3.6 21.6c.4.4 1.1.5 1.8.1l11.1-7.6z"/><path fill="#EA4335" d="M16.5 9.9L5.4 2.3c-.7-.4-1.4-.3-1.8.1L12.9 12l3.6-3.1z"/></svg>
        </div>
      </div>
      <div class="ma-spp-copy">
        <strong>MatchApp Ai</strong>
        <span>Get the official Android app</span>
      </div>
      <a class="ma-spp-cta" href="${STORE}" target="_blank" rel="noopener noreferrer">
        Google Play
      </a>
    `;

    const style = document.createElement('style');
    style.textContent = `
      #ma-smart-play-prompt {
        position: fixed;
        z-index: 48;
        box-sizing: border-box;
        bottom: 12px;
        left: 50%;
        transform: translateX(-50%);
        width: min(420px, calc(100vw - 24px));
        background: linear-gradient(160deg, rgba(18,10,32,.96), rgba(42,18,62,.96));
        border: 1px solid rgba(229,193,88,.5);
        border-radius: 14px;
        padding: 8px 44px 8px 10px;
        color: #f9f3e6;
        font-family: Inter, system-ui, sans-serif;
        box-shadow: 0 16px 48px rgba(0,0,0,.5), 0 0 0 1px rgba(229,193,88,.2);
        display: grid;
        grid-template-columns: 44px minmax(0,1fr) auto;
        align-items: center;
        gap: 8px;
        backdrop-filter: blur(8px);
      }
      @keyframes ma-spp-pop {
        from { opacity: 0; transform: translateY(20px) scale(.94); }
        to { opacity: 1; transform: none; }
      }
      #ma-smart-play-prompt .ma-spp-close {
        position: absolute; top: 50%; transform:translateY(-50%); right: 0;
        background: transparent; border: 0; color: #f9f3e6;
        font-size: 22px; line-height: 1; cursor: pointer; min-width:44px; min-height:44px; padding: 0; border-radius: 10px;
      }
      #ma-smart-play-prompt .ma-spp-close:hover { background: rgba(255,255,255,.12); }
      #ma-smart-play-prompt .ma-spp-art {
        display: flex; align-items: center; gap: 12px;
      }
      #ma-smart-play-prompt .ma-spp-art img {
        width: 40px; height: 40px; border-radius: 10px; object-fit: cover;
        box-shadow: 0 4px 12px rgba(0,0,0,.35);
      }
      #ma-smart-play-prompt .ma-spp-playbadge { display:none; }
      #ma-smart-play-prompt .ma-spp-copy strong {
        display: block; font-size: 14px; font-weight: 800; color: #e5c158; letter-spacing: .01em;
      }
      #ma-smart-play-prompt .ma-spp-copy span {
        display: block; font-size: 11px; line-height: 1.3; opacity: .9; margin-top: 4px;
      }
      #ma-smart-play-prompt .ma-spp-cta {
        display: flex; align-items:center; justify-content:center; min-height:44px; text-align: center;
        background: linear-gradient(90deg, #1a73e8, #34a853);
        color: #fff; font-weight: 800; font-size: 12px;
        padding: 6px 8px; border-radius: 9px; text-decoration: none;
        box-shadow: 0 6px 20px rgba(26,115,232,.45); letter-spacing: .02em;
      }
      #ma-smart-play-prompt .ma-spp-cta:hover { filter: brightness(1.1); }
      #ma-smart-play-prompt .ma-spp-cta:active { transform: scale(.98); }
      @media (max-width: 350px) {
        #ma-smart-play-prompt { grid-template-columns: 36px minmax(0,1fr) auto; gap:5px; }
        #ma-smart-play-prompt .ma-spp-art img { width:32px;height:32px; }
      }
      #ma-smart-play-prompt :is(button,a):focus-visible { outline:2px solid #ffe9b6;outline-offset:2px; }
      @media (prefers-reduced-motion: reduce) {
        #ma-smart-play-prompt { animation: none; }
      }
    `;
    document.head.appendChild(style);
    function translate() {
      const locale=window.MATCH_LANG || document.documentElement.lang || 'en';
      const text=window.MatchAppPlayHeadline?.(locale) || 'MatchApp is better in the app';
      bubble.querySelector('strong').textContent=text;
      bubble.querySelector('.ma-spp-copy span').hidden=true;
      bubble.querySelector('.ma-spp-close').setAttribute('aria-label',({
        pt:'Fechar',es:'Cerrar',fr:'Fermer',de:'Schließen',it:'Chiudi',tr:'Kapat',ru:'Закрыть',
        ar:'إغلاق',hi:'बंद करें',id:'Tutup',ja:'閉じる',ko:'닫기',zh:'关闭'
      })[locale.toLowerCase().split('-')[0]] || 'Close');
    }
    translate();
    document.addEventListener('matchapp:langchange',translate);
    (document.getElementById('ma-reference-header') || document.body).appendChild(bubble);

    place(bubble);
    function close(stop=false) {
      document.removeEventListener('matchapp:langchange',translate);
      bubble.remove();
      style.remove();
      shown=false;
      state.stopped=stop || state.count>=MAX_SHOWS;
      state.next=now()+COOLDOWN;
      save();
      schedule();
    }
    bubble.querySelector('.ma-spp-close').addEventListener('click',()=>close(),{once:true});
    bubble.querySelector('.ma-spp-cta').addEventListener('click',()=>close(true),{once:true});
  }

  function refresh() {
    if (!window.document) return;
    const bubble=document.getElementById('ma-smart-play-prompt');
    if(!bubble)return;
    if(installed()){bubble.remove();shown=false;state.stopped=true;save();clearTimeout(timer);return;}
    place(bubble);
  }
  window.addEventListener('resize',refresh);
  window.addEventListener('scroll',refresh,{passive:true});
  document.addEventListener('focusin',refresh);
  document.addEventListener('focusout',()=>setTimeout(refresh,0));
  document.addEventListener('visibilitychange',refresh);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy())document.querySelector('#ma-smart-play-prompt .ma-spp-close')?.click();});
  let dialogObserver=null;
  function observeDialogs(){
    if(dialogObserver || !window.document?.body)return;
    dialogObserver=new MutationObserver(records=>{
      if(!window.document)return;
      if(records.some(r=>r.target.nodeType===1&&!r.target.closest('#ma-smart-play-prompt')&&(r.target.matches('dialog,[role="dialog"]')||r.type==='childList'&&[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('dialog,[role="dialog"]')||n.querySelector('dialog,[role="dialog"]'))))))refresh();
    });
    dialogObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','style','class','inert']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observeDialogs,{once:true});else observeDialogs();

  function schedule() {
    clearTimeout(timer);
    if (exhausted() || installed()) return;
    const delay = Math.max(8000, state.next - now());
    timer = setTimeout(() => { if (canShow()) show(); else schedule(); }, delay);
  }

  // Engagement triggers
  document.addEventListener('click', (e) => {
    if (e.target.closest('#ma-smart-play-prompt')) return;
    clicks++;
    if (clicks >= 7 && canShow()) {
      clicks = 0;
      setTimeout(show, 600);
    }
  }, { passive: true, capture: true });

  // Start schedule
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { setTimeout(schedule, 2000); }, { once: true });
  } else {
    setTimeout(schedule, 2000);
  }

  function stop(){state.stopped=true;save();clearTimeout(timer);document.getElementById('ma-smart-play-prompt')?.remove();shown=false;}
  window.addEventListener('pagehide',event=>{if(!event.persisted){dialogObserver?.disconnect();clearTimeout(timer);}});
  window.addEventListener('appinstalled',stop);
  window.addEventListener('matchapp:installstate',()=>{if(installed())stop();});
})();
