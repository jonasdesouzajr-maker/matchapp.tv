/* Windows promotion. The existing install.js owns the install event and the prompt. */
(() => {
  'use strict';
  const host = document.getElementById('ma-windows');
  const guide = !!document.getElementById('win-guide');
  const ua = navigator.userAgent || '';
  const windows = /Windows NT/i.test(ua) || navigator.userAgentData?.platform === 'Windows';
  if (!host || host.shadowRoot ||
      /^\/kids(?:\/|$)/.test(location.pathname) || /MatchApp.*Android|Android.*; wv\)/i.test(ua)) return;

  const words = {
    "en": [
      "On Windows",
      "Pick a mood. Find a movie or series to match.",
      "Install web app",
      "Via matchapp.tv · No installer file",
      "Coming soon · Direct Windows download and Microsoft Store release",
      "Open matchapp.tv in Edge or Chrome on your PC. If you see the install icon in the address bar, select it and confirm. Otherwise, check the browser menu or keep using the site.",
      "How to install",
      "Web app installed",
      "Windows preview",
      "Create a free account",
      "Save your picks and earn daily check-in rewards. No card needed."
    ],
    "pt-BR": [
      "No Windows",
      "Escolha um clima e encontre um filme ou série que combine com você.",
      "Instalar app web",
      "Pelo matchapp.tv · Sem baixar instalador",
      "Em breve · Download direto para Windows e lançamento na Microsoft Store",
      "Abra matchapp.tv no Edge ou Chrome no seu PC. Se aparecer o ícone de instalação na barra de endereços, clique nele e confirme. Se não aparecer, confira o menu do navegador ou continue usando o site.",
      "Como instalar",
      "App web instalado",
      "Prévia para Windows",
      "Criar conta grátis",
      "Salve suas escolhas e ganhe recompensas diárias. Sem cartão."
    ],
    "es": [
      "En Windows",
      "Elige tu estado de ánimo y encuentra una película o serie a tu gusto.",
      "Instalar app web",
      "Desde matchapp.tv · Sin instalador",
      "Pronto para Windows por descarga directa y en Microsoft Store.",
      "Abre matchapp.tv en Edge o Chrome en tu PC. Si ves el icono de instalación en la barra de direcciones, selecciónalo y confirma. Si no aparece, revisa el menú del navegador o sigue usando el sitio.",
      "Cómo instalar",
      "App web instalada",
      "Vista previa para Windows",
      "Crear una cuenta gratis",
      "Guarda tus favoritos, recibe avisos y consigue recompensas al hacer check-in cada día en la web. Sin tarjeta."
    ],
    "fr": [
      "Sur Windows",
      "Choisissez votre humeur et trouvez un film ou une série qui vous correspond.",
      "Installer l’appli web",
      "Via matchapp.tv · Sans fichier d’installation",
      "Bientôt sur Windows en téléchargement direct et dans le Microsoft Store.",
      "Ouvrez matchapp.tv dans Edge ou Chrome sur votre PC. Si l’icône d’installation apparaît dans la barre d’adresse, cliquez dessus et confirmez. Sinon, consultez le menu du navigateur ou continuez sur le site.",
      "Comment installer l’appli",
      "Appli web installée",
      "Aperçu pour Windows",
      "Créer un compte gratuit",
      "Enregistrez vos favoris, recevez des alertes et validez votre passage chaque jour sur le site pour obtenir une récompense. Sans carte bancaire."
    ],
    "it": [
      "Su Windows",
      "Scegli il tuo umore e trova un film o una serie in sintonia con te.",
      "Installa l’app web",
      "Da matchapp.tv · Senza file di installazione",
      "Presto per Windows con download diretto e su Microsoft Store.",
      "Apri matchapp.tv in Edge o Chrome sul PC. Se vedi l’icona di installazione nella barra degli indirizzi, selezionala e conferma. Altrimenti, controlla il menu del browser o continua a usare il sito.",
      "Come installare l’app",
      "App web installata",
      "Anteprima per Windows",
      "Crea un account gratuito",
      "Salva i tuoi preferiti, ricevi avvisi e fai il check-in ogni giorno sul sito per ottenere premi. Non serve una carta."
    ],
    "de": [
      "Unter Windows",
      "Wähle deine Stimmung und finde den passenden Film oder die passende Serie.",
      "Web-App installieren",
      "Über matchapp.tv · Ohne Installationsdatei",
      "Bald für Windows als Direktdownload und im Microsoft Store.",
      "Öffne matchapp.tv in Edge oder Chrome auf deinem PC. Wenn du das Installationssymbol in der Adressleiste siehst, wähle es aus und bestätige. Sonst schau im Browsermenü nach oder nutze die Website weiter.",
      "So funktioniert die Installation",
      "Web-App installiert",
      "Vorschau für Windows",
      "Kostenlos registrieren",
      "Speichere Favoriten, erhalte Benachrichtigungen und hol dir beim täglichen Check-in auf der Website deine Belohnung. Keine Karte nötig."
    ],
    "tr": [
      "Windows’ta",
      "Ruh halini seç, sana uygun bir film veya dizi bul.",
      "Web uygulamasını yükle",
      "matchapp.tv üzerinden · Kurulum dosyası yok",
      "Windows sürümü yakında doğrudan indirilebilecek ve Microsoft Store’da olacak.",
      "Bilgisayarında Edge veya Chrome ile matchapp.tv’yi aç. Adres çubuğunda yükleme simgesi varsa simgeyi seç ve onayla. Yoksa tarayıcı menüsüne bak veya siteyi kullanmaya devam et.",
      "Nasıl yüklenir?",
      "Web uygulaması yüklendi",
      "Windows önizlemesi",
      "Ücretsiz hesap oluştur",
      "Seçimlerini kaydet, bildirim al ve sitede her gün giriş ödülünü topla. Kart gerekmez."
    ],
    "ru": [
      "На Windows",
      "Выберите настроение и найдите подходящий фильм или сериал.",
      "Установить веб-приложение",
      "С matchapp.tv · Без установочного файла",
      "Скоро версию для Windows можно будет скачать напрямую и в Microsoft Store.",
      "Откройте matchapp.tv в Edge или Chrome на компьютере. Если в адресной строке есть значок установки, нажмите на него и подтвердите действие. Если нет, проверьте меню браузера или продолжайте пользоваться сайтом.",
      "Как установить",
      "Веб-приложение установлено",
      "Предварительная версия для Windows",
      "Создать бесплатный аккаунт",
      "Сохраняйте избранное, получайте уведомления и отмечайтесь на сайте каждый день, чтобы забрать награду. Карта не нужна."
    ],
    "ar": [
      "على Windows",
      "اختر مزاجك واعثر على فيلم أو مسلسل يناسبك.",
      "تثبيت تطبيق الويب",
      "عبر matchapp.tv · بدون ملف تثبيت",
      "قريبًا على Windows للتنزيل المباشر ومن متجر Microsoft Store.",
      "افتح matchapp.tv في Edge أو Chrome على الكمبيوتر. إذا ظهرت أيقونة التثبيت في شريط العناوين، فاخترها وأكّد التثبيت. وإلا فابحث في قائمة المتصفح أو واصل استخدام الموقع.",
      "طريقة التثبيت",
      "تم تثبيت تطبيق الويب",
      "نسخة Windows التجريبية",
      "إنشاء حساب مجاني",
      "احفظ اختياراتك وتلقَّ التنبيهات وسجّل حضورك يوميًا على الموقع لتحصل على مكافآتك. لا حاجة إلى بطاقة دفع."
    ],
    "hi": [
      "Windows पर",
      "अपना मूड चुनें और उससे मेल खाती फ़िल्म या सीरीज़ खोजें।",
      "वेब ऐप इंस्टॉल करें",
      "matchapp.tv से · बिना इंस्टॉलर फ़ाइल के",
      "Windows के लिए जल्द ही सीधे और Microsoft Store से डाउनलोड कर सकेंगे।",
      "अपने पीसी पर Edge या Chrome में matchapp.tv खोलें। पता बार में इंस्टॉल आइकॉन दिखे तो उसे चुनें और पुष्टि करें। नहीं दिखे तो ब्राउज़र मेन्यू देखें या साइट का इस्तेमाल जारी रखें।",
      "इंस्टॉल कैसे करें",
      "वेब ऐप इंस्टॉल हो गया",
      "Windows की झलक",
      "मुफ़्त खाता बनाएँ",
      "अपनी पसंद सहेजें, अलर्ट पाएँ और वेबसाइट पर रोज़ चेक इन करके इनाम लें। कार्ड की ज़रूरत नहीं है।"
    ],
    "id": [
      "Di Windows",
      "Pilih suasana hati dan temukan film atau serial yang cocok.",
      "Instal aplikasi web",
      "Lewat matchapp.tv · Tanpa file instalasi",
      "Versi Windows segera hadir untuk diunduh langsung dan melalui Microsoft Store.",
      "Buka matchapp.tv di Edge atau Chrome pada PC Anda. Jika ada ikon instal di kolom alamat, pilih ikon itu lalu konfirmasi. Jika tidak ada, periksa menu browser atau lanjutkan menggunakan situs.",
      "Cara menginstal",
      "Aplikasi web terinstal",
      "Pratinjau Windows",
      "Buat akun gratis",
      "Simpan pilihanmu, terima notifikasi, dan klaim hadiah dengan check-in setiap hari di situs ini. Tanpa kartu pembayaran."
    ],
    "ja": [
      "Windows で",
      "今の気分を選んで、ぴったりの映画やドラマを見つけよう。",
      "ウェブアプリをインストール",
      "matchapp.tv から直接 · インストーラー不要",
      "Windows 版は近日中に公式サイトと Microsoft Store からダウンロードできるようになります。",
      "パソコンの Edge または Chrome で matchapp.tv を開きます。アドレスバーにインストールアイコンがあれば、選択して確定します。なければブラウザーのメニューを確認するか、そのままサイトをご利用ください。",
      "インストール方法",
      "ウェブアプリをインストール済み",
      "Windows 版プレビュー",
      "無料アカウントを作成",
      "お気に入りを保存して、通知を受け取れます。サイトで毎日チェックインして特典を獲得しましょう。カードは不要です。"
    ],
    "ko": [
      "Windows에서",
      "지금 기분을 고르고 딱 맞는 영화나 시리즈를 찾아보세요.",
      "웹 앱 설치",
      "matchapp.tv에서 바로 설치 · 설치 파일 불필요",
      "곧 공식 사이트와 Microsoft Store에서 Windows 버전을 다운로드할 수 있습니다.",
      "PC에서 Edge나 Chrome으로 matchapp.tv를 여세요. 주소 표시줄에 설치 아이콘이 보이면 선택하고 확인하세요. 보이지 않으면 브라우저 메뉴를 확인하거나 사이트를 계속 이용하세요.",
      "설치 방법",
      "웹 앱 설치 완료",
      "Windows 버전 미리 보기",
      "무료 계정 만들기",
      "마음에 드는 작품을 저장하고 알림을 받아 보세요. 웹사이트에서 매일 출석하면 보상도 받을 수 있어요. 카드는 필요 없어요."
    ],
    "zh": [
      "在 Windows 上",
      "选择此刻的心情，找到合拍的电影或剧集。",
      "安装网页应用",
      "通过 matchapp.tv 安装 · 无需安装包",
      "Windows 版即将上线，届时可直接下载或从 Microsoft Store 获取。",
      "在电脑上用 Edge 或 Chrome 打开 matchapp.tv。如果地址栏中有安装图标，请点击并确认。如果没有，请查看浏览器菜单或继续使用网站。",
      "如何安装",
      "网页应用已安装",
      "Windows 版预览",
      "免费注册",
      "收藏喜欢的影片，接收提醒，每天在网站签到领取奖励。无需绑定银行卡。"
    ],
    "zh-TW": [
      "在 Windows 上",
      "選擇此刻的心情，找到合拍的電影或影集。",
      "安裝網頁應用程式",
      "透過 matchapp.tv 安裝 · 免下載安裝檔",
      "Windows 版即將推出，屆時可直接下載或從 Microsoft Store 取得。",
      "在電腦上用 Edge 或 Chrome 開啟 matchapp.tv。如果網址列有安裝圖示，請點選並確認。若沒有，請查看瀏覽器選單或繼續使用網站。",
      "如何安裝",
      "網頁應用程式已安裝",
      "Windows 版預覽",
      "免費註冊",
      "收藏喜歡的影片、接收提醒，每天在網站簽到領取獎勵。無須綁定信用卡。"
    ]
  };
  const installed = () => navigator.standalone === true ||
    !!window.matchMedia?.('(display-mode: standalone)').matches ||
    !!window.matchAppInstallState?.isInstalled?.();
  const ready = () => windows && typeof window.installMatchApp === 'function' &&
    typeof deferredInstallPrompt !== 'undefined' && !!deferredInstallPrompt &&
    typeof secureInstallContext === 'function' && secureInstallContext();
  const root = host.attachShadow({mode:'open'});
  // Free membership is also available in the browser on non-Windows devices.
  const invitation = document.createElement('div');
  invitation.id = 'ma-free-account';
  invitation.hidden = true;
  invitation.setAttribute('data-ma-pill-exclude','');
  const discovery = !guide && document.documentElement.classList.contains('ma-plain-browser')
    ? document.getElementById('matcher') : null;
  if (discovery) { invitation.setAttribute('data-inline',''); discovery.append(invitation); }
  else host.after(invitation);
  const account = invitation.attachShadow({mode:'open'});
  const link = document.createElement('a');
  link.href = '/?openAuth=1';
  const benefits = document.createElement('p');
  const row = document.createElement('div');
  row.className = 'membership';
  row.append(benefits,link);
  link.addEventListener('click', e => {
    if (guide || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
        typeof window.openAuthModal !== 'function' || typeof window.switchAuthTab !== 'function') return;
    e.preventDefault();
    window.openAuthModal();
    window.switchAuthTab('signup');
  });
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/desktop/windows-poster.css?v=20261230-2&discovery=20261231-1';
  let styled = false;
  style.onload = () => { styled = true; render(); };
  const accountStyle = style.cloneNode();
  let signedIn = window.isUserLoggedIn === true, accountReady = false;
  accountStyle.onload = () => { accountReady = true; render(); };
  account.append(accountStyle,row);
  document.addEventListener('matchapp:authchange', event => {
    signedIn = event.detail?.signedIn ?? (window.isUserLoggedIn === true);
    render();
  });
  const template = document.createElement('template');
  template.innerHTML = `
    <section aria-labelledby="win-name">
      <div class="poster">
        <figure>
          <img width="1774" height="887" alt="" decoding="async">
          <figcaption data-copy="8"></figcaption>
        </figure>
        <div class="copy">
          <div class="platform">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z"/></svg>
            <span data-copy="0"></span>
          </div>
          <h2 id="win-name" translate="no" dir="ltr">MatchApp <em>Ai</em></h2>
          <p class="tag" data-copy="1"></p>
          <button type="button" aria-controls="win-help" aria-expanded="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
            <span></span>
          </button>
          <p role="status" data-copy="7" hidden></p>
          <div class="origin">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 3.5 5v6q.2 7 8.5 11 8.3-4 8.5-11V5zM8 12l3 3 5-6"/></svg>
            <span data-copy="3"></span>
          </div>
        </div>
      </div>
      <div class="foot">
        <span data-copy="4"></span>
        <a href="/desktop/windows.html"><span data-copy="6"></span> <b aria-hidden="true">↗</b></a>
      </div>
      <div id="win-help" data-copy="5" hidden></div>
    </section>`;
  root.append(style, template.content.cloneNode(true));
  const get = selector => root.querySelector(selector);
  const button = get('button'), help = get('#win-help');
  const image = get('img');
  image.loading = guide ? 'eager' : 'lazy';
  if (guide) get('a').remove();
  let language, confirmed = false;
  function locale(value) {
    let saved;
    try { saved = localStorage.getItem('match_lang'); } catch {}
    const raw = String(value || saved || window.MATCH_LANG ||
      (guide && navigator.language) || document.documentElement.lang || 'en').replace(/_/g,'-').toLowerCase();
    const key = /^pt(-|$)/.test(raw) ? 'pt-BR' : /^zh-(hant|tw|hk|mo)(-|$)/.test(raw) ? 'zh-TW' : raw.split('-')[0];
    return Object.hasOwn(words, key) ? key : 'en';
  }
  function setHelp(open) {
    help.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) help.scrollIntoView?.({block:'nearest'});
  }
  function render() {
    const done = confirmed || installed();
    const key = language || locale();
    const copy = words[key];
    invitation.hidden = !accountReady || signedIn;
    row.lang = key;
    row.dir = key === 'ar' ? 'rtl' : 'ltr';
    benefits.textContent = copy[10];
    link.textContent = copy[9];
    host.hidden = !styled || (!guide && (done || !windows));
    if (host.hidden) return;
    if (!image.hasAttribute('src')) image.src = '/desktop/windows-cinema.webp';
    get('section').lang = key;
    get('.copy').dir = get('.foot').dir = help.dir = key === 'ar' ? 'rtl' : 'ltr';
    root.querySelectorAll('[data-copy]').forEach(node => { node.textContent = copy[node.dataset.copy]; });
    button.hidden = done;
    get('[role=status]').hidden = !done;
    get('button span').textContent = copy[windows ? 2 : 6];
    if (done || ready()) setHelp(false);
  }
  button.addEventListener('click', () => {
    if (installed() || confirmed) return render();
    if (!ready()) return setHelp(help.hidden);
    setHelp(false);
    // Preserve the user's click all the way to Chromium. Acceptance is not installation.
    window.installMatchApp().catch(() => setHelp(true));
  });
  window.addEventListener('appinstalled', () => { confirmed = true; render(); });
  window.addEventListener('beforeinstallprompt', () => { confirmed = false; render(); });
  window.addEventListener('matchapp:installstate', render);
  window.addEventListener('storage', e => {
    if (e.key === 'match_lang' || e.key === null) { language = locale(e.newValue); render(); }
  });
  function change(e) {
    language = locale(typeof e.detail === 'string' ? e.detail : e.detail?.lang || e.detail?.language);
    render();
  }
  for (const name of ['matchapp:langchange','matchapp:languagechange']) {
    document.addEventListener(name, change);
    window.addEventListener(name, change);
  }
})();
