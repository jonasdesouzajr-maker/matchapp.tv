/* In-flow invitations on public browser pages only. No ad provider, redirects or trackers. */
(() => {
  'use strict';
  const panel = document.querySelector('[data-ma-benefits]');
  if (!panel || window.top !== window || panel.dataset.ready) return;
  panel.dataset.ready = '1';
  const get = key => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  function hasSession() {
    try {
      for (let i=0; i<localStorage.length; i++) {
        if (/^sb-.+-auth-token(?:\.\d+)?$/.test(localStorage.key(i))) return true;
      }
    } catch { return true; }
    return false;
  }
  const native = () => /MatchApp(?:TV|Ai(?:Kids)?)Android|; wv\)|Android TV|GoogleTV|Smart-TV|AFT[\w]+/i.test(navigator.userAgent)
    || !!(window.MatchAppNativeAuth || window.MatchAppFx || navigator.standalone)
    || window.matchMedia?.('(display-mode: standalone)').matches
    || document.documentElement.matches('.kids-mode,.matchapp-android,.matchapp-ai-android')
    || get('match_kids_mode') === 'true';
  const translations = {
    en:['Your next movie night','Keep your picks together','Save titles across devices and add private notes. No card needed.','Create free account','Try MatchApp Ai for Android','Enjoy an immersive view without web banners. The free app includes ads.','Get it on Google Play','On Android phones, the home screen has fewer banner slots. The free app includes ads.'],
    pt:['Sua próxima sessão','Seus favoritos, sempre à mão','Salve títulos em todos os seus dispositivos e faça anotações privadas. Sem cartão.','Criar conta grátis','Experimente o MatchApp Ai no Android','Curta a tela imersiva sem os banners da web. O app grátis tem anúncios.','Baixar no Google Play','No celular Android, a tela inicial tem menos espaços para banners. O app grátis tem anúncios.'],
    es:['Tu próxima sesión','Tus favoritos, siempre a mano','Guarda títulos en todos tus dispositivos y añade notas privadas. Sin tarjeta.','Crear cuenta gratis','Prueba MatchApp Ai para Android','Disfruta de una vista inmersiva sin banners web. La app gratuita incluye anuncios.','Descargar en Google Play','En teléfonos Android, el inicio tiene menos espacios para banners. La app gratuita incluye anuncios.']
  };
  const signup = panel.querySelector('[data-ma-join]');
  const play = panel.querySelector('[data-ma-play]');
  let account, installed = false;
  function render() {
    const status = window.matchProfileState?.status;
    const signedIn = account ?? (window.isUserLoggedIn || (status ? status !== 'signedout' : hasSession()));
    const excluded = native();
    signup.hidden = excluded || !!signedIn;
    play.hidden = excluded || installed || get('matchapp_play_banner_dismissed_v1') === '1'
      || !!window.matchAppInstallState?.isInstalled?.();
    panel.hidden = signup.hidden && play.hidden;
    if (panel.hidden) return;
    const lang = String(window.MATCH_LANG || document.documentElement.lang || navigator.language || 'en').toLowerCase().split(/[-_]/)[0];
    const t = Object.hasOwn(translations,lang) ? translations[lang] : translations.en;
    const phone = document.body.classList.contains('page-home') && /Android.*Mobile/i.test(navigator.userAgent)
      && Math.min(screen.width || innerWidth, innerWidth) >= 320 && Math.max(screen.width || innerWidth, innerWidth) < 560
      && !window.MATCHAPP_IS_AD_FREE && get('match_ad_free') !== 'true' && !window.MatchAppTokens?.isAdFree?.();
    panel.lang = t === translations.en ? 'en' : lang;
    for (const el of panel.querySelectorAll('[data-benefit-text]')) {
      const index = Number(el.dataset.benefitText);
      el.textContent = t[phone && index === 5 ? 7 : index];
    }
  }
  signup.querySelector('a').addEventListener('click',event=>{
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
    if (signup.hidden || native()) { event.preventDefault(); return; }
    if (!document.getElementById('main-auth-modal') || !document.getElementById('tab-signup') ||
        typeof window.openAuthModal !== 'function' || typeof window.switchAuthTab !== 'function') return;
    window.openAuthModal();
    window.switchAuthTab('signup');
    event.preventDefault();
  });
  document.addEventListener('matchapp:authchange',event=>{
    account = typeof event.detail?.signedIn === 'boolean' ? event.detail.signedIn : undefined;
    render();
  });
  document.addEventListener('matchapp:profilehydrated',()=>{account=undefined;render();});
  for (const name of ['matchapp:langchange','matchapp:languagechange','matchapp:prostatus','matchapp:installstate']) {
    document.addEventListener(name,render);
    window.addEventListener(name,render);
  }
  window.addEventListener('pageshow',render);
  window.addEventListener('storage',()=>{account=undefined;render();});
  window.addEventListener('appinstalled',()=>{installed=true;render();});
  document.addEventListener('click',event=>{
    if (event.target.closest?.('.ma-play-close')) queueMicrotask(render);
  });
  render();
  if (!native() && typeof navigator.getInstalledRelatedApps === 'function') {
    navigator.getInstalledRelatedApps().then(apps=>{
      if (apps.some(app=>app.platform==='play' && app.id==='com.jonas.papercup')) { installed=true;render(); }
    }).catch(()=>{});
  }
})();
