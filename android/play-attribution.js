/* Measure deliberate Play visits only after explicit analytics consent. */
(function (w, d) {
  'use strict';
  const base = 'https://play.google.com/store/apps/details?id=com.jonas.papercup';
  const cta = d.querySelector('main a.cta[href="' + base + '"]');
  if (!cta) return;

  function analyticsAllowed() {
    try {
      if (w.localStorage.getItem('match_cookie_choice') === 'essential') return false;
      if (!Array.isArray(w.dataLayer)) return false;
      for (let i = w.dataLayer.length - 1; i >= 0; i--) {
        const item = w.dataLayer[i];
        if (!item || item[0] !== 'consent' || !item[2]) continue;
        if (item[1] !== 'update' && item[1] !== 'default') continue;
        if (!Object.prototype.hasOwnProperty.call(item[2], 'analytics_storage')) continue;
        return item[1] === 'update' && item[2].analytics_storage === 'granted';
      }
    } catch (_) { /* Missing consent state keeps the direct link. */ }
    return false;
  }

  function resetLink() { cta.href = base; }
  w.addEventListener('pageshow', resetLink);
  cta.addEventListener('click', function () {
    resetLink();
    if (!analyticsAllowed()) return;
    const url = new URL(base);
    url.searchParams.set('referrer', new URLSearchParams({
      utm_source: 'matchapp_tv', utm_medium: 'web_to_app',
      utm_campaign: 'android_landing', utm_content: 'primary_cta'
    }).toString());
    cta.href = url.href;
    // After the browser follows the link, restore the copyable, untagged URL.
    w.setTimeout(resetLink, 0);
    try {
      if (typeof w.gtag === 'function') {
        w.gtag('event', 'app_store_clicked', {
          growth_surface: 'android_landing',
          growth_campaign: 'android_landing',
          page_location: 'https://matchapp.tv/android/',
          page_referrer: '',
          transport_type: 'beacon'
        });
      }
    } catch (_) { /* Analytics failures must not interrupt navigation. */ }
  });
})(window, document);
