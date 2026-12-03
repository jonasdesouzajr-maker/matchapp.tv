// The Google Ads website-visit action uses a page-load URL rule.
(function () {
  'use strict';

  const tagId = 'AW-16532998474';
  if (location.origin !== 'https://matchapp.tv' || window.top !== window ||
      navigator.globalPrivacyControl || navigator.standalone ||
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.MatchAppNativeAuth || /MatchApp(?:TV|Ai(?:Kids)?)Android|; wv\)/i.test(navigator.userAgent) ||
      document.documentElement.matches('.kids-mode,.matchapp-android,.matchapp-ai-android')) return;

  try {
    if (localStorage.getItem('match_cookie_choice') === 'essential' ||
        localStorage.getItem('match_kids_mode') === 'true') return;
  } catch {
    return;
  }

  // Private chat, invitation and account links can also open these pages.
  const url = new URL(location.href);
  if (url.hash || [...url.searchParams.keys()].some(key =>
    !/^(?:utm_[a-z_]+|gclid|dclid|gbraid|wbraid|gad_source|gad_campaignid|gclsrc|gtm_debug)$/i.test(key))) return;

  const queue = window.dataLayer = window.dataLayer || [];
  if (queue.some(entry => entry && entry[0] === 'config' && entry[1] === tagId)) return;

  const gtag = window.gtag = window.gtag || function () { queue.push(arguments); };
  if (document.currentScript.hasAttribute('data-load-google-tag')) {
    // These campaign pages have no Tag Manager container to load Google's script.
    gtag('js', new Date());
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + tagId;
    document.head.appendChild(script);
  }

  gtag('config', tagId, {
    allow_ad_personalization_signals: false,
    allow_enhanced_conversions: false,
    page_location: url.origin + url.pathname,
    page_referrer: document.referrer ? new URL(document.referrer).origin : ''
  });
})();
