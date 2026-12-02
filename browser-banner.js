/* All promotion copy, artwork and destinations are reviewed with the site release. */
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
  const labels = {
    en: 'Advertisement', pt: 'Publicidade', es: 'Publicidad', fr: 'Publicité',
    de: 'Anzeige', it: 'Pubblicità', tr: 'Reklam', ru: 'Реклама', ar: 'إعلان',
    hi: 'विज्ञापन', id: 'Iklan', ja: '広告', ko: '광고', zh: '广告', 'zh-TW': '廣告'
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
    const language = copy[locale] ? locale : 'en';
    if (!host.firstElementChild || host.lang !== language) {
      const house = location.pathname !== '/explore.html';
      const label = document.createElement('small');
      label.className = 'browser-ad-label';
      label.textContent = labels[language];
      const link = document.createElement('a');
      link.className = 'browser-ad-main';
      link.href = house ? 'https://play.google.com/store/apps/details?id=com.jonas.luminamatch' : '/sponsor/';
      const icon = document.createElement('img');
      icon.src = house ? '/assets/brand/memoruna-icon.webp' : '/assets/brand/matchapp-ai-mark.svg';
      icon.width = 48;
      icon.height = 48;
      icon.alt = '';
      const title = document.createElement('strong');
      title.textContent = house ? 'MEMORUNA' : copy[language];
      const action = document.createElement('span');
      action.className = 'browser-ad-action';
      action.textContent = house ? 'Google Play ↗' : '→';
      link.append(icon, title, action);
      host.replaceChildren(label, link);
      if (house) {
        const sponsor = document.createElement('a');
        sponsor.className = 'browser-ad-sponsor';
        sponsor.href = '/sponsor/';
        sponsor.textContent = copy[language];
        host.append(sponsor);
      }
      host.lang = language;
      host.setAttribute('aria-label', label.textContent);
    }
    host.hidden = false;
  }
  for (const event of ['storage', 'pageshow']) window.addEventListener(event, refresh);
  for (const event of ['visibilitychange','matchapp:profilehydrated','matchapp:prostatus','matchapp:tokenpolicy','matchapp:langchange','matchapp:languagechange']) document.addEventListener(event, refresh);
  refresh();
})();
