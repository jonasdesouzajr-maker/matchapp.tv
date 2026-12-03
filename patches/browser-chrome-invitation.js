/* Home browser handoff. A user gesture may open an installed mobile Chrome;
   desktop and blocked app launches retain explicit copy-and-open instructions.
   Android: https://developer.chrome.com/docs/android/intents
   iOS: https://chromium.googlesource.com/chromium/src/+/main/docs/ios/opening_links.md */
(function (window, document) {
  'use strict';
  if (window.__maBrowserChromeInvitation) return;
  window.__maBrowserChromeInvitation = true;

  const SITE = 'https://matchapp.tv/';
  const ANDROID = 'intent://matchapp.tv/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fmatchapp.tv%2F;end';
  const IOS = 'googlechromes://matchapp.tv/';
  const COPY = {
    en: {
      heading: 'BETTER ON CHROME', mobile: 'Open MatchApp in the Chrome app.', desktop: 'See how to continue in Chrome.',
      open: 'Open in Chrome', explain: 'Show Chrome instructions', help: 'Chrome not opening?',
      mobileHelp: 'Chrome must be installed. If this browser cannot open it, copy the link below, open Chrome and paste it into the address bar.',
      desktopHelp: 'Copy the link below, open Chrome and paste it into the address bar. Install Chrome first if you do not have it.',
      link: 'Link to open in Chrome', copy: 'Copy link', copied: 'Link copied. Open Chrome and paste it into the address bar.',
      manual: 'Copy the selected link, then open Chrome and paste it into the address bar.'
    },
    'pt-BR': {
      heading: 'MELHOR NO CHROME', mobile: 'Abra o MatchApp no aplicativo Chrome.', desktop: 'Veja como continuar no Chrome.',
      open: 'Abrir no Chrome', explain: 'Ver instruções do Chrome', help: 'O Chrome não abriu?',
      mobileHelp: 'O Chrome precisa estar instalado. Se este navegador não conseguir abri-lo, copie o link abaixo, abra o Chrome e cole na barra de endereços.',
      desktopHelp: 'Copie o link abaixo, abra o Chrome e cole na barra de endereços. Instale o Chrome primeiro, caso ainda não o tenha.',
      link: 'Link para abrir no Chrome', copy: 'Copiar link', copied: 'Link copiado. Abra o Chrome e cole na barra de endereços.',
      manual: 'Copie o link selecionado, abra o Chrome e cole na barra de endereços.'
    },
    es: {
      heading: 'MEJOR EN CHROME', mobile: 'Abre MatchApp en la aplicación Chrome.', desktop: 'Descubre cómo continuar en Chrome.',
      open: 'Abrir en Chrome', explain: 'Mostrar instrucciones para Chrome', help: '¿No se abre Chrome?',
      mobileHelp: 'Chrome debe estar instalado. Si este navegador no puede abrirlo, copia el enlace, abre Chrome y pégalo en la barra de direcciones.',
      desktopHelp: 'Copia el enlace, abre Chrome y pégalo en la barra de direcciones. Si no tienes Chrome, instálalo primero.',
      link: 'Enlace para abrir en Chrome', copy: 'Copiar enlace', copied: 'Enlace copiado. Abre Chrome y pégalo en la barra de direcciones.',
      manual: 'Copia el enlace seleccionado, abre Chrome y pégalo en la barra de direcciones.'
    },
    fr: {
      heading: 'MIEUX SUR CHROME', mobile: 'Ouvrez MatchApp dans l’application Chrome.', desktop: 'Découvrez comment continuer dans Chrome.',
      open: 'Ouvrir dans Chrome', explain: 'Afficher les instructions pour Chrome', help: 'Chrome ne s’ouvre pas ?',
      mobileHelp: 'Chrome doit être installé. Si ce navigateur ne peut pas l’ouvrir, copiez le lien, ouvrez Chrome et collez-le dans la barre d’adresse.',
      desktopHelp: 'Copiez le lien, ouvrez Chrome et collez-le dans la barre d’adresse. Installez d’abord Chrome si vous ne l’avez pas.',
      link: 'Lien à ouvrir dans Chrome', copy: 'Copier le lien', copied: 'Lien copié. Ouvrez Chrome et collez-le dans la barre d’adresse.',
      manual: 'Copiez le lien sélectionné, ouvrez Chrome et collez-le dans la barre d’adresse.'
    },
    de: {
      heading: 'BESSER IN CHROME', mobile: 'Öffne MatchApp in der Chrome-App.', desktop: 'So machst du in Chrome weiter.',
      open: 'In Chrome öffnen', explain: 'Anleitung für Chrome anzeigen', help: 'Chrome öffnet sich nicht?',
      mobileHelp: 'Chrome muss installiert sein. Falls dieser Browser Chrome nicht öffnen kann, kopiere den Link, öffne Chrome und füge ihn in die Adressleiste ein.',
      desktopHelp: 'Kopiere den Link, öffne Chrome und füge ihn in die Adressleiste ein. Falls du Chrome noch nicht hast, installiere es zuerst.',
      link: 'Link zum Öffnen in Chrome', copy: 'Link kopieren', copied: 'Link kopiert. Öffne Chrome und füge ihn in die Adressleiste ein.',
      manual: 'Kopiere den markierten Link, öffne Chrome und füge ihn in die Adressleiste ein.'
    },
    it: {
      heading: 'MEGLIO SU CHROME', mobile: 'Apri MatchApp nell’app Chrome.', desktop: 'Scopri come continuare su Chrome.',
      open: 'Apri in Chrome', explain: 'Mostra le istruzioni per Chrome', help: 'Chrome non si apre?',
      mobileHelp: 'Chrome deve essere installato. Se questo browser non riesce ad aprirlo, copia il link, apri Chrome e incollalo nella barra degli indirizzi.',
      desktopHelp: 'Copia il link, apri Chrome e incollalo nella barra degli indirizzi. Se non hai Chrome, installalo prima.',
      link: 'Link da aprire in Chrome', copy: 'Copia link', copied: 'Link copiato. Apri Chrome e incollalo nella barra degli indirizzi.',
      manual: 'Copia il link selezionato, apri Chrome e incollalo nella barra degli indirizzi.'
    },
    tr: {
      heading: 'CHROME’DA DAHA İYİ', mobile: 'MatchApp’i Chrome uygulamasında açın.', desktop: 'Chrome’da nasıl devam edeceğinizi görün.',
      open: 'Chrome’da aç', explain: 'Chrome talimatlarını göster', help: 'Chrome açılmıyor mu?',
      mobileHelp: 'Chrome yüklü olmalıdır. Bu tarayıcı Chrome’u açamıyorsa bağlantıyı kopyalayın, Chrome’u açın ve adres çubuğuna yapıştırın.',
      desktopHelp: 'Bağlantıyı kopyalayın, Chrome’u açın ve adres çubuğuna yapıştırın. Chrome yüklü değilse önce yükleyin.',
      link: 'Chrome’da açılacak bağlantı', copy: 'Bağlantıyı kopyala', copied: 'Bağlantı kopyalandı. Chrome’u açıp adres çubuğuna yapıştırın.',
      manual: 'Seçili bağlantıyı kopyalayın, Chrome’u açın ve adres çubuğuna yapıştırın.'
    },
    ru: {
      heading: 'ЛУЧШЕ В CHROME', mobile: 'Откройте MatchApp в приложении Chrome.', desktop: 'Узнайте, как продолжить в Chrome.',
      open: 'Открыть в Chrome', explain: 'Показать инструкции для Chrome', help: 'Chrome не открывается?',
      mobileHelp: 'Chrome должен быть установлен. Если этот браузер не может его открыть, скопируйте ссылку, откройте Chrome и вставьте её в адресную строку.',
      desktopHelp: 'Скопируйте ссылку, откройте Chrome и вставьте её в адресную строку. Если Chrome ещё нет, сначала установите его.',
      link: 'Ссылка для открытия в Chrome', copy: 'Копировать ссылку', copied: 'Ссылка скопирована. Откройте Chrome и вставьте её в адресную строку.',
      manual: 'Скопируйте выделенную ссылку, откройте Chrome и вставьте её в адресную строку.'
    },
    ar: {
      heading: 'أفضل على CHROME', mobile: 'افتح MatchApp في تطبيق Chrome.', desktop: 'تعرّف على كيفية المتابعة في Chrome.',
      open: 'افتح في Chrome', explain: 'اعرض تعليمات Chrome', help: 'لم يفتح Chrome؟',
      mobileHelp: 'يجب تثبيت Chrome. إذا لم يتمكن هذا المتصفح من فتحه، انسخ الرابط أدناه وافتح Chrome ثم الصقه في شريط العناوين.',
      desktopHelp: 'انسخ الرابط أدناه وافتح Chrome ثم الصقه في شريط العناوين. ثبّت Chrome أولاً إذا لم يكن لديك.',
      link: 'الرابط لفتحه في Chrome', copy: 'انسخ الرابط', copied: 'تم نسخ الرابط. افتح Chrome والصقه في شريط العناوين.',
      manual: 'انسخ الرابط المحدد وافتح Chrome ثم الصقه في شريط العناوين.'
    },
    hi: {
      heading: 'CHROME पर बेहतर', mobile: 'MatchApp को Chrome ऐप में खोलें।', desktop: 'Chrome में आगे बढ़ने का तरीका देखें।',
      open: 'Chrome में खोलें', explain: 'Chrome के निर्देश देखें', help: 'Chrome नहीं खुल रहा?',
      mobileHelp: 'Chrome इंस्टॉल होना चाहिए। यदि यह ब्राउज़र उसे नहीं खोल पाता, तो नीचे दिया लिंक कॉपी करें, Chrome खोलें और एड्रेस बार में पेस्ट करें।',
      desktopHelp: 'नीचे दिया लिंक कॉपी करें, Chrome खोलें और एड्रेस बार में पेस्ट करें। यदि Chrome नहीं है, तो पहले उसे इंस्टॉल करें।',
      link: 'Chrome में खोलने का लिंक', copy: 'लिंक कॉपी करें', copied: 'लिंक कॉपी हो गया। Chrome खोलें और एड्रेस बार में पेस्ट करें।',
      manual: 'चुने हुए लिंक को कॉपी करें, Chrome खोलें और एड्रेस बार में पेस्ट करें।'
    },
    id: {
      heading: 'LEBIH BAIK DI CHROME', mobile: 'Buka MatchApp di aplikasi Chrome.', desktop: 'Lihat cara melanjutkan di Chrome.',
      open: 'Buka di Chrome', explain: 'Tampilkan petunjuk Chrome', help: 'Chrome tidak terbuka?',
      mobileHelp: 'Chrome harus terpasang. Jika browser ini tidak dapat membukanya, salin tautan, buka Chrome, lalu tempel di kolom alamat.',
      desktopHelp: 'Salin tautan, buka Chrome, lalu tempel di kolom alamat. Pasang Chrome terlebih dahulu jika belum ada.',
      link: 'Tautan untuk dibuka di Chrome', copy: 'Salin tautan', copied: 'Tautan disalin. Buka Chrome dan tempel di kolom alamat.',
      manual: 'Salin tautan yang dipilih, buka Chrome, lalu tempel di kolom alamat.'
    },
    ja: {
      heading: 'CHROME でもっと快適に', mobile: 'ChromeアプリでMatchAppを開きます。', desktop: 'Chromeで続ける方法をご案内します。',
      open: 'Chromeで開く', explain: 'Chromeの手順を表示', help: 'Chromeが開かない場合',
      mobileHelp: 'Chromeのインストールが必要です。このブラウザから開けない場合は、下のリンクをコピーし、Chromeを開いてアドレスバーに貼り付けてください。',
      desktopHelp: '下のリンクをコピーし、Chromeを開いてアドレスバーに貼り付けてください。Chromeがない場合は、先にインストールしてください。',
      link: 'Chromeで開くリンク', copy: 'リンクをコピー', copied: 'リンクをコピーしました。Chromeを開いてアドレスバーに貼り付けてください。',
      manual: '選択されたリンクをコピーし、Chromeを開いてアドレスバーに貼り付けてください。'
    },
    ko: {
      heading: 'CHROME에서 더 편리하게', mobile: 'Chrome 앱에서 MatchApp을 여세요.', desktop: 'Chrome에서 계속하는 방법을 확인하세요.',
      open: 'Chrome에서 열기', explain: 'Chrome 사용 안내 보기', help: 'Chrome이 열리지 않나요?',
      mobileHelp: 'Chrome이 설치되어 있어야 합니다. 이 브라우저에서 열리지 않으면 아래 링크를 복사하고 Chrome을 열어 주소창에 붙여넣으세요.',
      desktopHelp: '아래 링크를 복사하고 Chrome을 열어 주소창에 붙여넣으세요. Chrome이 없다면 먼저 설치하세요.',
      link: 'Chrome에서 열 링크', copy: '링크 복사', copied: '링크를 복사했습니다. Chrome을 열어 주소창에 붙여넣으세요.',
      manual: '선택된 링크를 복사하고 Chrome을 열어 주소창에 붙여넣으세요.'
    },
    zh: {
      heading: 'CHROME 体验更佳', mobile: '在 Chrome 应用中打开 MatchApp。', desktop: '了解如何在 Chrome 中继续。',
      open: '在 Chrome 中打开', explain: '查看 Chrome 操作说明', help: 'Chrome 没有打开？',
      mobileHelp: '需要先安装 Chrome。如果当前浏览器无法打开它，请复制下方链接，打开 Chrome 并粘贴到地址栏。',
      desktopHelp: '复制下方链接，打开 Chrome 并粘贴到地址栏。如果尚未安装 Chrome，请先安装。',
      link: '要在 Chrome 中打开的链接', copy: '复制链接', copied: '链接已复制。打开 Chrome 并粘贴到地址栏。',
      manual: '复制选中的链接，打开 Chrome 并粘贴到地址栏。'
    },
    'zh-TW': {
      heading: 'CHROME 體驗更佳', mobile: '在 Chrome 應用程式中開啟 MatchApp。', desktop: '了解如何在 Chrome 中繼續。',
      open: '在 Chrome 中開啟', explain: '查看 Chrome 操作說明', help: 'Chrome 沒有開啟？',
      mobileHelp: '需要先安裝 Chrome。如果目前的瀏覽器無法開啟它，請複製下方連結，開啟 Chrome 並貼到網址列。',
      desktopHelp: '複製下方連結，開啟 Chrome 並貼到網址列。如果尚未安裝 Chrome，請先安裝。',
      link: '要在 Chrome 中開啟的連結', copy: '複製連結', copied: '連結已複製。開啟 Chrome 並貼到網址列。',
      manual: '複製選取的連結，開啟 Chrome 並貼到網址列。'
    }
  };

  function normalize(value) {
    const raw=String(value||'').trim().toLowerCase().replace(/_/g,'-');
    if(!raw)return null;
    if(raw==='zh'||raw.startsWith('zh-'))return /(?:^|-)hant(?:-|$)|^zh-(?:tw|hk|mo)(?:-|$)/.test(raw)?'zh-TW':'zh';
    const language=raw.startsWith('pt')?'pt-BR':raw.split('-')[0];
    return Object.prototype.hasOwnProperty.call(COPY,language)?language:null;
  }
  function selectedLanguage(eventLanguage) {
    const current=normalize(eventLanguage);if(current)return current;
    let saved;try{saved=normalize(window.localStorage.getItem('match_lang'));}catch(_){}
    return saved||normalize(window.MATCH_LANG)||normalize(document.documentElement.lang)||'en';
  }
  function excluded() {
    return !document.body?.classList.contains('page-home')||!/^\/(?:index\.html)?$/.test(window.location.pathname)||
      document.documentElement.matches('.kids-mode,.matchapp-android,.matchapp-ai-android')||
      Boolean(window.MatchAppNativeAuth||window.MatchAppFx)||/MatchApp(?:TVAndroid|AiAndroid|AiKidsAndroid)/i.test(window.navigator.userAgent||'')||
      window.navigator.standalone===true||Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
  }
  function alreadyChrome() {
    const ua=window.navigator.userAgent||'';
    // Other Chromium browsers and embedded WebViews can also contain Chrome/.
    if(/Edg(?:e|A|iOS)?\/|OPR\/|OPiOS\/|SamsungBrowser\/|UCBrowser\/|YaBrowser\/|Vivaldi\/|DuckDuckGo\/|\bwv\b|FBAN|FBAV|Instagram|TikTok|Line\//i.test(ua)||window.navigator.brave)return false;
    if(/CriOS\//i.test(ua))return true;
    const brands=window.navigator.userAgentData?.brands;
    if(Array.isArray(brands)&&brands.some(item=>/Microsoft Edge|Opera|Samsung Internet|Brave|Vivaldi/i.test(item.brand)))return false;
    if(Array.isArray(brands)&&brands.some(item=>item.brand==='Google Chrome'))return true;
    return /Chrome\//i.test(ua);
  }
  function platform() {
    const ua=window.navigator.userAgent||'';
    if(/Android/i.test(ua))return 'android';
    if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&Number(window.navigator.maxTouchPoints||0)>1))return 'ios';
    return 'desktop';
  }
  function element(tag,className) {
    const node=document.createElement(tag);if(className)node.className=className;return node;
  }

  function start() {
    if(excluded()||alreadyChrome()||document.getElementById('ma-browser-chrome-invitation'))return;
    const primary=document.querySelector('[data-browser-banner=""]');
    if(!primary?.parentElement)return;
    const device=platform(),mobile=device!=='desktop';
    let language=selectedLanguage(),statusKind='',copying=false;
    const card=element('aside','ma-chrome-invitation');card.id='ma-browser-chrome-invitation';
    card.setAttribute('role','region');card.setAttribute('aria-labelledby','ma-chrome-title');
    card.setAttribute('data-ma-pill-exclude','');card.dataset.device=device;
    const row=element('div','ma-chrome-row'),copy=element('div','ma-chrome-copy');
    const heading=element('h2');heading.id='ma-chrome-title';
    const description=element('p');description.id='ma-chrome-description';copy.append(heading,description);
    const action=element(mobile?'a':'button','ma-chrome-action');
    const arrow=element('span','ma-chrome-arrow');arrow.setAttribute('aria-hidden','true');action.append(arrow);
    action.setAttribute('aria-describedby',description.id);
    if(mobile)action.href=device==='android'?ANDROID:IOS;
    else{action.type='button';action.setAttribute('aria-expanded','false');}
    row.append(copy,action);
    const help=element('details','ma-chrome-help');help.id='ma-chrome-help';help.hidden=true;
    const summary=element('summary');
    const instructions=element('p','ma-chrome-instructions');instructions.id='ma-chrome-instructions';
    const label=element('label','ma-chrome-link-label');label.htmlFor='ma-chrome-link-value';
    const tools=element('div','ma-chrome-link-tools');
    const input=element('input','ma-chrome-link-value');input.id='ma-chrome-link-value';
    input.type='text';input.readOnly=true;input.value=SITE;input.dir='ltr';input.spellcheck=false;input.autocomplete='off';
    const copyButton=element('button','ma-chrome-copy-link');copyButton.type='button';
    copyButton.setAttribute('aria-describedby',instructions.id);
    const status=element('p','ma-chrome-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    tools.append(input,copyButton);help.append(summary,instructions,label,tools,status);card.append(row,help);
    action.setAttribute('aria-controls',help.id);

    function render(eventLanguage) {
      card.hidden=excluded()||alreadyChrome();if(card.hidden)return;
      language=selectedLanguage(eventLanguage);const c=COPY[language];
      card.lang=language;card.dir=language==='ar'?'rtl':'ltr';heading.textContent=c.heading;
      description.textContent=mobile?c.mobile:c.desktop;
      action.setAttribute('aria-label',mobile?c.open:c.explain);action.title=mobile?c.open:c.explain;
      arrow.textContent=language==='ar'?'←':'→';summary.textContent=mobile?c.help:c.explain;
      instructions.textContent=mobile?c.mobileHelp:c.desktopHelp;label.textContent=c.link;
      copyButton.textContent=c.copy;status.textContent=statusKind?c[statusKind]:'';
    }
    function revealHelp() {
      help.hidden=false;help.open=true;
      if(!mobile)action.setAttribute('aria-expanded','true');
    }
    action.addEventListener('click',()=>{
      // Do not cancel or defer the mobile anchor's user-initiated app handoff.
      if(mobile){revealHelp();return;}
      if(help.open){help.open=false;action.setAttribute('aria-expanded','false');return;}
      revealHelp();copyButton.focus({preventScroll:true});
    });
    help.addEventListener('toggle',()=>{if(!mobile)action.setAttribute('aria-expanded',String(help.open));});
    copyButton.addEventListener('click',async()=>{
      if(copying)return;copying=true;copyButton.disabled=true;
      try{
        if(typeof window.navigator.clipboard?.writeText!=='function')throw new Error('Manual copy required');
        await window.navigator.clipboard.writeText(SITE);statusKind='copied';
      }catch(_){
        statusKind='manual';input.focus({preventScroll:true});input.select();input.setSelectionRange(0,SITE.length);
      }finally{
        copying=false;copyButton.disabled=false;status.textContent=COPY[language][statusKind];
      }
    });
    function languageChanged(event) {
      const detail=event.detail;render(typeof detail==='string'?detail:detail&&(detail.lang||detail.language));
    }
    ['matchapp:langchange','matchapp:languagechange'].forEach(name=>{
      document.addEventListener(name,languageChanged);window.addEventListener(name,languageChanged);
    });
    window.addEventListener('storage',event=>{if(event.key==='match_lang'||event.key===null)render(event.newValue);});
    window.addEventListener('pageshow',()=>render());
    window.addEventListener('matchapp:installstate',()=>render());
    window.addEventListener('appinstalled',()=>{card.hidden=true;});
    render();primary.after(card);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window, document);
