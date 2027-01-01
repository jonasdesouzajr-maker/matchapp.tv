(() => {
  'use strict';
  const pt = document.documentElement.lang.startsWith('pt');
  const t = (en, br) => pt ? br : en;
  const get = id => document.getElementById('md-' + id);
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const external = (url, text) => {
    const node = element('a', text);
    node.rel = 'noopener noreferrer';
    node.target = '_blank';
    node.href = url;
    return node;
  };
  function shuffle(values) {
    const copy = values.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function keepSection() {
    const hash = location.hash;
    get('language').hash = ['#performances','#swifties','#sound-finder'].includes(hash) ? hash : '';
  }
  keepSection();
  window.addEventListener('hashchange', keepSection);
  get('sound').addEventListener('submit', event => {
    event.preventDefault();
    const input = event.currentTarget.elements.q;
    if (!input.value.trim()) { input.focus(); return; }
    location.assign('https://open.spotify.com/search/' + encodeURIComponent(input.value.trim()));
  });

  // Source: the 65 channel-attributed performance links from MatchApp Ai 240.
  // This is a local archive shuffle, independent of daily AI match allowances.
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const filters = get('filters');
  const grid = get('grid');
  const perPage = 6;
  function setupArchive({channels, clips}) {
    let matches = [], visible = 0;
    const viewed = new Set();
    const channel = get('channel');
    const query = get('query');
    const decade = get('decade');
    const pick = get('pick');
    const count = get('count');
    const more = get('more');
    const clear = get('clear');
    for (const [id, info] of Object.entries(channels)) channel.add(new Option(info.name, id));
    function card(clip) {
      const show = channels[clip.channelId];
      const article = document.createElement('article');
      const links = element('div', '', 'md-row');
      const seconds = clip.durationSeconds;
      const duration = seconds ? ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '';
      const watch = external(clip.url, '▶ YouTube');
      watch.setAttribute('aria-label', 'YouTube · ' + clip.artist + ' · ' + clip.title);
      links.append(watch, external(show.url, t('Channel', 'Canal')));
      links.lastChild.setAttribute('aria-label', show.name + ' · ' + t('Channel', 'Canal'));
      article.append(element('div', clip.year + ' · ' + show.name + duration, 'md-eyebrow'),
        element('p', clip.artist), element('h3', clip.title), links);
      return article;
    }
    function updateCount() {
      count.textContent = matches.length === 1 ? t('1 performance', '1 apresentação') : matches.length
        ? t(visible + ' of ' + matches.length + ' performances', visible + ' de ' + matches.length + ' apresentações')
        : t('No performances found. Try another artist or a different channel.', 'Nenhuma apresentação encontrada. Tente outro artista ou canal.');
      more.hidden = visible >= matches.length;
    }
    function appendPage(focus = false) {
      const start = visible;
      visible = Math.min(matches.length, start + perPage);
      grid.append(...matches.slice(start, visible).map(card));
      updateCount();
      if (focus) grid.children[start]?.querySelector('a').focus();
    }
    function filter() {
      const words = normalize(query.value).split(' ');
      matches = clips.filter(c => {
        const era = 10 * Math.floor(c.year / 10);
        if ((channel.value && c.channelId !== channel.value) || (decade.value && +decade.value !== era)) return false;
        const text = normalize([c.artist, c.title, channels[c.channelId].name, c.year, era + 's', (era % 100) + 's', 'anos ' + era % 100].join(' '));
        return words.every(w => text.includes(w));
      });
      pick.disabled = !matches.some(c => !viewed.has(c.url));
      clear.hidden = !(query.value || channel.value || decade.value || viewed.size);
      grid.replaceChildren();
      visible = 0;
      appendPage();
    }
    pick.addEventListener('click', () => {
      const selected = shuffle(matches.filter(c => !viewed.has(c.url)))[0];
      if (!selected) return;
      viewed.add(selected.url);
      pick.disabled = !matches.some(c => !viewed.has(c.url));
      count.textContent = t('Your pick', 'Sua escolha') + (pick.disabled ? t(' · All results shown', ' · Todos os resultados exibidos') : '');
      grid.replaceChildren(card(selected));
      more.hidden = true;
      clear.hidden = false;
      grid.querySelector('a').focus();
    });
    filters.addEventListener('input', filter);
    filters.addEventListener('submit', event => { event.preventDefault(); filter(); });
    clear.addEventListener('click', () => {
      filters.reset();
      viewed.clear();
      filter();
      query.focus();
    });
    more.addEventListener('click', () => appendPage(true));
    filters.hidden = false;
    filter();
  }
  async function readData(path) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(path, { signal: controller.signal });
      if (!res.ok) throw Error('Missing source');
      return await res.json();
    } finally { clearTimeout(timeout); }
  }
  async function loadArchive() {
    get('retry').hidden = true;
    get('count').textContent = t('Loading performances…','Carregando apresentações…');
    try { setupArchive(await readData('/music-discovery/archive.json?v=1')); }
    catch {
      get('count').textContent = t('The complete archive is unavailable right now.', 'O arquivo completo está indisponível no momento.');
      get('retry').hidden = false;
    }
  }
  get('retry').addEventListener('click', loadArchive);
  loadArchive();

  // Names and edition dates from the linked album listings. No playback or embeds.
  const albums = [
    ['Taylor Swift', 2006, 'taylor-swift/1860454442', ['Tim McGraw','Picture to Burn','Teardrops on My Guitar','A Place in This World','Cold as You','The Outside']],
    ['Fearless (Taylor’s Version)', 2021, 'fearless-taylors-version/1552791073', ['Fifteen','Love Story','Hey Stephen','White Horse','You Belong With Me','Breathe']],
    ['Speak Now (Taylor’s Version)', 2023, 'speak-now-taylors-version/1690839749', ['Mine','Sparks Fly','Back to December','Dear John','Mean','Enchanted']],
    ['Red (Taylor’s Version)', 2021, 'red-taylors-version/1589139584', ['State of Grace','Treacherous','I Knew You Were Trouble','All Too Well','22','I Almost Do']],
    ['1989 (Taylor’s Version)', 2023, '1989-taylors-version/1708308989', ['Welcome to New York','Blank Space','Style','Out of the Woods','Shake It Off','Wildest Dreams']],
    ['reputation', 2017, 'reputation/1440933849', ['…Ready for It?','End Game','I Did Something Bad','Don’t Blame Me','Delicate','Gorgeous']],
    ['Lover', 2019, 'lover/1468058165', ['I Forgot That You Existed','Cruel Summer','The Man','The Archer','Paper Rings','Cornelia Street']],
    ['folklore', 2020, 'folklore/1524793738', ['the 1','cardigan','exile','my tears ricochet','mirrorball','august']],
    ['evermore', 2020, 'evermore/1544275966', ['willow','champagne problems','gold rush','tolerate it','happiness','ivy']],
    ['Midnights', 2022, 'midnights/1649434996', ['Lavender Haze','Maroon','Anti-Hero','Snow on the Beach','Midnight Rain','Bejeweled']],
    ['The Tortured Poets Department', 2024, 'the-tortured-poets-department/1736268193', ['Fortnight','My Boy Only Breaks His Favorite Toys','Down Bad','So Long, London','But Daddy I Love Him','Florida!!!']],
    ['The Life of a Showgirl', 2025, 'the-life-of-a-showgirl/1838810949', ['The Fate of Ophelia','Elizabeth Taylor','Opalite','Father Figure','Eldest Daughter','Ruin the Friendship']]
  ].map(([name, year, path, songs]) => ({name, year, songs, url: 'https://music.apple.com/us/album/' + path}));

  // 72 title questions, 36 song pairs, 12 release years and 10 album openers.
  const questions = [];
  for (const album of albums) {
    const {name, year, songs, url} = album;
    const anchor = external(url, name);
    anchor.append(element('span', String(year)));
    get('albums').append(anchor);
    const others = albums.filter(a => a !== album);
    function add(prompt, correct, alternatives) {
      questions.push({prompt, correct, alternatives, url});
    }
    for (const song of songs) {
      add(t('Which album includes “' + song + '”?', 'Em qual álbum está “' + song + '”?'), name, others.map(a => a.name));
    }
    for (let i = 0; i < songs.length; i += 2) {
      add(t('Which track shares an album with “' + songs[i] + '”?', 'Qual faixa está no mesmo álbum de “' + songs[i] + '”?'), songs[i+1], others.map(a => a.songs[i+1]));
    }
    add(t('What year did this edition of ' + name + ' come out?', 'Em que ano saiu esta edição de ' + name + '?'), String(year),
      [...new Set(others.filter(a => a.year !== year).map(a => String(a.year)))]);
    if (name !== 'Fearless (Taylor’s Version)' && name !== 'Taylor Swift') {
      add(t('Which song opens ' + name + '?', 'Qual canção abre ' + name + '?'), songs[0], songs.slice(1));
    }
  }
  const roundLength = 5;
  const game = get('game'), answers = get('answers'), next = get('next'), feedback = get('feedback');
  let round, points, index, timer, deadline, active, timed;
  function score() {
    get('score').textContent = (index + 1) + ' / ' + roundLength + ' · ' + points + t(' points', ' pontos');
  }
  function check(button) {
    if (!active) return;
    active = false;
    clearInterval(timer);
    const q = round[index];
    const expired = timed && (!button || Date.now() >= deadline);
    const right = !expired && button?.textContent === q.correct;
    if (right) points += 10;
    score();
    for (const node of answers.children) {
      node.disabled = true;
      if (node.textContent === q.correct) node.dataset.state = 'right';
      else if (!expired && node === button) node.dataset.state = 'wrong';
    }
    if (expired) get('time').textContent = '0 s';
    feedback.textContent = (right ? t('Correct! +10 · ', 'Acertou! +10 · ') : expired
      ? t('Time’s up. Answer · ', 'Tempo esgotado. Resposta · ') : t('Answer · ', 'Resposta · ')) + q.correct;
    get('source').href = q.url;
    get('source').hidden = next.hidden = false;
    next.textContent = index + 1 < roundLength ? t('Next', 'Próxima') : t('See score', 'Ver placar');
    if (game.contains(document.activeElement) || button) next.focus();
  }
  function showQuestion() {
    const q = round[index];
    score();
    active = true;
    get('question').textContent = q.prompt;
    answers.replaceChildren();
    get('source').hidden = next.hidden = true;
    feedback.textContent = '';
    for (const label of shuffle([q.correct, ...shuffle(q.alternatives).slice(0,3)])) {
      const option = element('button', label);
      option.type = 'button';
      option.addEventListener('click', () => check(option));
      answers.append(option);
    }
    get('question').focus({preventScroll:true});
    game.scrollIntoView({block:'center', behavior:'instant'});
    get('time').textContent = timed ? '15 s' : t('Untimed', 'Sem cronômetro');
    if (!timed) return;
    deadline = Date.now() + 15000;
    timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (!left) check(null);
      else get('time').textContent = left + ' s';
    }, 250);
  }
  function endRound() {
    active = false;
    clearInterval(timer);
    game.hidden = true;
    get('start').hidden = false;
    get('play').focus();
  }
  get('stop').addEventListener('click', endRound);
  get('play').addEventListener('click', () => {
    timed = get('timed').checked;
    round = shuffle(questions).slice(0,roundLength);
    index = points = 0;
    get('start').hidden = true;
    game.hidden = false;
    get('stop').textContent = t('End round','Encerrar rodada');
    showQuestion();
  });
  next.addEventListener('click', () => {
    if (++index < roundLength) { showQuestion(); return; }
    answers.replaceChildren();
    get('source').hidden = next.hidden = true;
    get('time').textContent = '';
    get('question').textContent = t('Final score · ', 'Placar final · ') + points + ' / ' + roundLength * 10;
    feedback.textContent = t('You got ' + points / 10 + ' out of 5 right.', 'Você acertou ' + points / 10 + ' de 5.');
    get('stop').textContent = t('Back to quiz','Voltar ao quiz');
    get('question').focus();
  });
  get('start').hidden = false;

  // Read the existing daily publisher feed only when the news section opens.
  get('news').addEventListener('toggle', async event => {
    if (!event.currentTarget.open) return;
    const area = get('headlines');
    try {
      const {items} = await readData('/news/data.json');
      const list = items.filter(item => /\bTaylor Swift\b/i.test(item.title) && /^https:\/\//i.test(item.url));
      const preferred = list.filter(item => item.language === (pt ? 'pt' : 'en'));
      area.replaceChildren();
      for (const item of (preferred.length ? preferred : list).slice(0,3)) {
        const link = external(item.url, item.source + ' · ' + item.title);
        link.lang = item.language;
        area.append(link);
      }
      if (!area.childElementCount) area.textContent = t('No Taylor Swift headlines in the current feed.', 'Não há notícias sobre Taylor Swift na seleção atual.');
    } catch {
      area.textContent = t('News is unavailable. Reopen to retry.', 'Notícias indisponíveis. Reabra para tentar de novo.');
    }
  });
})();
