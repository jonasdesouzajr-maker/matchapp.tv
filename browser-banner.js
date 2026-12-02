/* One in-flow Adsterra banner per eligible general browser page. */
(() => {
  'use strict';
  const host = document.querySelector('[data-browser-banner]');
  const preferences = document.getElementById('adsterra-preferences');
  const path = location.pathname;
  if (location.origin !== 'https://matchapp.tv' || window.top !== window ||
      !(host && ['/', '/index.html', '/explore.html', '/events-archive.html'].includes(path) ||
        preferences && path === '/cookies.html')) return;

  const panel = preferences || host;
  if (panel.dataset.initialized) return;
  panel.dataset.initialized = '1';
  const key = 'ma_adsterra_consent_v1';
  const units = [
    {width: 728, height: 90, key: '7effbfde174b1397158b2c22b58ff883'},
    {width: 320, height: 50, key: '68e9ac19651daed7b897389328f76cef'}
  ];
  const messages = {
    en: ['Allow Adsterra to use cookies and device information to show and measure a banner?', 'Allow', 'Decline', 'Advertisement', 'Ad preferences'],
    pt: ['Permitir que a Adsterra use cookies e dados do dispositivo para exibir e medir um anúncio?', 'Permitir', 'Recusar', 'Publicidade', 'Preferências de anúncios'],
    es: ['¿Permitir que Adsterra use cookies y datos del dispositivo para mostrar y medir un anuncio?', 'Permitir', 'Rechazar', 'Publicidad', 'Preferencias de anuncios'],
    fr: ['Autoriser Adsterra à utiliser des cookies et des données de votre appareil pour afficher et mesurer une publicité ?', 'Autoriser', 'Refuser', 'Publicité', 'Préférences publicitaires'],
    de: ['Darf Adsterra Cookies und Gerätedaten verwenden, um ein Banner anzuzeigen und zu messen?', 'Erlauben', 'Ablehnen', 'Anzeige', 'Anzeigeneinstellungen'],
    it: ['Consentire ad Adsterra di usare cookie e dati del dispositivo per mostrare e misurare un annuncio?', 'Consenti', 'Rifiuta', 'Pubblicità', 'Preferenze annunci'],
    tr: ['Adsterra bir reklam göstermek ve ölçmek için çerez ve cihaz bilgilerini kullanabilir mi?', 'İzin ver', 'Reddet', 'Reklam', 'Reklam tercihleri'],
    ru: ['Разрешить Adsterra использовать файлы cookie и данные устройства для показа баннера и измерения его эффективности?', 'Разрешить', 'Отклонить', 'Реклама', 'Настройки рекламы'],
    ar: ['هل تسمح لـ Adsterra باستخدام ملفات تعريف الارتباط وبيانات الجهاز لعرض إعلان وقياس أدائه؟', 'السماح', 'رفض', 'إعلان', 'تفضيلات الإعلانات'],
    hi: ['क्या Adsterra को बैनर दिखाने और उसका प्रदर्शन मापने के लिए कुकी और डिवाइस की जानकारी इस्तेमाल करने दें?', 'अनुमति दें', 'अस्वीकार करें', 'विज्ञापन', 'विज्ञापन प्राथमिकताएँ'],
    id: ['Izinkan Adsterra menggunakan kuki dan informasi perangkat untuk menampilkan dan mengukur iklan?', 'Izinkan', 'Tolak', 'Iklan', 'Preferensi iklan'],
    ja: ['バナー広告の表示と効果測定のため、Adsterra による Cookie と端末情報の使用を許可しますか？', '許可', '拒否', '広告', '広告設定'],
    ko: ['배너 광고 표시와 성과 측정을 위해 Adsterra의 쿠키 및 기기 정보 사용을 허용할까요?', '허용', '거부', '광고', '광고 설정'],
    zh: ['允许 Adsterra 使用 Cookie 和设备信息来展示横幅广告并衡量效果吗？', '允许', '拒绝', '广告', '广告偏好'],
    'zh-TW': ['允許 Adsterra 使用 Cookie 和裝置資訊來顯示橫幅廣告並衡量成效嗎？', '允許', '拒絕', '廣告', '廣告偏好']
  };
  const sponsors = {
    en: 'Advertise with MatchApp Ai', pt: 'Anuncie no MatchApp Ai',
    es: 'Anúnciate en MatchApp Ai', fr: 'Annoncez sur MatchApp Ai',
    de: 'Auf MatchApp Ai werben', it: 'Pubblicizza su MatchApp Ai',
    tr: 'MatchApp Ai’de reklam verin', ru: 'Реклама в MatchApp Ai',
    ar: 'أعلن على MatchApp Ai', hi: 'MatchApp Ai पर विज्ञापन दें',
    id: 'Beriklan di MatchApp Ai', ja: 'MatchApp Ai に広告を掲載',
    ko: 'MatchApp Ai에 광고하기', zh: '在 MatchApp Ai 投放广告', 'zh-TW': '在 MatchApp Ai 刊登廣告'
  };
  let near = false;
  let requested = false;
  let creative = null;
  let state = '';
  let expiry;
  let lang = '';
  let copy = messages.en;
  function eligible() {
    try {
      return !navigator.globalPrivacyControl && !navigator.standalone &&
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
  function hide() {
    clearTimeout(expiry);
    if (creative) creative.remove();
    creative = null;
    panel.hidden = true;
    panel.replaceChildren();
    state = '';
    delete panel.dataset.stage;
  }
  function choices(choice) {
    const p = document.createElement('p');
    p.textContent = copy[0];
    panel.append(p);
    for (const [value, label] of [['allow', copy[1]], ['deny', copy[2]]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-pressed', String(choice === value));
      button.addEventListener('click', () => {
        try { localStorage.setItem(key, value); } catch { hide(); return; }
        refresh();
      });
      panel.append(button);
    }
    const link = document.createElement('a');
    link.href = '/cookies.html#adsterra-preferences';
    link.textContent = copy[4];
    if (!preferences) panel.append(link);
  }
  function sponsorLink() {
    const link = document.createElement('a');
    link.href = '/sponsor/';
    link.textContent = sponsors[lang] || sponsors.en;
    return link;
  }
  function showFallback() {
    hide();
    state = 'fallback';
    panel.dataset.stage = 'fallback';
    panel.replaceChildren(sponsorLink());
    panel.hidden = false;
  }
  // Runs inside the isolated publisher frame. Some banners populate an initially blank iframe.
  function watchCreative() {
    function check() {
      const visible = Array.from(document.querySelectorAll('iframe, a[href] img, video')).some(el => {
        const box = el.getBoundingClientRect();
        if (box.width < 32 || box.height < 20) return false;
        if (el.tagName === 'IMG') return el.complete && el.naturalWidth > 30;
        if (el.tagName === 'VIDEO') return el.readyState >= 2;
        if (el.srcdoc || /^https?:/i.test(el.src)) return true;
        try {
          return Boolean(el.contentDocument?.querySelector('img, svg, canvas, video, iframe, a[href]'));
        } catch { return false; }
      });
      if (visible) parent.postMessage('ma-banner-loaded', 'https://matchapp.tv');
    }
    document.addEventListener('load', check, true);
    // In-place writes into a blank provider iframe can finish without an outer load event.
    setTimeout(check, 3000);
    setTimeout(check, 11000);
  }
  function showBanner(unit) {
    const label = document.createElement('small');
    label.textContent = copy[3];
    const frame = document.createElement('iframe');
    frame.title = copy[3];
    frame.width = unit.width;
    frame.height = unit.height;
    frame.referrerPolicy = 'strict-origin';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    // A data URL creates a unique opaque origin. The provider may write its own blank
    // child frame while the browser blocks access to MatchApp DOM, cookies and storage.
    // Report a loaded creative or collapse the slot when the provider is blocked.
    const src = 'https://bancadeltempoidea.org/22/' + unit.key;
    const markup = '<!doctype html><meta name="referrer" content="strict-origin"><style>body{margin:0;overflow:hidden}</style><body>' +
      '<script>window.atOptions=' + JSON.stringify({...unit, format:'iframe', params:{}}) +
      ';(' + watchCreative.toString() + ')();<\/script>' +
      '<script data-cfasync="false" src="' + src + '"><\/script>';
    frame.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(markup);
    creative = frame;
    requested = true;
    panel.append(label, frame);
    expiry = setTimeout(showFallback, 15000);
  }
  function refresh() {
    if (!eligible()) { hide(); return; }
    const choice = localStorage.getItem(key);
    const locale = window.MATCH_LANG || localStorage.getItem('match_lang') || document.documentElement.lang || 'en';
    const language = /^zh-(tw|hant|hk)/i.test(locale) ? 'zh-TW' : locale.toLowerCase().split('-')[0];
    copy = messages[language] || messages.en;
    if (host && choice === 'allow' && state === 'fallback' && requested) {
      lang = language;
      panel.firstElementChild.textContent = sponsors[lang] || sponsors.en;
      return;
    }
    if (host && choice === 'deny') { hide(); return; }
    const next = preferences || choice !== 'allow' ? 'choice:' + choice : 'banner';
    if (next !== state || (lang !== language && next !== 'banner')) {
      hide();
      state = next;
      lang = language;
      panel.dataset.stage = next === 'banner' ? 'banner' : 'consent';
      if (next !== 'banner') choices(choice);
    }
    if (creative) {
      creative.title = copy[3];
      panel.querySelector('small').textContent = copy[3];
    }
    if (next === 'banner' && requested && !creative) { showFallback(); return; }
    panel.hidden = false;
    if (next !== 'banner') return;
    const width = Math.floor(panel.getBoundingClientRect().width);
    if (!width) return;
    if (creative) {
      if (width < Number(creative.width)) showFallback();
      return;
    }
    if (!near || document.visibilityState === 'hidden') return;
    const unit = units.find(item => item.width <= width);
    if (unit) showBanner(unit);
    else showFallback();
  }
  window.addEventListener('message', event => {
    if (creative && event.source === creative.contentWindow && event.origin === 'null' && event.data === 'ma-banner-loaded') clearTimeout(expiry);
  });
  if (host && 'IntersectionObserver' in window) {
    new IntersectionObserver(entries => {near = entries.some(entry => entry.isIntersecting); refresh();}).observe(host);
  } else near = true;
  if (host && 'ResizeObserver' in window) new ResizeObserver(refresh).observe(host);
  window.addEventListener('storage', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('resize', refresh);
  for (const event of ['visibilitychange','matchapp:profilehydrated','matchapp:prostatus','matchapp:tokenpolicy','matchapp:langchange','matchapp:languagechange']) document.addEventListener(event, refresh);
  refresh();
})();
