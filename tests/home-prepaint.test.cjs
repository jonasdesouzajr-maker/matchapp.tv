'use strict';

// Home presentation remains stable across parser-time and deferred initialization.
// Optional source paths support isolated candidate verification.
// Geometry is supplied at the browser API boundary: these tests cover ordering,
// lifecycle and responsive measurements, while browser QA measures actual CLS.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(process.env.MATCHAPP_PREPAINT_JSDOM || 'jsdom');
const source = fs.readFileSync(process.env.MATCHAPP_PREPAINT_RUNTIME ||
  path.join(__dirname, '..', 'patches', 'reference-system.js'), 'utf8');
const architecture = fs.readFileSync(process.env.MATCHAPP_PREPAINT_IA ||
  path.join(__dirname, '..', 'matchapp-ia.js'), 'utf8');

const HEADER = `
<header id="mh-topbox" class="app-header"><div class="mh-deck">
  <button id="existing-account" type="button">Account</button>
</div></header>`;
const HOME = `
<main class="page-wrapper"><div class="main-layout">
  <aside class="sidebar-ad-left"><ins class="adsbygoogle" style="display:block;min-height:600px" data-ad-slot="left-fixture"></ins></aside>
  <aside class="sidebar-ad-right"><ins class="adsbygoogle" style="display:block;min-height:600px" data-ad-slot="right-fixture"></ins></aside>
  <section class="container">
    <header class="home-hero"><h1 class="home-h1" data-i18n="home.h1">What should you watch?</h1></header>
    <aside data-browser-banner hidden></aside>
    <div id="trending-rail"><div class="marquee-item"><img alt="Original work" data-title="Original work" src="/original-poster.jpg"></div></div>
    <article id="questionnaire-box">
      <h2 data-i18n="q.heading">Find a match</h2>
      <div class="q-grid--primary">
        <div><label>Format</label><select id="q-category"><option selected value="movie">Movie</option></select></div>
        <div><label>Platform</label><select id="q-platform"><option selected value="Netflix">Netflix</option></select></div>
        <div><label>Mood</label><select id="q-mood"><option selected value="curious">Curious</option></select></div>
      </div>
      <details class="match-more-filters"><summary>More filters</summary><input id="existing-input" value="Keep my text"></details>
      <button id="existing-match" class="gold-btn" type="button" data-i18n="q.submit">Find my match</button>
    </article>
    <article id="search-box"><h2>Ask</h2><input id="specific-search-input"><button class="gold-btn" type="button">Send</button></article>
    <article id="loading-box" hidden></article>
    <article id="result-box" hidden></article>
    <aside data-browser-banner="match" hidden></aside>
    <section id="ebook-matcher-root" hidden></section>
    <section id="cooking-home" hidden></section>
    <section id="global-events" hidden></section>
    <section id="how-it-works" hidden></section>
    <section id="ai-concierge-section" hidden></section>
    <div class="ad-banner-container"><ins class="adsbygoogle" style="display:block;min-height:120px" data-ad-slot="inline-fixture"></ins></div>
    <section class="tg-entry">Together</section>
    <div class="ad-banner-container ma-together-ad"><ins class="adsbygoogle" style="display:block;min-height:120px" data-ad-slot="together-fixture"></ins></div>
    <div class="ad-banner-container"><ins class="adsbygoogle" style="display:block;min-height:120px" data-ad-slot="events-fixture"></ins></div>
  </section>
</div></main><aside data-browser-banner="footer" hidden></aside><footer class="seo-footer"></footer>`;

function scene({ hash = '', phone = false, embedded = false } = {}) {
  const dom = new JSDOM('<!doctype html><html lang="en"><head><script data-cinema-motion></script><script data-cinema-density></script></head><body class="page-home"></body></html>', {
    url: 'https://matchapp.tv/' + hash,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  if(embedded)dom.reconfigure({windowTop:{}});
  const w = dom.window, d = w.document;
  let ready = 'loading', nextFrame = 1;
  const frames = new Map(), observers = [], scrolls = [], storageWrites = [], errors = [];
  const geometry = phone
    ? { display: 'block', columns: 'none', gap: '0px', padding: '0px', left: 0, innerLeft: 14, viewport: 390 }
    : { display: 'grid', columns: '180px 980px 180px', gap: '16px', padding: '0px', left: 34, innerLeft: 270, viewport: 1440 };
  Object.defineProperty(d, 'readyState', { get: () => ready });
  Object.defineProperty(d.documentElement, 'clientWidth', { get: () => geometry.viewport });
  const realComputedStyle = w.getComputedStyle.bind(w);
  w.getComputedStyle = element => element?.classList.contains('main-layout') ? {
    display: geometry.display, gridTemplateColumns: geometry.columns,
    columnGap: geometry.gap, paddingLeft: geometry.padding
  } : realComputedStyle(element);
  w.requestAnimationFrame = callback => { const id = nextFrame++; frames.set(id, callback); return id; };
  w.cancelAnimationFrame = id => frames.delete(id);
  w.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.targets = []; this.disconnected = false; observers.push(this); }
    observe(target) { this.targets.push(target); }
    disconnect() { this.disconnected = true; }
  };
  // Other presentation owners stay external; no network or application engine
  // is loaded, replaced or invoked by this fixture.
  w.MatchAppActivatedScroll = { toStart: (...args) => { scrolls.push(args); return true; } };
  w.MatchAppReferenceHeader = { mount() {} };
  w.MatchAppReferenceDock = {};
  w.MatchAppTextPills = {};
  w.MatchAppDialogs = {};
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.fetch = () => { throw new Error('Presentation initialization must not fetch'); };
  const originalSet = w.Storage.prototype.setItem;
  w.Storage.prototype.setItem = function (key, value) { storageWrites.push(key); return originalSet.call(this, key, value); };
  w.addEventListener('error', event => { errors.push(event.error || event.message); event.preventDefault(); });

  function appendHome() {
    d.body.insertAdjacentHTML('beforeend', HEADER);
    w.MatchCinemaShell.prepareHeader(); // The existing inline hook precedes main.
    d.body.insertAdjacentHTML('beforeend', HOME);
    const layout = d.querySelector('.main-layout'), content = layout.querySelector(':scope > .container');
    layout.getBoundingClientRect = () => ({ left: geometry.left });
    content.getBoundingClientRect = () => ({ left: geometry.innerLeft });
    return { layout, content };
  }
  function flushFrames() {
    let turns = 0;
    while (frames.size) {
      assert.ok(++turns < 20, 'animation-frame work must settle');
      const batch = [...frames.values()]; frames.clear();
      batch.forEach(callback => callback(0));
    }
    assert.deepEqual(errors, [], 'no event handler errors');
  }
  function domContentLoaded() {
    ready = 'interactive';
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
    assert.deepEqual(errors, [], 'DOMContentLoaded must not throw');
  }
  function addLazyFold() {
    let concierge = d.getElementById('ma-concierge');
    if (!concierge) {
      concierge = d.createElement('section'); concierge.id = 'ma-concierge';
      const form = d.getElementById('questionnaire-box'); form.before(concierge); concierge.append(form);
    }
    const toggle = d.createElement('button'); toggle.className = 'lazy-head'; toggle.dataset.foldKey = 'concierge';
    let clicks = 0;
    toggle.addEventListener('click', () => { clicks++; concierge.classList.add('lazy-open'); });
    concierge.before(toggle);
    return () => clicks;
  }
  return {
    w, d, geometry, frames, observers, scrolls, storageWrites, errors,
    appendHome, flushFrames, domContentLoaded, addLazyFold,
    load: () => w.eval(source),
    loadArchitecture: () => { ready = 'interactive'; w.eval(architecture); },
    close: () => w.close()
  };
}

function assertPrepared(f, expectedWidth = '980px', expectedOffset = '-40px') {
  const d = f.d, content = d.querySelector('.main-layout > .container');
  assert.equal(content.style.getPropertyValue('--home-grid-width'), expectedWidth);
  assert.equal(content.style.getPropertyValue('--home-grid-offset'), expectedOffset);
  assert.equal(d.querySelectorAll('.ma-cinema-section-heading').length, 1);
  assert.equal(d.getElementById('trending-rail').previousElementSibling.className, 'ma-cinema-section-heading');
  assert.equal(d.querySelectorAll('.ma-cinema-hero-action').length, 1);
  assert.equal(d.querySelectorAll('.ma-cinema-hero-footer').length, 1);
  assert.equal(d.querySelector('.ma-cinema-hero-action').parentElement.className, 'ma-cinema-hero-footer');
  assert.equal(d.querySelectorAll('.ma-cinema-help').length, 1);
  assert.equal(f.observers.length, 1, 'one grid observer across all initialization paths');
  assert.deepEqual(f.observers[0].targets, [d.querySelector('.main-layout')]);
}

test('parser-time preparation is synchronous and DCL keeps the same nodes, grid observer and late lifecycle', () => {
  const f = scene({ hash: '#questionnaire-box' });
  try {
    f.load();
    assert.equal(typeof f.w.MatchCinemaShell.prepareContent, 'function');
    f.w.MatchCinemaShell.prepareContent(); // Safe before the parser reaches main.
    assert.equal(f.observers.length, 0);
    f.appendHome();
    const form = f.d.getElementById('questionnaire-box'), input = f.d.getElementById('existing-input');
    const button = f.d.getElementById('existing-match'), select = f.d.getElementById('q-mood');
    const ads = [...f.d.querySelectorAll('.adsbygoogle')].map(node => [node, node.outerHTML]);
    let matches = 0; button.addEventListener('click', () => matches++);
    f.w.MatchCinemaShell.prepareContent();
    assert.equal(f.d.readyState, 'loading');
    assertPrepared(f);
    const heading = f.d.querySelector('.ma-cinema-section-heading'), action = f.d.querySelector('.ma-cinema-hero-action');
    assert.equal(heading.querySelector('h2').textContent, 'Top Titles');
    assert.equal(f.d.querySelector('.ma-cinema-dock'), null, 'early presentation must not consume the DCL mount');
    assert.equal(f.scrolls.length, 0, 'hash scrolling belongs to the later lifecycle');
    const lazyClicks = f.addLazyFold();
    f.w.MatchCinemaShell.prepareContent();
    assert.equal(lazyClicks(), 0, 'early presentation must not open a lazy section');
    f.domContentLoaded(); f.flushFrames();
    f.w.MatchCinemaShell.prepareContent();
    assertPrepared(f);
    assert.equal(f.d.querySelector('.ma-cinema-section-heading'), heading);
    assert.equal(f.d.querySelector('.ma-cinema-hero-action'), action);
    assert.equal(f.d.querySelectorAll('.ma-cinema-dock').length, 1);
    assert.equal(lazyClicks(), 1, 'the existing late openMatch path remains active');
    assert.ok(f.scrolls.length > 0, 'the existing hash target still reaches the scroll owner');
    assert.equal(f.d.getElementById('questionnaire-box'), form);
    assert.equal(f.d.getElementById('existing-input'), input); assert.equal(input.value, 'Keep my text');
    assert.equal(f.d.getElementById('q-mood'), select); assert.equal(select.value, 'curious');
    assert.equal(f.d.getElementById('existing-match'), button); button.click(); assert.equal(matches, 1);
    ads.forEach(([node, html]) => { assert.ok(node.isConnected); assert.equal(node.outerHTML, html); });
    assert.deepEqual(f.storageWrites, [], 'presentation does not persist user state');
  } finally { f.close(); }
});

for (const mode of [
  { name: 'browser before its later classifier', browser: true, prepare() {} },
  { name: 'classified browser', browser: true, prepare(w) { w.document.documentElement.classList.add('ma-plain-browser'); } },
  { name: 'native bridge', browser: false, prepare(w) { w.MatchAppFx = {}; } },
  { name: 'native auth bridge', browser: false, prepare(w) { w.MatchAppNativeAuth = {}; } },
  { name: 'native presentation class', browser: false, prepare(w) { w.document.documentElement.classList.add('matchapp-android'); } },
  { name: 'native Ai presentation class', browser: false, prepare(w) { w.document.documentElement.classList.add('matchapp-ai-android'); } },
  { name: 'Android app', browser: false, prepare(w) { Object.defineProperty(w.navigator, 'userAgent', { value: 'MatchAppAiAndroid/1.0' }); } },
  { name: 'Android TV app', browser: false, prepare(w) { Object.defineProperty(w.navigator, 'userAgent', { value: 'MatchAppTVAndroid/1.0' }); } },
  { name: 'Android in-app browser', browser: true, prepare(w) { Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/130.0 Mobile Safari/537.36' }); } },
  { name: 'Instagram in-app browser', browser: true, prepare(w) { Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 16; wv) Chrome/156 Mobile Safari/537.36 Instagram 400.0.0.0 Android' }); } },
  { name: 'Kids native app', browser: false, prepare(w) { Object.defineProperty(w.navigator, 'userAgent', { value: 'MatchAppAiKidsAndroid/1.0' }); } },
  { name: 'embedded document', browser: false, embedded: true, prepare() {} }
]) test(`the real Home initializer preserves nodes and ad order for ${mode.name}`, () => {
  const f = scene({embedded:mode.embedded});
  try {
    mode.prepare(f.w);
    f.load(); f.appendHome(); f.w.MatchCinemaShell.prepareContent();
    const heading = f.d.querySelector('.ma-cinema-section-heading'), rail = f.d.getElementById('trending-rail');
    const hero = f.d.querySelector('.home-hero'), action = f.d.querySelector('.ma-cinema-hero-action');
    const form = f.d.getElementById('questionnaire-box'), button = f.d.getElementById('existing-match');
    const homeHeading = hero.querySelector('.home-h1'), formHeading = form.querySelector(':scope > h2');
    const search = f.d.getElementById('search-box');
    const ebook = f.d.getElementById('ebook-matcher-root'), filters = form.querySelector('.match-more-filters');
    const fields = ['q-category', 'q-platform', 'q-mood', 'existing-input'].map(id => f.d.getElementById(id));
    const banners = [...f.d.querySelectorAll('[data-browser-banner]')].map(node => [node, node.outerHTML]);
    const ads = [...f.d.querySelectorAll('.adsbygoogle')].map(node => [node, node.outerHTML]);
    let matches = 0; button.addEventListener('click', () => matches++);
    assert.equal(ads.length, 5, 'exercise both desktop rails and all three in-flow slots');
    // Defer scripts execute after parsing with readyState=interactive, before
    // the shared shell's DOMContentLoaded listener. Run the actual owner.
    f.loadArchitecture();
    assert.ok(f.d.getElementById('ma-concierge'), 'the actual IA mount ran');
    assert.equal(heading.previousElementSibling, banners[0][0]);
    assert.equal(heading.nextElementSibling, rail, 'IA must move the existing heading and rail as one group');
    const assertActionOrder = () => {
      const ask = f.d.getElementById('ma-ai-entry'), concierge = f.d.getElementById('ma-concierge');
      assert.equal(rail.nextElementSibling, ask, 'Top Titles must lead directly to the existing Ask entry without an ad');
      if (mode.browser) {
        assert.equal(f.d.querySelector('.container').firstElementChild, concierge, 'the original browser matcher is first in document and keyboard order');
        assert.equal(ebook.nextElementSibling, hero, 'the hero and its primary ad follow the matcher');
        assert.equal(button.nextElementSibling, filters, 'the original primary action precedes optional filters');
        assert.equal(form.querySelector(':scope > h1'), homeHeading, 'move the existing page H1 into the matcher');
        assert.equal(homeHeading.dataset.cinemaCopy, 'matchTitle');
        assert.equal(homeHeading.hasAttribute('data-i18n'), false, 'the old hero locale owner cannot overwrite the matcher heading');
        assert.equal(homeHeading.textContent, 'Find Your Perfect Match', 'paint the matcher heading synchronously');
        assert.equal(formHeading.isConnected, false, 'remove only the duplicate form heading');
        assert.equal(form.querySelector(':scope > h2'), null);
        assert.equal(hero.querySelector('h1'), null);
      } else {
        assert.equal(f.d.querySelector('.container').firstElementChild, hero, 'native Home keeps its existing opening');
        assert.equal(ask.nextElementSibling, concierge, 'native Match still follows Ask without an ad');
        assert.equal(filters.nextElementSibling, button, 'native filter and submit order is unchanged');
        assert.equal(hero.querySelector(':scope > h1'), homeHeading, 'native keeps the original hero H1');
        assert.equal(form.querySelector(':scope > h2'), formHeading, 'native keeps the original form heading');
      }
      assert.equal(f.d.querySelectorAll('h1').length, 1, 'retain one real page H1');
      assert.equal(hero.querySelector('.ma-cinema-hero-action'), action, 'retain the existing hero action and wrapper');
      assert.equal(concierge.nextElementSibling, ebook, 'the existing reading root stays directly after concierge');
      assert.equal(ask.querySelector('#search-box'), search, 'retain the existing Ask composer');
      assert.equal(concierge.querySelector('#questionnaire-box'), form, 'retain the existing Match form');
      assert.equal(filters.open, false, 'optional filters stay closed');
      fields.forEach(field => assert.equal(f.d.getElementById(field.id), field, 'retain every existing field'));
      assert.equal(f.d.getElementById('q-mood').value, 'curious');
      assert.equal(f.d.getElementById('existing-input').value, 'Keep my text');
      assert.equal(banners[0][0].previousElementSibling, hero);
      assert.equal(banners[1][0].previousElementSibling, f.d.getElementById('result-box'));
      assert.equal(banners[2][0].nextElementSibling, f.d.querySelector('footer.seo-footer'));
      assert.deepEqual([...f.d.querySelectorAll('[data-browser-banner]')], banners.map(([node]) => node));
      banners.forEach(([node, html]) => assert.equal(node.outerHTML, html, 'browser ad markup stays intact'));
    };
    assertActionOrder();
    assert.equal(f.d.getElementById('questionnaire-box'), form);
    assert.equal(f.d.getElementById('existing-match'), button);
    assert.equal(f.d.querySelector('.ma-cinema-hero-action'), action);
    ads.forEach(([node, html]) => { assert.ok(node.isConnected); assert.equal(node.outerHTML, html); });
    f.domContentLoaded(); f.flushFrames(); assertPrepared(f);
    assert.equal(f.d.querySelector('.ma-cinema-section-heading'), heading);
    assertActionOrder();
    button.click(); assert.equal(matches, 1, 'the original submit listener remains attached');
  } finally { f.close(); }
});

test('browser H1 and primary action use their existing locale owners through all language changes', async () => {
  const f = scene();
  try {
    f.load(); f.appendHome();
    f.w.eval(fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8'));
    const form = f.d.getElementById('questionnaire-box'), button = f.d.getElementById('existing-match');
    const heading = f.d.querySelector('.home-h1');
    const fields = [...form.querySelectorAll('select,input')];
    let matches = 0; button.addEventListener('click', () => matches++);
    f.loadArchitecture();
    assert.equal(button.textContent, f.w.t('q.submit', 'en'), 'canonical copy is available before the browser classifier');
    assert.equal(form.querySelector(':scope > h1'), heading);
    assert.equal(heading.textContent, 'Find Your Perfect Match');
    f.d.documentElement.classList.add('ma-plain-browser');
    f.domContentLoaded(); f.flushFrames();
    for (const locale of ['en', 'pt-BR', 'es', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'ja', 'ko', 'zh', 'zh-TW']) {
      f.w.setLanguage(locale);
      await new Promise(resolve => f.w.setTimeout(resolve, 0));
      assert.equal(button.textContent, f.w.t('q.submit', locale), locale + ' survives the IA language repaint');
      assert.equal(form.querySelector(':scope > h1'), heading);
      assert.equal(heading.textContent, f.w.MatchCinemaShell.labels[locale === 'pt-BR' ? 'pt' : locale][9], locale + ' uses the shared matchTitle copy');
      assert.equal(f.d.querySelectorAll('h1').length, 1);
      assert.equal(f.d.getElementById('existing-match'), button);
      assert.deepEqual([...form.querySelectorAll('select,input')], fields);
      assert.equal(button.nextElementSibling, form.querySelector('.match-more-filters'));
    }
    button.click(); assert.equal(matches, 1);
  } finally { f.close(); }
});

test('saved languages paint the moved H1 correctly before DOMContentLoaded', () => {
  for (const locale of ['en', 'pt-BR', 'es', 'fr', 'de', 'it', 'tr', 'ru', 'ar', 'hi', 'id', 'ja', 'ko', 'zh', 'zh-TW']) {
    const f = scene();
    try {
      f.w.localStorage.setItem('match_lang', locale);
      f.load(); f.appendHome();
      f.w.eval(fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8'));
      const heading = f.d.querySelector('.home-h1');
      f.loadArchitecture();
      assert.equal(f.d.querySelector('#questionnaire-box > h1'), heading);
      assert.equal(heading.textContent, f.w.MatchCinemaShell.labels[locale === 'pt-BR' ? 'pt' : locale][9], locale + ' initial heading');
      f.w.MatchCinemaShell.prepareContent();
      assert.equal(heading.dataset.cinemaCopy, 'matchTitle', 'repeated preparation accepts the retained H1');
      assert.equal(f.w.localStorage.getItem('match_lang'), locale, 'heading consolidation does not change the chosen language');
    } finally { f.close(); }
  }
});

test('native submit copy and browser fallback remain usable without a canonical translation', async () => {
  for (const mode of ['native', 'missing', 'key', 'empty']) {
    const f = scene();
    try {
      if (mode === 'native') f.w.MatchAppFx = {};
      if (mode === 'key') f.w.t = () => 'q.submit';
      if (mode === 'empty') f.w.t = () => '';
      if (mode === 'native') f.w.t = () => 'Canonical browser label';
      f.load(); f.appendHome(); f.loadArchitecture();
      const button = f.d.getElementById('existing-match');
      assert.equal(button.textContent, 'Find something to watch', mode + ' starts with existing fallback copy');
      f.w.MATCH_LANG = 'pt-BR';
      f.d.dispatchEvent(new f.w.CustomEvent('matchapp:langchange', { detail: { lang: 'pt-BR' } }));
      await new Promise(resolve => f.w.setTimeout(resolve, 0));
      assert.equal(button.textContent, 'Encontrar algo para assistir', mode + ' keeps localized fallback after repaint');
    } finally { f.close(); }
  }
});

test('repeated preparation repairs a displaced existing heading without recreating content or observers', () => {
  const f = scene();
  try {
    f.load(); const { content } = f.appendHome(); f.w.MatchCinemaShell.prepareContent();
    const heading = f.d.querySelector('.ma-cinema-section-heading'), action = f.d.querySelector('.ma-cinema-hero-action');
    content.append(heading); // A legacy section reorder leaves unknown nodes last.
    assert.notEqual(f.d.getElementById('trending-rail').previousElementSibling, heading);
    f.w.MatchCinemaShell.prepareContent(); f.w.MatchCinemaShell.prepareContent();
    assertPrepared(f);
    assert.equal(f.d.querySelector('.ma-cinema-section-heading'), heading);
    assert.equal(f.d.querySelector('.ma-cinema-hero-action'), action);
  } finally { f.close(); }
});

test('DOMContentLoaded still prepares Home when its parser-time hook was not invoked', () => {
  const f = scene({ phone: true });
  try {
    f.load(); const { content } = f.appendHome();
    assert.equal(content.style.getPropertyValue('--home-grid-width'), '');
    assert.equal(f.d.querySelector('.ma-cinema-section-heading'), null);
    f.domContentLoaded(); f.flushFrames();
    assertPrepared(f, '390px', '-14px');
    assert.equal(f.d.querySelectorAll('.ma-cinema-dock').length, 1);
  } finally { f.close(); }
});

test('the single early grid observer continues to measure phone resizing and is cleaned up on pagehide', () => {
  const f = scene();
  try {
    f.load(); f.appendHome(); f.w.MatchCinemaShell.prepareContent();
    f.w.MatchCinemaShell.prepareContent();
    Object.assign(f.geometry, { display: 'block', columns: 'none', gap: '0px', padding: '0px', left: 0, innerLeft: 14, viewport: 390 });
    f.observers[0].callback(); f.w.dispatchEvent(new f.w.Event('resize')); f.observers[0].callback();
    assert.equal(f.frames.size, 1, 'resize sources share one queued measurement');
    f.flushFrames(); assertPrepared(f, '390px', '-14px');
    Object.assign(f.geometry, { viewport: 844, innerLeft: 20 });
    f.observers[0].callback(); f.flushFrames(); assertPrepared(f, '844px', '-20px');
    f.observers[0].callback(); assert.equal(f.frames.size, 1);
    f.w.dispatchEvent(new f.w.Event('pagehide'));
    assert.equal(f.frames.size, 0, 'pagehide cancels the pending grid frame');
    assert.equal(f.observers[0].disconnected, true);
  } finally { f.close(); }
});

test('rail preparation before the form is parsed stays reusable for the completed Home and DCL', () => {
  const f = scene();
  try {
    f.load(); const { content } = f.appendHome();
    const form = f.d.getElementById('questionnaire-box'), input = f.d.getElementById('existing-input');
    const select = f.d.getElementById('q-mood'), rail = f.d.getElementById('trending-rail');
    const ads = [...f.d.querySelectorAll('.adsbygoogle')].map(node => [node, node.outerHTML, node.parentElement]);
    // Model the parser stopping after the rail: the form and the remaining
    // suffix are not yet in the document when the new inline hook executes.
    const unparsed = f.d.createDocumentFragment();
    for (let node = form; node;) {
      const next = node.nextSibling; unparsed.appendChild(node); node = next;
    }
    assert.equal(content.lastElementChild, rail);
    assert.equal(f.d.getElementById('questionnaire-box'), null);
    f.w.MatchCinemaShell.prepareContent();
    assert.equal(f.d.readyState, 'loading');
    assertPrepared(f);
    const heading = f.d.querySelector('.ma-cinema-section-heading'), action = f.d.querySelector('.ma-cinema-hero-action');
    assert.equal(heading.nextElementSibling, rail, 'reserve the existing heading before later content can be painted');
    assert.equal(form.querySelector('h2').getAttribute('data-i18n'), 'q.heading', 'the not-yet-parsed form is untouched');
    assert.equal(f.d.querySelector('.ma-cinema-dock'), null, 'early presentation must leave the normal lifecycle available');

    content.appendChild(unparsed); // The parser finishes the rest of main.
    f.w.MatchCinemaShell.prepareContent(); // Retained end-of-main hook.
    assertPrepared(f);
    assert.equal(form.querySelector('h2').dataset.cinemaCopy, 'matchTitle');
    assert.equal(form.querySelector('h2').hasAttribute('data-i18n'), false);
    for (const id of ['q-category', 'q-platform', 'q-mood']) {
      const field = f.d.getElementById(id);
      assert.equal(field.parentElement.querySelector('label').htmlFor, id, 'complete the late-parsed form labels');
    }
    assert.ok(select.parentElement.classList.contains('ma-cinema-mood'));
    assert.equal(f.d.getElementById('existing-input'), input); assert.equal(input.value, 'Keep my text');
    assert.equal(f.d.getElementById('q-mood'), select); assert.equal(select.value, 'curious');
    f.domContentLoaded(); f.flushFrames();
    assertPrepared(f);
    assert.equal(f.d.querySelector('.ma-cinema-section-heading'), heading);
    assert.equal(f.d.querySelector('.ma-cinema-hero-action'), action);
    assert.equal(f.d.getElementById('questionnaire-box'), form);
    assert.equal(f.d.querySelectorAll('.ma-cinema-dock').length, 1);
    ads.forEach(([node, html, parent]) => { assert.ok(node.isConnected); assert.equal(node.outerHTML, html); assert.equal(node.parentElement, parent); });
    assert.deepEqual(f.storageWrites, []);
  } finally { f.close(); }
});
