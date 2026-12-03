'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const folds = read('lazy.js');
const spacing = read('patches/layout-force-js-20261117.js');

function foldScene({ browser = true, lateMatcher = false } = {}) {
  const matcher = `<section id="ma-concierge"><div id="ma-panel-match"><article id="questionnaire-box">
    <${browser ? 'h1' : 'h2'}>Find a match</${browser ? 'h1' : 'h2'}>
    <select id="q-category"><option value="movie" selected>Movie</option></select>
    <select id="q-mood"><option value="curious" selected>Curious</option></select>
    <select id="q-platform"><option value="Netflix" selected>Netflix</option></select>
    <button type="button" data-i18n="q.submit">Find my match</button>
    <details class="match-more-filters"><summary>More filters</summary><input value="Keep my criteria"></details>
  </article></div></section>`;
  const dom = new JSDOM(`<!doctype html><html><head></head><body class="page-home">
    <main>${lateMatcher ? '' : matcher}<section id="ma-ai-entry"><h2>Ask</h2></section>
    <details id="latest-news"><summary>News</summary></details></main>
  </body></html>`, { url: 'https://matchapp.tv/', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'loading' });
  w.isUserLoggedIn = true;
  w.localStorage.setItem('match_lazy_mode', '1');
  w.localStorage.setItem('match_home_fold_state_v2', JSON.stringify({ concierge: false }));
  w.getMatchCriteria = () => ({ cat: ['movie'], mood: ['curious'], plat: ['Netflix'] });
  w.setMatchCriteria = () => { throw new Error('Opening the primary matcher must not change criteria'); };
  w.fetch = () => { throw new Error('Opening the primary matcher must not request a match'); };
  if (!browser) w.MatchAppFx = {};
  w.eval(folds);
  // The parser loads lazy.js before the deferred browser classifier. Its DCL
  // owner sees the later class without requiring another observer or timer.
  if (browser) d.documentElement.classList.add('ma-plain-browser');
  d.dispatchEvent(new w.Event('DOMContentLoaded'));
  return { w, d, matcher, close: () => w.close() };
}

test('browser Home opens the original full matcher and preserves its controls with saved Lazy Mode', async () => {
  const f = foldScene();
  try {
    const { w, d } = f;
    const form = d.getElementById('questionnaire-box'), panel = d.getElementById('ma-panel-match');
    const originalFields = [...form.querySelectorAll('select,input')];
    const button = form.querySelector('button'), filters = form.querySelector('.match-more-filters');
    let matches = 0; button.addEventListener('click', () => matches++);
    const assertPrimary = () => {
      const concierge = d.getElementById('ma-concierge');
      assert.equal(concierge.classList.contains('lazy-open'), true);
      assert.equal(concierge.classList.contains('ma-watch-compact'), false);
      assert.equal(concierge.previousElementSibling.getAttribute('aria-expanded'), 'true');
      assert.equal(concierge.previousElementSibling.querySelector('.lazy-head-label').textContent, form.querySelector('h1').textContent, 'the existing fold label accepts the browser H1');
      assert.equal(concierge.querySelector('#ma-panel-match'), panel);
      assert.equal(panel.querySelector('#questionnaire-box'), form);
      assert.equal(panel.hidden, false);
      assert.deepEqual([...form.querySelectorAll('select,input')], originalFields);
      assert.deepEqual(originalFields.map(field => field.value), ['movie', 'curious', 'Netflix', 'Keep my criteria']);
      assert.equal(filters.open, false, 'optional criteria stay collapsed initially');
      assert.equal(form.querySelector('button'), button);
    };
    assertPrimary();
    w.setLazyMode(true);
    assert.equal(d.body.classList.contains('lazy-mode'), true);
    assertPrimary();
    assert.equal(d.getElementById('ma-ai-entry').classList.contains('lazy-open'), false, 'Lazy Mode still folds optional sections');
    assert.equal(d.getElementById('latest-news').open, false);
    const weekly = d.createElement('details'); weekly.id = 'weekly-pick-disclosure'; weekly.open = true;
    d.querySelector('main').appendChild(weekly);
    await new Promise(resolve => w.setTimeout(resolve, 0));
    assertPrimary();
    assert.equal(weekly.open, false, 'the existing late-section sync keeps Lazy Mode working');
    button.click(); assert.equal(matches, 1, 'the original action listener survives initialization and fold sync');
  } finally { f.close(); }
});

test('the existing fold observer opens a late browser matcher without changing native folding', async () => {
  for (const browser of [true, false]) {
    const f = foldScene({ browser, lateMatcher: true });
    try {
      f.w.setLazyMode(true);
      f.d.querySelector('main').insertAdjacentHTML('afterbegin', f.matcher);
      await new Promise(resolve => f.w.setTimeout(resolve, 0));
      const concierge = f.d.getElementById('ma-concierge');
      assert.equal(concierge.classList.contains('lazy-open'), browser);
      assert.equal(concierge.previousElementSibling.getAttribute('aria-expanded'), String(browser));
      assert.equal(f.d.querySelectorAll('.lazy-head[data-fold-key="concierge"]').length, 1);
      assert.equal(f.d.querySelector('.match-more-filters').open, false);
    } finally { f.close(); }
  }
});

test('native Home keeps its compact preview and remains foldable in Lazy Mode', () => {
  const f = foldScene({ browser: false });
  try {
    const concierge = f.d.getElementById('ma-concierge');
    assert.equal(concierge.classList.contains('lazy-open'), false);
    assert.equal(concierge.classList.contains('ma-watch-compact'), true);
    assert.ok(concierge.querySelector('.ma-watch-preview'));
    f.w.setLazyMode(true);
    assert.equal(concierge.classList.contains('lazy-open'), false);
    assert.equal(concierge.classList.contains('ma-watch-compact'), false);
    concierge.previousElementSibling.click();
    assert.equal(concierge.classList.contains('lazy-open'), true, 'native deliberate expansion still works');
  } finally { f.close(); }
});

test('every delayed spacing pass stays compact only on browser Home', () => {
  for (const mode of [
    { name: 'browser Home', html: 'ma-plain-browser', body: 'page-home', pathname: '/', gap: 'clamp(12px, 1.5vw, 16px)' },
    { name: 'native Home', html: 'matchapp-ai-android', body: 'page-home', pathname: '/', gap: '32px' },
    { name: 'other browser page', html: 'ma-plain-browser', body: 'page-explore', pathname: '/explore.html', gap: '32px' },
    { name: 'Kids route', html: '', body: 'kids-body', pathname: '/kids/', gap: '' }
  ]) {
    const dom = new JSDOM(`<!doctype html><html class="${mode.html}"><body class="${mode.body}"><section class="container"></section></body></html>`, {
      url: 'https://matchapp.tv' + mode.pathname, runScripts: 'outside-only'
    });
    const w = dom.window, d = w.document, scheduled = [];
    try {
      Object.defineProperty(d, 'readyState', { value: 'loading' });
      w.setTimeout = (callback, delay) => { scheduled.push({ callback, delay }); return scheduled.length; };
      w.eval(spacing); d.dispatchEvent(new w.Event('DOMContentLoaded'));
      const container = d.querySelector('.container');
      assert.equal(container.style.getPropertyValue('gap'), mode.gap, mode.name);
      if (mode.pathname === '/kids/') {
        assert.equal(scheduled.length, 0); assert.equal(d.body.getAttribute('style'), null);
        continue;
      }
      assert.deepEqual(scheduled.map(item => item.delay), [500, 1500]);
      for (const { callback } of scheduled) {
        container.style.setProperty('gap', '99px', 'important'); callback();
        assert.equal(container.style.getPropertyValue('gap'), mode.gap, mode.name + ' after delayed pass');
        assert.equal(container.style.getPropertyPriority('gap'), 'important');
      }
      assert.equal(container.style.display, 'flex');
      assert.equal(container.style.flexDirection, 'column');
      assert.equal(d.body.style.paddingBottom, '180px');
    } finally { w.close(); }
  }
});
