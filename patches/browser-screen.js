/* The adult site keeps its own login, monetization, match and history owners.
   Shortcuts edit the real form. Only an explicit submit starts a lookup. */
(() => {
  'use strict';
  const root = document.documentElement;
  if (!root.classList.contains('ma-plain-browser')) return;
  const copy = {
    en: {
      publisher: ["More from Adv_Dev_Ops by Jonas Junior","View all apps on Google Play","Choose your hero and take on a cinematic 3D adventure across 15 chapters and 150 stages.","Find matching animal pairs in the woodland memory game by Jonas Junior.","Download {name} on Google Play"],
      kids:'Kids with Luma', tv:'Get MatchApp Ai on TV', alone:'Home alone?', solo:'Plan a solo night', types:'Categories',
      tiles:['Movies','Series','Music','Audiobooks','Reels','Family','Comedy'],
      fan:'Swiftie too?', fanLink:'Explore the eras and play the quiz', scene:'What was that scene?', sceneLink:'Describe a moment to Jonas',
      sound:'What’s that song?', soundLink:'Find a track by sound or title', vintage:'65 performances across seven channels',
      guide:'Movie night', episodes:'First episodes in 30–58 minutes', films:'Four films for tonight',
      prompt:'What happened in the scene?', clue:'For example, a train stops in a snowy forest…',
      search:'Ask Jonas', cancel:'Cancel', identify:'Which movies or series could match this scene? Explain the clues and flag any uncertainty.',
      mood:'Choose a mood for tonight', moods:['Comforting','Suspenseful','Funny','Mind-bending'],
      choose:'Review my choices', hint:'Pick a mood and adjust your time and streaming services before you match.',
      time:'For movies or one episode. Clear the limit to match music, books or videos.',
      image:'Poster unavailable'
    },
    pt: {
      publisher: ["Mais de Adv_Dev_Ops by Jonas Junior","Ver todos os apps no Google Play","Escolha seu herói e viva uma aventura de cinema em 3D com 15 capítulos e 150 fases.","Encontre pares de animais na floresta neste jogo da memória de Jonas Junior.","Baixar {name} no Google Play"],
      kids:'Kids com a Luma', tv:'Baixe o MatchApp Ai na TV', alone:'Sozinho em casa?', solo:'Planeje sua noite solo', types:'Categorias',
      tiles:['Filmes','Séries','Música','Audiolivros','Reels','Família','Comédia'],
      fan:'Também é Swiftie?', fanLink:'Explore as eras e jogue o quiz', scene:'Que cena é essa?', sceneLink:'Descreva a cena para o Jonas',
      sound:'Que música é essa?', soundLink:'Busque pelo som ou pelo título', vintage:'65 apresentações de sete canais',
      guide:'Noite de cinema', episodes:'Primeiros episódios de 30 a 58 minutos', films:'Quatro filmes para hoje',
      prompt:'O que aconteceu na cena?', clue:'Por exemplo, um trem para em uma floresta coberta de neve…',
      search:'Perguntar ao Jonas', cancel:'Cancelar', identify:'Quais filmes ou séries combinam com esta cena? Explique as pistas e indique as incertezas.',
      mood:'Escolha o clima da sua noite', moods:['Aconchegante','Suspense','Divertido','Surpreendente'],
      choose:'Revisar minhas escolhas', hint:'Escolha o clima e ajuste seu tempo e seus serviços de streaming antes de buscar.',
      time:'Para filmes ou um episódio. Tire o limite para encontrar música, livros ou vídeos.',
      image:'Pôster indisponível'
    },
    es: {
      publisher: ["Más de Adv_Dev_Ops by Jonas Junior","Ver todas las apps en Google Play","Elige a tu héroe y vive una aventura de cine en 3D con 15 capítulos y 150 niveles.","Encuentra parejas de animales en el bosque en este juego de memoria de Jonas Junior.","Descargar {name} en Google Play"],
      kids:'Kids con Luma', tv:'Descarga MatchApp Ai en tu TV', alone:'¿En casa a solas?', solo:'Planifica tu noche', types:'Categorías',
      tiles:['Películas','Series','Música','Audiolibros','Reels','Familia','Comedia'],
      fan:'¿También eres Swiftie?', fanLink:'Explora las eras y juega', scene:'¿Qué escena era?', sceneLink:'Descríbele la escena a Jonas',
      sound:'¿Qué canción es?', soundLink:'Busca por sonido o título', vintage:'65 actuaciones de siete canales',
      guide:'Noche de cine', episodes:'Primeros episodios de 30 a 58 minutos', films:'Cuatro películas para hoy',
      prompt:'¿Qué pasó en la escena?', clue:'Por ejemplo, un tren se detiene en un bosque nevado…',
      search:'Preguntar a Jonas', cancel:'Cancelar', identify:'¿A qué películas o series se parece esta escena? Explica las pistas y las dudas.',
      mood:'Elige el ambiente de esta noche', moods:['Acogedor','Suspenso','Divertido','Sorprendente'],
      choose:'Revisar mis opciones',hint:'Elige el ambiente y ajusta el tiempo y las plataformas antes de buscar.',
      time:'Para películas o un episodio. Quita el límite para buscar música, libros o vídeos.',
      image:'Póster no disponible'
    }
  };
  const language = () => String(window.MATCH_LANG || root.lang || 'en').toLowerCase().split(/[-_]/)[0];
  const words = () => Object.hasOwn(copy,language()) ? copy[language()] : copy.en;
  const tools = document.querySelector('.ma-screen-tools');
  const box = document.querySelector('#questionnaire-box');
  const triggers = [];
  const presets = [
    {cat:['movie']}, {cat:['series']}, {cat:['Music & Concerts']}, {cat:['audiobook']}, {cat:['YouTube Shorts']},
    {cat:['movie'],genre:['Family']}, {cat:['movie'],genre:['Comedy']}
  ];
  const icons = [
    'M3 10h18v11H3zM3 10l-1-5 18-3 1 5zM7 4l3 5m4-6 3 5',
    'M3 7h18v14H3zM8 2l4 5 4-5m-6 9 5 3-5 3z',
    'M9 18V6l12-3v12M9 10l12-3M9 18a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0M21 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
    'M3 17v-5a9 9 0 0 1 18 0v5M3 13h4v8H5a2 2 0 0 1-2-2zm18 0h-4v8h2a2 2 0 0 0 2-2z',
    'M4 3h16v18H4zM4 8h16M8 3l3 5m3-5 3 5m-7 3 5 3-5 3z',
    'M12 21S2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-10 13-10 13Z',
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 14q4 6 8 0M9 9v1m6-1v1'
  ];
  function node(tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  }
  function apply(patch) {
    if (!box || !window.setMatchCriteria) return;
    window.setMatchCriteria(patch);
    const target = box.querySelector('.q-grid--primary');
    target?.querySelector('button')?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center',behavior:'instant'});
  }
  function show(mode) {
    const t = words(), scene = mode === 'scene';
    const dialog = node('dialog'), form = node('form'), title = node('h2',scene?t.scene:t.solo);
    dialog.className = 'ma-studio-dialog';
    dialog.dataset.maPillExclude = '';
    title.id = 'studio-title';
    dialog.setAttribute('aria-labelledby',title.id);
    dialog.append(form);
    form.append(title);
    const label = node('label',scene?t.prompt:t.mood);
    const field = node(scene?'textarea':'select');
    field.id = label.htmlFor = 'studio-selection';
    field.required = true;
    if (scene) {
      field.maxLength = 340;
      field.placeholder = t.clue;
      field.rows = 4;
      field.autocomplete = 'off';
    } else {
      const values = ['light and feel-good','intense and thrilling','funny','mind-bending'];
      t.moods.forEach((name,i) => field.add(new Option(name,values[i])));
      form.append(node('p',t.hint));
    }
    const cancel = node('button', t.cancel), submit = node('button',scene?t.search:t.choose);
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();
    submit.type = 'submit';
    const actions = node('div');
    actions.append(cancel, submit);
    form.append(label,field,actions);
    form.onsubmit = event => {
      event.preventDefault();
      const value = field.value.trim();
      if (!value) return field.focus();
      if (scene) {
        const next = new URL('/discover.html',location.origin);
        next.searchParams.set('q',t.identify+' '+value);
        next.searchParams.set('focus','start');
        location.assign(next);
      } else {
        dialog.close();
        apply({cat:['movie'],mood:[value]});
      }
    };
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.showModal();
    field.focus();
  }
  function paint() {
    const t = words();
    const publisher = document.querySelector('.explore-publisher');
    if (publisher) {
      const [title, store, reel, memory, download] = t.publisher;
      publisher.querySelector('#explore-publisher-title').textContent = title;
      publisher.querySelector('.explore-publisher-heading a').textContent = store;
      for (const [id, name, details] of [
        ['com.reelforge.cinemaclash', 'ReelForge: Cinema Clash 3D', reel],
        ['com.jonas.luminamatch', 'MEMORUNA', memory]
      ]) {
        const card = publisher.querySelector('a[href*="id='+id+'"]');
        if (!card) continue;
        card.setAttribute('aria-label', download.replace('{name}', name));
        const description = card.querySelector('p');
        if (description) description.textContent = details;
      }
    }
    document.querySelectorAll('[data-studio]').forEach(el => {
      const key = el.dataset.studio;
      if (Object.hasOwn(t,key)) el.textContent = t[key];
    });
    triggers.forEach((button,i) => {button.lastChild.textContent=t.tiles[i];});
    const base = {music:'/music-discovery/',episodes:'/trending/first-episodes/',films:'/trending/movie-night/'};
    tools?.querySelectorAll('[data-studio-path]').forEach(link => {
      link.href = base[link.dataset.studioPath]+(language()==='pt'?'pt-br/':'')+link.hash;
    });
  }
  function setup() {
    const fragment = document.querySelector('#ma-studio-template')?.content.cloneNode(true);
    if (box && fragment) {
      const entry = fragment.querySelector('.studio-entry');
      const solo = fragment.querySelector('.studio-solo');
      const types = fragment.querySelector('.studio-types');
      const grid = types.querySelector('div');
      icons.forEach((path,i) => {
        const button = node('button');
        button.type = 'button';
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 24 24');
        svg.setAttribute('aria-hidden','true');
        const line = document.createElementNS(svg.namespaceURI,'path');
        line.setAttribute('d',path);
        svg.append(line);
        button.append(svg,node('span'));
        button.onclick = () => {
          const preset = presets[i];
          const next = {...preset};
          const previous = window.getMatchCriteria?.();
          if (!next.genre && previous?.genre?.length===1 && ['Family','Comedy'].includes(previous.genre[0])) next.genre=[];
          if (i>=2 && i<=4) next.maxMinutes = null;
          apply(next);
        };
        grid.append(button);
        triggers.push(button);
      });
      solo.onclick = () => show('solo');
      box.prepend(entry);
      box.querySelector('h1,h2')?.after(solo);
      box.append(types);
      const rail = document.getElementById('trending-rail');
      if (rail && tools) rail.after(tools);
      const minutes = new URLSearchParams(location.search).get('minutes');
      if (/^[1-9]\d{0,3}$/.test(minutes) && +minutes<=1440) window.setMatchCriteria?.({maxMinutes:+minutes});
      posters();
      placeResultAction();
    }
    const scene = tools?.querySelector('[data-studio-scene]');
    scene?.addEventListener('click',e=>{
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show('scene');
    });
    paint();
    document.addEventListener('matchapp:langchange',paint);
    window.addEventListener('matchapp:languagechange',paint);
    window.addEventListener('matchapp:langchange',paint);
  }
  // Keep one action and its availability statement together, above the country list.
  function placeResultAction() {
    const result = document.getElementById('result-box');
    const info = result?.querySelector('.res-info-col');
    const action = result?.querySelector('#res-direct-link');
    const trust = result?.querySelector('.ma-result-trust');
    if (!info || !action || !trust || action.parentElement === info) return;
    info.append(trust, action);
  }
  function posters() {
    const track = document.getElementById('marquee-track');
    if (!track) return;
    const unavailable = img => {
      if (img.matches?.('.marquee-item > img')) {
        const tile = img.parentElement;
        tile.dataset.noCover = words().image;
      }
    };
    track.addEventListener('error', e => unavailable(e.target), true);
    track.addEventListener('load', e => {
      if (e.target.matches?.('.marquee-item > img')) delete e.target.parentElement.dataset.noCover;
    },true);
    track.querySelectorAll('.marquee-item > img').forEach(img=>{
      if (img.complete && img.src && !img.naturalWidth) unavailable(img);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',setup,{once:true});
  else setup();
})();
