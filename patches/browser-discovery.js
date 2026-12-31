/* Browser Home uses the existing Ask AI route, account controller and daily allowance.
 * Query parameters can prepare a draft but never submit one. */
(() => {
  'use strict';
  const root = document.getElementById('matcher');
  if (!root || !document.documentElement.classList.contains('ma-plain-browser') ||
      !document.body.classList.contains('page-home')) return;

  const strings = {
    en: ['Ask AI','Mystery under 90 min…','Movie end time calculator','What to read next','Where to watch','Suggest a film or one episode up to {n} minutes long. Include the runtime and where I can watch it.'],
    pt: ['Perguntar à IA','Mistério de até 90 min…','Que horas termina?','O que ler','Onde assistir','Sugira um filme ou episódio de até {n} minutos. Inclua a duração e onde assistir.'],
    es: ['Preguntar','Un misterio ligero de hasta 90 minutos…','Calcular hora de fin','Qué leer','Dónde ver','Recomienda una película o episodio de hasta {n} minutos. Indica la duración y dónde verlo.'],
    fr: ['Demander','Un polar léger de moins de 90 min…','Heure de fin','Que lire','Où regarder','Propose un film ou un épisode de {n} min maximum. Indique la durée et où le voir.'],
    de: ['KI fragen','Ein leichter Krimi unter 90 Minuten…','Endzeit berechnen','Lesetipps','Wo streamen','Empfiehl einen Film oder eine Folge mit höchstens {n} Minuten. Nenne Laufzeit und Anbieter.'],
    it: ['Chiedi','Un giallo leggero entro 90 minuti…','Calcola la fine','Cosa leggere','Dove guardare','Suggerisci un film o un episodio di massimo {n} minuti. Indica durata e dove guardarlo.'],
    tr: ['YZ’ye sor','90 dakikadan kısa bir gizem filmi…','Bitiş saati','Ne okumalı','Nerede izlenir','En fazla {n} dakikalık bir film veya bölüm öner. Süresini ve nerede izleyebileceğimi belirt.'],
    ru: ['Спросить','Лёгкий детектив до 90 минут…','Время окончания','Что почитать','Где смотреть','Предложи фильм или серию до {n} минут. Укажи длительность и где посмотреть.'],
    ar: ['اسأل','فيلم غموض خفيف أقل من ٩٠ دقيقة…','وقت الانتهاء','ماذا أقرأ','أين أشاهد','اقترح فيلمًا أو حلقة لا تتجاوز {n} دقيقة واذكر المدة وأين أشاهدها.'],
    hi: ['AI से पूछें','90 मिनट से कम की रहस्य फ़िल्म…','समाप्ति का समय','क्या पढ़ें','कहाँ देखें','अधिकतम {n} मिनट की फ़िल्म या एपिसोड सुझाएँ। अवधि और कहाँ देखें यह भी बताएँ।'],
    id: ['Tanya AI','Misteri ringan di bawah 90 menit…','Hitung jam selesai','Rekomendasi buku','Tempat menonton','Sarankan film atau episode maksimal {n} menit. Sertakan durasi dan tempat menontonnya.'],
    ja: ['AIに聞く','90分以内の軽いミステリー…','終了時刻を計算','次に読む本','配信先','{n}分以内の映画かドラマ1話を、長さと配信先も含めて教えて。'],
    ko: ['AI에 질문','90분 이내의 가벼운 미스터리…','종료 시간 계산','읽을 책','시청 방법','{n}분 이내의 영화나 에피소드 한 편을 러닝타임과 시청 가능한 곳을 포함해 추천해 줘.'],
    zh: ['问 AI','90 分钟内的轻松悬疑片…','结束时间','下一本书','观看平台','推荐一部电影或一集电视剧，时长不超过 {n} 分钟。注明时长和观看平台。'],
    tw: ['問 AI','90 分鐘內的輕鬆懸疑片…','結束時間','下一本書','觀看平台','推薦一部電影或一集影集，長度不超過 {n} 分鐘。請註明片長及觀看平台。']
  };
  const form = root.querySelector('form');
  const input = form.elements.namedItem('q');
  const paths = root.querySelectorAll('.pick-paths a');
  const search = new URLSearchParams(location.search);
  const raw = search.get('minutes') || '';
  const minutes = /^[1-9]\d{0,3}$/.test(raw) && +raw <= 1440 ? Number(raw) : null;
  let dirty = Boolean(input.value);
  input.addEventListener('input', () => { dirty = true; });
  function paint() {
    const lang = String(window.MATCH_LANG || document.documentElement.lang || 'en').toLowerCase();
    const key = /^zh-(tw|hant|hk)/.test(lang) ? 'tw' : lang.split('-')[0];
    const copy = Object.hasOwn(strings,key) ? strings[key] : strings.en;
    root.setAttribute('aria-label',copy[0]);
    input.setAttribute('aria-label',copy[0] + ' · Jonas');
    input.placeholder = copy[1];
    form.querySelector('button span').textContent = copy[0];
    paths.forEach((a,i) => { a.querySelector('span').textContent = copy[i+2]; });
    paths[0].href = key === 'pt' ? '/pt-br/noite-de-filme/' : '/watch-night/';
    paths[2].href = key === 'pt' ? '/br/' : '/where-to-watch/';
    if (minutes && !dirty) input.value = copy[5].replace('{n}', String(minutes));
  }
  form.addEventListener('submit', event => {
    if (!input.value.trim()) { event.preventDefault(); input.focus(); }
  });
  document.addEventListener('matchapp:langchange',paint);
  window.addEventListener('matchapp:languagechange',paint);
  window.addEventListener('matchapp:langchange',paint);
  paint();
  root.hidden = false;
})();
