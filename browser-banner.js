/* In-flow Adsterra units. */
(() => {
  'use strict';
  const hosts = [...document.querySelectorAll('[data-browser-banner]')];
  const preferences = document.getElementById('adsterra-preferences');
  const path = location.pathname;
  const publicGuides = new Set([
    "/music-discovery/",
    "/music-discovery/pt-br/",
    "/trending/first-episodes/",
    "/trending/first-episodes/pt-br/",
    "/trending/movie-night/",
    "/trending/movie-night/pt-br/",
    "/watch-night/",
    "/pt-br/noite-de-filme/",
    "/ferramentas/",
    "/ferramentas/en/what-to-watch-in-47-minutes.html",
    "/ferramentas/o-que-assistir-em-47-minutos.html",
    "/ferramentas/assistir-com-a-mae.html",
    "/ferramentas/casal-sem-briga.html",
    "/ferramentas/por-pais-e-idioma.html",
    "/ferramentas/por-tempo-e-humor.html",
    "/ferramentas/sem-spoiler.html"
  ]);
  const guide = publicGuides.has(path.replace(/\/index\.html$/, "/"));

  if (location.origin !== 'https://matchapp.tv' || window.top !== window ||
      !(hosts.length && (guide || ['/', '/index.html', '/explore.html', '/events-archive.html', '/discover.html'].includes(path)) ||
        preferences && path === '/cookies.html')) return;

  const first = preferences || hosts[0];
  if (first.dataset.initialized) return;
  first.dataset.initialized = '1';
  const key = 'ma_adsterra_consent_v1';
  const units = [
    {width: 728, height: 90, key: '7effbfde174b1397158b2c22b58ff883'},
    {width: 320, height: 50, key: '68e9ac19651daed7b897389328f76cef'}
  ];
  const matchUnit = {width: 300, height: 250, key: 'e095338695cef83d4822abc2a5d21a90'};
  // Additional units approved for matchapp.tv on 2027-01-01. A break serves one format only.
  const compactUnit = {width: 468, height: 60, key: 'df87c6b2940b809cb0916fbf12f87017'};
  const nativeUnit = {width: 300, height: 250, key: '6f619f14470d6f2914f1a31ef8de419d'};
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
  const retryLabels = {
    en:'Retry ad', pt:'Tentar anúncio novamente', es:'Reintentar anuncio', fr:'Réessayer la publicité',
    de:'Anzeige erneut laden', it:'Riprova annuncio', tr:'Reklamı yeniden dene', ru:'Повторить загрузку рекламы',
    ar:'إعادة محاولة الإعلان', hi:'विज्ञापन फिर आज़माएँ', id:'Coba iklan lagi', ja:'広告を再試行',
    ko:'광고 다시 시도', zh:'重试广告', 'zh-TW':'重試廣告'
  };
  const supportMessages = {
    en:'Ads support free MatchApp. If you use an ad blocker, allow this site before retrying.',
    pt:'Os anúncios sustentam o MatchApp gratuito. Se usar um bloqueador, permita este site antes de tentar novamente.',
    es:'Los anuncios financian MatchApp gratis. Si usas un bloqueador, permite este sitio antes de reintentar.',
    fr:'La publicité finance MatchApp gratuit. Si vous utilisez un bloqueur, autorisez ce site avant de réessayer.',
    de:'Werbung finanziert das kostenlose MatchApp. Erlaube diese Website in deinem Werbeblocker, bevor du es erneut versuchst.',
    it:'La pubblicità sostiene MatchApp gratuito. Se usi un blocco pubblicità, consenti questo sito prima di riprovare.',
    tr:'Reklamlar ücretsiz MatchApp’i destekler. Reklam engelleyici kullanıyorsanız yeniden denemeden önce bu siteye izin verin.',
    ru:'Реклама поддерживает бесплатный MatchApp. Если вы используете блокировщик, разрешите рекламу на этом сайте перед повторной попыткой.',
    ar:'تدعم الإعلانات MatchApp المجاني. إذا كنت تستخدم مانع إعلانات، فاسمح بهذا الموقع قبل إعادة المحاولة.',
    hi:'विज्ञापन मुफ़्त MatchApp का समर्थन करते हैं। विज्ञापन अवरोधक का उपयोग करते हैं तो फिर प्रयास करने से पहले इस साइट को अनुमति दें।',
    id:'Iklan mendukung MatchApp gratis. Jika memakai pemblokir iklan, izinkan situs ini sebelum mencoba lagi.',
    ja:'広告が無料のMatchAppを支えています。広告ブロッカーを使用している場合は、このサイトを許可してから再試行してください。',
    ko:'광고는 무료 MatchApp을 지원합니다. 광고 차단기를 사용한다면 이 사이트를 허용한 후 다시 시도하세요.',
    zh:'广告支持免费的 MatchApp。如果使用广告拦截器，请先允许此网站再重试。',
    'zh-TW':'廣告支持免費的 MatchApp。如果使用廣告攔截器，請先允許此網站再重試。'
  };
  const claimedUnits = new Map();
  const restrictedMessages = {
    en:'Your privacy settings currently prevent Adsterra advertising.',
    pt:'Suas configurações de privacidade impedem anúncios da Adsterra no momento.',
    es:'Tu configuración de privacidad impide actualmente los anuncios de Adsterra.',
    fr:'Vos paramètres de confidentialité empêchent actuellement la publicité Adsterra.',
    de:'Deine Datenschutzeinstellungen verhindern derzeit Adsterra-Werbung.',
    it:'Le impostazioni sulla privacy impediscono attualmente gli annunci Adsterra.',
    tr:'Gizlilik ayarlarınız şu anda Adsterra reklamlarını engelliyor.',
    ru:'Текущие настройки конфиденциальности запрещают рекламу Adsterra.',
    ar:'تمنع إعدادات الخصوصية الحالية إعلانات Adsterra.',
    hi:'आपकी गोपनीयता सेटिंग अभी Adsterra विज्ञापनों को रोकती हैं।',
    id:'Pengaturan privasi Anda saat ini mencegah iklan Adsterra.',
    ja:'現在のプライバシー設定によりAdsterra広告は無効になっています。',
    ko:'현재 개인정보 설정으로 Adsterra 광고가 차단됩니다.',
    zh:'当前隐私设置阻止 Adsterra 广告。',
    'zh-TW':'目前隱私設定阻止 Adsterra 廣告。'
  };
  function stored(name) {
    try { return localStorage.getItem(name); } catch { return null; }
  }
  function eligible() {
    let profile = null;
    try { profile = JSON.parse(stored('match_profile') || 'null'); } catch { /* A damaged cache is not an entitlement. */ }
    return !navigator.standalone &&
      !window.matchMedia?.('(display-mode: standalone)').matches &&
      !/MatchApp(?:TV|Ai(?:Kids)?)Android|; wv\)/i.test(navigator.userAgent) &&
      !window.MatchAppNativeAuth && !window.MATCHAPP_IS_AD_FREE &&
      !document.documentElement.matches('.kids-mode,.matchapp-android,.matchapp-ai-android') &&
      stored('match_kids_mode') !== 'true' && stored('match_ad_free') !== 'true' &&
      profile?.is_ad_free !== true && !window.MatchAppTokens?.isPro?.() &&
      !window.MatchAppTokens?.isAdFree?.() && !window.MatchAppPro?.isEntitled?.();
  }
  function paidConsent() {
    return !navigator.globalPrivacyControl && stored('match_cookie_choice') !== 'essential' && stored(key) === 'allow';
  }
  const slots = (preferences ? [preferences] : hosts).map(setup);
  function refreshAll() { slots.forEach(refresh => refresh()); }

  function setup(panel, index) {
    const adaptive = panel.dataset.browserBanner === 'adaptive';
    const secondary = adaptive || panel.dataset.browserBanner === 'match';
    const footer = panel.dataset.browserBanner === 'footer';
    const fittingUnits = adaptive ? [compactUnit, nativeUnit] : secondary ? [matchUnit] : footer ? [units[1]] : units;
    let near = false;
    let creative = null;
    let state = '';
    let expiry;
    let lang = '';
    let copy = messages.en;
    let attempts = 0;
    let selectedUnit = null;
    let renderState = '';
    function hide() {
      clearTimeout(expiry);
      creative?.remove();
      creative = null;
      panel.hidden = true;
      panel.replaceChildren();
      state = '';
      delete panel.dataset.stage;
      delete panel.dataset.providerState;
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
          try { localStorage.setItem(key, value); } catch { return; }
          refreshAll();
        });
        panel.append(button);
      }
      if (!preferences) {
        const link = document.createElement('a');
        link.href = '/cookies.html#adsterra-preferences';
        link.textContent = copy[4];
        panel.append(link);
      }
    }
    function availableUnit() {
      const wasHidden = panel.hidden;
      if (wasHidden) panel.hidden = false;
      const width = Math.floor(panel.getBoundingClientRect().width);
      if (wasHidden) panel.hidden = true;
      return fittingUnits.find(item => item.width <= width &&
        (!claimedUnits.has(item.key) || claimedUnits.get(item.key) === index));
    }
    function showUnavailable(reason) {
      hide();
      state = 'unavailable:' + reason;
      panel.dataset.stage = 'fallback';
      panel.dataset.providerState = reason;
      if (!['unfilled','request-failed','frame-error','too-narrow'].includes(reason) || !paidConsent()) return;
      // A visitor may explicitly retry once; no timed refresh or repeated impressions.
      if (attempts < 2 && availableUnit()) {
        const note = document.createElement('p');
        note.className = 'banner-support-note';
        note.textContent = supportMessages[lang] || supportMessages.en;
        panel.append(note);
        panel.hidden = false;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.dataset.bannerRetry = '1';
        retry.textContent = retryLabels[lang] || retryLabels.en;
        retry.addEventListener('click', () => {
          if (!eligible() || !paidConsent() || !near || attempts >= 2 || document.visibilityState === 'hidden') return;
          const nextUnit = availableUnit();
          if (!nextUnit) return;
          hide();
          state = 'banner';
          panel.dataset.stage = 'banner';
          panel.hidden = false;
          showBanner(nextUnit);
        });
        panel.append(retry);
      }
    }
    // Observe the provider without changing its script or treating an iframe as an impression.
    function watchCreative() {
      let last = '';
      const watched = new WeakSet();
      const loadedFrames = new WeakSet();
      function report(value) {
        if (last === value) return;
        last = value;
        parent.postMessage({type:'ma-banner-status', state:value}, 'https://matchapp.tv');
      }
      function inspect(root) {
        let frameReady = false;
        for (const el of root.querySelectorAll('img, video, canvas, iframe')) {
          const box = el.getBoundingClientRect();
          if (box.width < 32 || box.height < 20) continue;
          if (el.tagName === 'IMG' && el.complete && el.naturalWidth > 30) return 'creative-visible';
          if (el.tagName === 'VIDEO' && el.readyState >= 2) return 'creative-visible';
          if (el.tagName === 'CANVAS' && el.width > 30 && el.height > 20) return 'creative-visible';
          if (el.tagName !== 'IFRAME') continue;
          if (!watched.has(el)) {
            watched.add(el);
            el.addEventListener('load', () => { loadedFrames.add(el); check(); });
          }
          try {
            const nested = el.contentDocument;
            if (nested?.body) {
              if (!watched.has(nested)) {
                watched.add(nested);
                new MutationObserver(check).observe(nested.body, {childList:true, subtree:true});
                nested.addEventListener('load', check, true);
              }
              if (inspect(nested) === 'creative-visible') return 'creative-visible';
            }
          } catch { /* Cross-origin creative content cannot be inspected. */ }
          if (loadedFrames.has(el) && /^https?:/i.test(el.src)) frameReady = true;
        }
        return frameReady ? 'frame-loaded-unverified' : '';
      }
      function check() {
        const result = inspect(document);
        if (result) report(result);
      }
      document.addEventListener('load', check, true);
      document.addEventListener('DOMContentLoaded', () => {
        new MutationObserver(check).observe(document.body, {childList:true, subtree:true});
        check();
      }, {once:true});
      for (const delay of [1000, 3000, 11000, 25000, 44000]) setTimeout(check, delay);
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
      // Preserve isolation from MatchApp account storage and DOM. A vendor-supported
      // alternative must be verified before changing this origin boundary.
      const src = 'https://bancadeltempoidea.org/22/' + unit.key;
      const notify = value => "parent.postMessage({type:'ma-banner-status',state:'" + value + "'},'https://matchapp.tv')";
      const standard = '<!doctype html><meta name="referrer" content="strict-origin"><style>body{margin:0;overflow:hidden}</style><body>' +
        '<script>window.atOptions=' + JSON.stringify({...unit, format:'iframe', params:{}}) +
        ';(' + watchCreative.toString() + ')();<\/script>' +
        '<script data-cfasync="false" type="text/javascript" src="' + src + '" onload="' + notify('script-loaded') +
        '" onerror="' + notify('request-failed') + '"><\/script></body>';
      // A native card stays in the isolated frame. Only the current frame can report its height.
      const markup = unit !== nativeUnit ? standard :
        '<!doctype html><meta name="referrer" content="strict-origin"><style>body{margin:0;background:#fff;color:#25222a;font:16px system-ui;overflow:hidden}</style><body>' +
        '<script>(' + watchCreative.toString() + ')();<\/script>' +
        '<script async fetchpriority="high" data-cfasync="false" src="https://bancadeltempoidea.org/21/' + unit.key +
        '" onload="' + notify('script-loaded') + '" onerror="' + notify('request-failed') + '"><\/script>' +
        '<div id="container-' + unit.key + '"></div>' +
        '<script>new ResizeObserver(()=>{const height=Math.ceil(document.body.scrollHeight);' +
        'if(height>0)parent.postMessage({type:"ma-banner-status",state:"height",height},"https://matchapp.tv")' +
        '}).observe(document.body)<\/script></body>';
      frame.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(markup);
      creative = frame;
      attempts += 1;
      selectedUnit = unit;
      renderState = 'requested';
      claimedUnits.set(unit.key, index);
      panel.dataset.providerState = renderState;
      panel.append(label, frame);
      // Slow responses retain their full opportunity to render; a confirmed outer
      // frame is retained but remains explicitly unverified, never counted as revenue.
      expiry = setTimeout(() => showUnavailable('unfilled'), 45000);
    }
    function refresh() {
      if (!eligible()) { hide(); return; }
      const restricted = navigator.globalPrivacyControl || stored('match_cookie_choice') === 'essential';
      const choice = restricted ? 'deny' : stored(key);
      const locale = window.MATCH_LANG || stored('match_lang') || document.documentElement.lang || 'en';
      const language = /^zh-(tw|hant|hk)/i.test(locale) ? 'zh-TW' : locale.toLowerCase().split('-')[0];
      const changedLanguage = language !== lang;
      lang = language;
      copy = messages[language] || messages.en;
      if (preferences && restricted) {
        hide();
        state = 'privacy-restricted';
        panel.dataset.stage = 'privacy';
        const explanation = document.createElement('p');
        explanation.textContent = restrictedMessages[lang] || restrictedMessages.en;
        panel.append(explanation);
        panel.hidden = false;
        return;
      }
      if (!preferences && (choice === 'deny' || (secondary || footer) && choice !== 'allow')) {
        if (state !== 'unavailable:privacy' || changedLanguage) showUnavailable('privacy');
        return;
      }
      if (!preferences && choice === 'allow' && attempts > 0 &&
          ['unavailable:oversize','unavailable:unfilled','unavailable:request-failed','unavailable:frame-error','unavailable:too-narrow'].includes(state)) {
        const canRetry = attempts < 2 && Boolean(availableUnit());
        if (changedLanguage || Boolean(panel.querySelector('[data-banner-retry]')) !== canRetry) showUnavailable(state.slice(12));
        return;
      }
      const next = preferences || choice !== 'allow' ? 'choice:' + choice : 'banner';
      if (next !== state || (changedLanguage && next !== 'banner')) {
        hide();
        state = next;
        panel.dataset.stage = next === 'banner' ? 'banner' : 'consent';
        if (next !== 'banner') {
          choices(choice);
        }
      }
      panel.hidden = false;
      if (next !== 'banner') return;
      const width = Math.floor(panel.getBoundingClientRect().width);
      if (!width) return;
      if (creative) {
        creative.title = copy[3];
        panel.querySelector('small').textContent = copy[3];
        if (width < Number(creative.width)) showUnavailable('too-narrow');
        return;
      }
      // Reserve the extra placement for long reads. Never crowd the controls of a short page.
      if (adaptive && (panel.closest('main')?.scrollHeight ?? document.body.scrollHeight) < (width >= 468 ? 1700 : 2350)) {
        panel.dataset.providerState = 'short-page';
        return;
      }
      if (!near || document.visibilityState === 'hidden') return;
      // The desktop footer uses the distinct mobile code. On a narrow page that
      // code belongs to the primary banner; duplicate tags do not add paid inventory.
      if (footer && (hosts[0]?.getBoundingClientRect().width || width) < 728) { showUnavailable('distinct-unit-unavailable'); return; }
      const unit = availableUnit();
      if (unit && attempts === 0) showBanner(unit);
      else showUnavailable(attempts > 0 ? 'unfilled' : 'distinct-unit-unavailable');
    }
    window.addEventListener('message', event => {
      if (!creative || event.source !== creative.contentWindow || event.origin !== 'null' ||
          !event.data || event.data.type !== 'ma-banner-status') return;
      const status = event.data.state;
      if (status === 'height' && selectedUnit === nativeUnit) {
        const h = event.data.height;
        if (!Number.isInteger(h) || h < 32) return;
        if (h > 400) { showUnavailable('oversize'); return; }
        if (Number(creative.height) !== h) creative.height = h;
        return;
      }
      if (status === 'request-failed') { showUnavailable(status); return; }
      if (!['script-loaded','frame-loaded-unverified','creative-visible'].includes(status)) return;
      const rank = {'requested':0,'script-loaded':1,'frame-loaded-unverified':2,'creative-visible':3};
      if (rank[status] < rank[renderState]) return;
      renderState = status;
      panel.dataset.providerState = status;
      if (status === 'creative-visible') clearTimeout(expiry);
      // An opaque cross-origin frame may render a genuine paid ad without
      // exposing its DOM. Keep it rather than treating its load as a no-fill.
      if (status === 'frame-loaded-unverified') clearTimeout(expiry);
    });
    if (!preferences && 'IntersectionObserver' in window) {
      new IntersectionObserver(entries => {near = entries.some(entry => entry.isIntersecting); refresh();},
        {rootMargin:'200px 0px'}).observe(panel);
    } else near = true;
    if (!preferences && 'ResizeObserver' in window) new ResizeObserver(refresh).observe(panel);
    if (adaptive && 'ResizeObserver' in window) {
      new ResizeObserver(refresh).observe(panel.closest('main') || document.body);
    }
    return refresh;
  }

  window.addEventListener('storage', refreshAll);
  window.addEventListener('pageshow', refreshAll);
  window.addEventListener('resize', refreshAll);
  for (const event of ['visibilitychange','matchapp:profilehydrated','matchapp:prostatus','matchapp:tokenpolicy','matchapp:langchange','matchapp:languagechange']) document.addEventListener(event, refreshAll);
  refreshAll();
})();
