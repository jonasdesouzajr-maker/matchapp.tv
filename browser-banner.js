/* Only publisher-authored text and a first-party destination can enter this slot. */
(() => {
  'use strict';
  const host = document.querySelector('[data-browser-banner]');
  if (!host || window.top !== window || location.origin !== 'https://matchapp.tv' ||
      !['/', '/index.html', '/explore.html', '/events-archive.html'].includes(location.pathname)) return;

  const copy = {
    en: 'Advertise with MatchApp Ai', pt: 'Anuncie no MatchApp Ai',
    es: 'Anúnciate en MatchApp Ai', fr: 'Annoncez sur MatchApp Ai',
    de: 'Auf MatchApp Ai werben', it: 'Pubblicizza su MatchApp Ai',
    tr: 'MatchApp Ai’de reklam verin', ru: 'Реклама в MatchApp Ai',
    ar: 'أعلن على MatchApp Ai', hi: 'MatchApp Ai पर विज्ञापन दें',
    id: 'Beriklan di MatchApp Ai', ja: 'MatchApp Ai に広告を掲載',
    ko: 'MatchApp Ai에 광고하기', zh: '在 MatchApp Ai 投放广告', 'zh-TW': '在 MatchApp Ai 刊登廣告'
  };
  function eligible() {
    try {
      return localStorage.getItem('ma_adsterra_consent_v1') !== 'deny' && !navigator.globalPrivacyControl && !navigator.standalone &&
        !window.matchMedia?.('(display-mode: standalone)').matches &&
        !/MatchApp(?:TV|Ai(?:Kids)?)Android|; wv\)/i.test(navigator.userAgent) &&
        !window.MatchAppNativeAuth && !window.MATCHAPP_IS_AD_FREE &&
        !document.documentElement.matches('.kids-mode,.matchapp-android,.matchapp-ai-android') &&
        localStorage.getItem('match_cookie_choice') !== 'essential' &&
        localStorage.getItem('match_kids_mode') !== 'true' &&
        localStorage.getItem('match_ad_free') !== 'true' &&
        !JSON.parse(localStorage.getItem('match_profile') || 'null')?.is_ad_free &&
        !window.MatchAppTokens?.isPro?.() && !window.MatchAppTokens?.isAdFree?.() &&
        !window.MatchAppPro?.isEntitled?.();
    } catch { return false; }
  }

  function refresh() {
    if (!eligible()) {
      host.hidden = true;
      host.replaceChildren();
      return;
    }
    const raw = String(window.MATCH_LANG || localStorage.getItem('match_lang') || document.documentElement.lang || 'en');
    const locale = /^zh-(tw|hant|hk)/i.test(raw) ? 'zh-TW' : raw.toLowerCase().split('-')[0];
    let link = host.querySelector('a');
    if (!link) {
      link = document.createElement('a');
      link.href = '/sponsor/';
      host.replaceChildren(link);
    }
    link.lang = copy[locale] ? locale : 'en';
    link.textContent = copy[locale] || copy.en;
    host.hidden = false;
  }
  for (const event of ['storage', 'pageshow']) window.addEventListener(event, refresh);
  for (const event of ['visibilitychange','matchapp:profilehydrated','matchapp:prostatus','matchapp:tokenpolicy','matchapp:langchange','matchapp:languagechange']) document.addEventListener(event, refresh);
  refresh();
})();
