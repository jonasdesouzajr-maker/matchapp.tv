/* Browser-only, voluntary Vakinha support. The static campaign link works without JavaScript. */
(function (window, document) {
  'use strict';

  const copy = {
    en: {
      kicker: 'Support independent development',
      title: 'Help us build what comes next.',
      body: 'Your support helps Jonas fund the development tools behind MatchApp Ai and other independent apps. Every contribution or share helps us keep creating and improving.',
      cta: 'Support on Vakinha',
      note: 'Voluntary support. Opens the campaign on Vakinha in a new tab.'
    },
    'pt-BR': {
      kicker: 'Apoie o desenvolvimento independente',
      title: 'Ajude nossas ideias a ir mais longe.',
      body: 'Seu apoio ajuda Jonas a custear as ferramentas de desenvolvimento usadas no MatchApp Ai e em outros aplicativos independentes. Cada contribuição ou compartilhamento nos ajuda a continuar criando e aprimorando.',
      cta: 'Apoiar na Vakinha',
      note: 'Apoio voluntário. Abre a campanha na Vakinha em uma nova aba.'
    },
    es: {
      kicker: 'Apoya el desarrollo independiente',
      title: 'Ayúdanos a crear lo que viene.',
      body: 'Tu apoyo ayuda a Jonas a financiar las herramientas de desarrollo de MatchApp Ai y de otras aplicaciones independientes. Cada contribución o difusión de la campaña nos ayuda a seguir creando y mejorando.',
      cta: 'Apoyar en Vakinha',
      note: 'Apoyo voluntario. La campaña en Vakinha se abre en una pestaña nueva.'
    },
    fr: {
      kicker: 'Soutenez le développement indépendant',
      title: 'Aidez-nous à créer la suite.',
      body: 'Votre soutien aide Jonas à financer les outils de développement de MatchApp Ai et d’autres applications indépendantes. Chaque contribution ou partage nous aide à continuer à créer et à améliorer nos applications.',
      cta: 'Soutenir sur Vakinha',
      note: 'Soutien volontaire. La campagne Vakinha s’ouvre dans un nouvel onglet.'
    },
    de: {
      kicker: 'Unterstütze unabhängige Entwicklung',
      title: 'Hilf uns, Neues zu schaffen.',
      body: 'Deine Unterstützung hilft Jonas, die Entwicklungswerkzeuge für MatchApp Ai und andere unabhängige Apps zu finanzieren. Jeder Beitrag und jedes Teilen der Kampagne helfen uns, Neues zu schaffen und unsere Apps zu verbessern.',
      cta: 'Auf Vakinha unterstützen',
      note: 'Freiwillige Unterstützung. Die Kampagne auf Vakinha öffnet sich in einem neuen Tab.'
    },
    it: {
      kicker: 'Sostieni lo sviluppo indipendente',
      title: 'Aiutaci a creare il futuro.',
      body: 'Il tuo sostegno aiuta Jonas a finanziare gli strumenti di sviluppo di MatchApp Ai e di altre app indipendenti. Ogni contributo o condivisione ci aiuta a continuare a creare e migliorare.',
      cta: 'Sostieni su Vakinha',
      note: 'Sostegno volontario. La campagna su Vakinha si apre in una nuova scheda.'
    },
    tr: {
      kicker: 'Bağımsız geliştirmeyi destekleyin',
      title: 'Bir sonraki adımı birlikte atalım.',
      body: 'Desteğiniz, Jonas’ın MatchApp Ai ve diğer bağımsız uygulamalarda kullandığı geliştirme araçlarını finanse etmesine yardımcı olur. Her katkı veya paylaşım, üretmeye ve geliştirmeye devam etmemize destek olur.',
      cta: 'Vakinha üzerinden destekleyin',
      note: 'Destek isteğe bağlıdır. Vakinha kampanyası yeni bir sekmede açılır.'
    },
    ru: {
      kicker: 'Поддержите независимую разработку',
      title: 'Помогите нам создавать новое.',
      body: 'Ваша поддержка помогает Jonas оплачивать инструменты для разработки MatchApp Ai и других независимых приложений. Каждый взнос или репост помогает нам продолжать создавать и совершенствовать приложения.',
      cta: 'Поддержать на Vakinha',
      note: 'Поддержка добровольная. Кампания на Vakinha откроется в новой вкладке.'
    },
    ar: {
      kicker: 'ادعم تطوير التطبيقات المستقلة',
      title: 'ساعدنا على بناء ما هو قادم.',
      body: 'يساعد دعمك Jonas على تمويل أدوات تطوير MatchApp Ai والتطبيقات المستقلة الأخرى. كل مساهمة أو مشاركة للحملة تساعدنا على مواصلة الابتكار والتحسين.',
      cta: 'ادعمنا عبر Vakinha',
      note: 'الدعم اختياري. تُفتح الحملة على Vakinha في علامة تبويب جديدة.'
    },
    hi: {
      kicker: 'स्वतंत्र ऐप विकास को सहयोग दें',
      title: 'हमारी अगली पहल को साकार करने में साथ दें।',
      body: 'आपका सहयोग Jonas को MatchApp Ai और अन्य स्वतंत्र ऐप के विकास में इस्तेमाल होने वाले टूल का खर्च उठाने में मदद करता है। हर योगदान या अभियान को साझा करना हमें नई चीज़ें बनाने और सुधार करने में मदद करता है।',
      cta: 'Vakinha पर सहयोग दें',
      note: 'सहयोग स्वैच्छिक है। Vakinha पर अभियान एक नए टैब में खुलेगा।'
    },
    id: {
      kicker: 'Dukung pengembangan independen',
      title: 'Bantu kami mewujudkan langkah berikutnya.',
      body: 'Dukungan Anda membantu Jonas membiayai alat pengembangan untuk MatchApp Ai dan aplikasi independen lainnya. Dengan berkontribusi atau membagikan kampanye ini, Anda membantu kami terus berkarya dan melakukan perbaikan.',
      cta: 'Dukung di Vakinha',
      note: 'Dukungan bersifat sukarela. Kampanye di Vakinha akan terbuka di tab baru.'
    },
    ja: {
      kicker: '個人開発を応援する',
      title: '次の一歩を、一緒につくりましょう。',
      body: '皆さまのご支援は、Jonas が MatchApp Ai やその他の個人開発アプリに使う開発ツールの費用をまかなう助けになります。ご支援やキャンペーンのシェアが、開発と改善を続ける力になります。',
      cta: 'Vakinhaで応援する',
      note: 'ご支援は任意です。Vakinhaのキャンペーンを新しいタブで開きます。'
    },
    ko: {
      kicker: '독립 앱 개발을 응원해 주세요',
      title: '다음 단계를 함께 만들어 주세요.',
      body: '여러분의 후원은 Jonas가 MatchApp Ai와 다른 독립 앱을 만드는 데 필요한 개발 도구 비용을 마련하는 데 도움이 됩니다. 후원이나 캠페인 공유 하나하나가 계속 만들고 개선하는 힘이 됩니다.',
      cta: 'Vakinha에서 후원하기',
      note: '후원은 자율입니다. Vakinha 캠페인이 새 탭에서 열립니다.'
    },
    zh: {
      kicker: '支持独立开发',
      title: '帮助我们创造更多可能。',
      body: '您的支持将帮助 Jonas 支付开发 MatchApp Ai 和其他独立应用所需的工具费用。每一份支持或每一次分享，都能帮助我们继续创造与改进。',
      cta: '前往 Vakinha 支持',
      note: '支持完全自愿。将在新标签页中打开 Vakinha 筹款活动。'
    },
    'zh-TW': {
      kicker: '支持獨立開發',
      title: '幫助我們創造更多可能。',
      body: '您的支持能幫助 Jonas 支付開發 MatchApp Ai 和其他獨立應用程式所需的工具費用。每一份支持或每一次分享，都能幫助我們持續創作與改進。',
      cta: '前往 Vakinha 支持',
      note: '自願支持。將在新分頁開啟 Vakinha 募資活動。'
    }
  };

  function normalize(value) {
    const parts = String(value || '').trim().toLowerCase().replace(/_/g, '-').split('-');
    if (parts[0] === 'pt') return 'pt-BR';
    if (parts[0] === 'zh') {
      if (parts.includes('hans')) return 'zh';
      return parts.some(part => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-TW' : 'zh';
    }
    return Object.prototype.hasOwnProperty.call(copy, parts[0]) ? parts[0] : null;
  }

  function selectedLanguage(eventLanguage) {
    const current = normalize(eventLanguage);
    if (current) return current;
    let saved;
    try { saved = normalize(window.localStorage.getItem('match_lang')); } catch (_) {}
    return saved || normalize(window.MATCH_LANG) || normalize(document.documentElement.lang) || 'en';
  }

  function excludedSurface() {
    return document.documentElement.matches('.kids-mode, .matchapp-android, .matchapp-ai-android') ||
      /^\/kids(?:\/|$)/i.test(window.location.pathname) || Boolean(window.MatchAppNativeAuth) ||
      /\bMatchApp(?:TVAndroid|AiAndroid|AiKidsAndroid)\b/i.test(window.navigator.userAgent || '');
  }

  function start() {
    const section = document.getElementById('ma-vakinha-support');
    if (!section) return;

    function render(eventLanguage) {
      section.hidden = excludedSurface();
      if (section.hidden) return;
      const language = selectedLanguage(eventLanguage);
      section.lang = language;
      section.dir = language === 'ar' ? 'rtl' : 'ltr';
      section.querySelectorAll('[data-vakinha-copy]').forEach(node => {
        const text = copy[language][node.getAttribute('data-vakinha-copy')];
        if (typeof text === 'string' && node.textContent !== text) node.textContent = text;
      });
    }

    function languageChanged(event) {
      const detail = event.detail;
      render(typeof detail === 'string' ? detail : detail && (detail.lang || detail.language));
    }

    ['matchapp:langchange', 'matchapp:languagechange'].forEach(name => {
      document.addEventListener(name, languageChanged);
      window.addEventListener(name, languageChanged);
    });
    window.addEventListener('storage', event => {
      if (event.key === 'match_lang' || event.key === null) render(event.newValue);
    });
    window.addEventListener('pageshow', () => render());
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})(window, document);
