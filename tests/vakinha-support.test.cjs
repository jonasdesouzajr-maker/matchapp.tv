'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'patches/vakinha-support.js'), 'utf8');
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const markupDom = new JSDOM(home);
const originalSection = markupDom.window.document.getElementById('ma-vakinha-support');
assert(originalSection, 'the real homepage contains the support section');
const markup = originalSection.outerHTML;
const originalHref = originalSection.querySelector('[data-vakinha-copy="cta"]').getAttribute('href');
const english = Object.fromEntries([...originalSection.querySelectorAll('[data-vakinha-copy]')]
  .map(node => [node.getAttribute('data-vakinha-copy'), node.textContent]));
markupDom.window.close();
const i18n = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
const languageDeclaration = i18n.match(/const I18N_LANGS\s*=\s*\{([\s\S]*?)\n\};/);
assert(languageDeclaration, 'read supported languages from the existing locale owner');
const supportedLanguages = [...languageDeclaration[1].matchAll(/^\s*'([^']+)'\s*:/gm)].map(match => match[1]);

function fixture({ saved, current, htmlLanguage = 'en', className = '', pathname = '/',
  userAgent = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36',
  native = false, evaluate = true, storageBlocked = false, language = 'ko-KR' } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><button id="other-control">Find my match</button>' +
    '<a id="other-link" href="/explore/">Explore</a>' + markup + '</body></html>', {
    url: 'https://matchapp.tv' + pathname, runScripts: 'outside-only'
  });
  const { window } = dom;
  window.document.documentElement.lang = htmlLanguage;
  window.document.documentElement.dir = 'ltr';
  window.document.documentElement.className = className;
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(window.navigator, 'language', { configurable: true, value: language });
  Object.defineProperty(window.navigator, 'languages', { configurable: true, value: [language] });
  if (saved !== undefined) window.localStorage.setItem('match_lang', saved);
  if (current !== undefined) window.MATCH_LANG = current;
  if (native) window.MatchAppNativeAuth = {};
  if (storageBlocked) Object.defineProperty(window, 'localStorage', {
    configurable: true, get() { throw new window.DOMException('Storage blocked', 'SecurityError'); }
  });
  Object.defineProperty(window.document, 'readyState', { configurable: true, value: 'complete' });
  if (evaluate) window.eval(source);
  return { dom, window, document: window.document, section: window.document.getElementById('ma-vakinha-support') };
}

test('real static campaign link remains useful without JavaScript', () => {
  const { dom, section, document } = fixture({ evaluate: false });
  try {
    assert.equal(section.hidden, false);
    assert(section.hasAttribute('data-ma-pill-exclude'));
    assert.equal(Object.keys(english).length, 5);
    const anchor = section.querySelector('[data-vakinha-copy="cta"]');
    assert.equal(anchor.href, 'https://www.vakinha.com.br/6483115?utm_campaign=share-sharemodal&utm_medium=share-bottom-link&utm_content=6483115&utm_source=socialshares-app-share');
    assert.equal(anchor.target, '_blank');
    assert(anchor.relList.contains('noopener'));
    assert(anchor.relList.contains('noreferrer'));
    assert(document.getElementById(anchor.getAttribute('aria-describedby')));
    assert.equal(english.title, 'Help us build what comes next.');
  } finally { dom.window.close(); }
});

test('all languages offered by the existing switcher have authored support copy', () => {
  assert.equal(supportedLanguages.length, 15);
  for (const locale of supportedLanguages) {
    const { dom, section } = fixture({ saved: locale });
    try {
      assert.equal(section.lang, locale);
      assert.equal(section.dir, locale === 'ar' ? 'rtl' : 'ltr');
      for (const node of section.querySelectorAll('[data-vakinha-copy]')) {
        const field = node.getAttribute('data-vakinha-copy');
        assert(node.textContent.trim(), locale + ' has ' + field);
        if (locale !== 'en') assert.notEqual(node.textContent, english[field], locale + ' does not fall back to English ' + field);
      }
      assert(section.querySelector('[data-vakinha-copy="body"]').textContent.includes('MatchApp Ai'));
      assert(section.querySelector('[data-vakinha-copy="body"]').textContent.includes('Jonas'));
      assert(section.querySelector('[data-vakinha-copy="cta"]').textContent.includes('Vakinha'));
    } finally { dom.window.close(); }
  }
});

test('saved choice wins over stale globals, document and device languages without rewriting them', () => {
  const { dom, section, window, document } = fixture({ saved: 'pt_BR', current: 'en', htmlLanguage: 'ar' });
  try {
    assert.equal(section.lang, 'pt-BR');
    assert.equal(section.querySelector('[data-vakinha-copy="title"]').textContent, 'Ajude nossas ideias a ir mais longe.');
    assert.equal(window.localStorage.getItem('match_lang'), 'pt_BR');
    assert.equal(window.MATCH_LANG, 'en');
    assert.equal(document.documentElement.lang, 'ar');
    assert.equal(document.documentElement.dir, 'ltr');
  } finally { dom.window.close(); }
});

test('locale aliases resolve to existing authored languages, including explicit Chinese scripts', () => {
  for (const [input, expected] of Object.entries({
    'pt-PT': 'pt-BR', 'en-GB': 'en', 'es-MX': 'es', 'ar-SA': 'ar', 'id-ID': 'id',
    'zh_CN': 'zh', 'zh-SG': 'zh', 'zh-Hant': 'zh-TW', 'zh-HK': 'zh-TW',
    'zh-MO': 'zh-TW', 'zh-Hans-TW': 'zh', 'zh-Hant-CN': 'zh-TW'
  })) {
    const { dom, section } = fixture({ saved: input });
    try { assert.equal(section.lang, expected, input); } finally { dom.window.close(); }
  }
});

test('unavailable storage uses the existing app language, then document language', () => {
  for (const [options, expected] of [
    [{ storageBlocked: true, current: 'ja-JP', htmlLanguage: 'fr' }, 'ja'],
    [{ storageBlocked: true, htmlLanguage: 'ar-SA' }, 'ar'],
    [{ saved: 'unsupported', current: 'zh-TW', htmlLanguage: 'en' }, 'zh-TW'],
    [{ htmlLanguage: 'unsupported', language: 'fr-FR' }, 'en']
  ]) {
    const { dom, section } = fixture(options);
    try { assert.equal(section.lang, expected); } finally { dom.window.close(); }
  }
});

test('existing language events update only support text and direction, preserving controls and campaign destination', () => {
  const { dom, section, window, document } = fixture({ saved: 'en' });
  try {
    const nodes = [...section.querySelectorAll('[data-vakinha-copy]')];
    const anchor = section.querySelector('[data-vakinha-copy="cta"]');
    const image = section.querySelector('img');
    const imageMarkup = image && image.outerHTML;
    const originalAttributes = [...anchor.attributes].map(attribute => [attribute.name, attribute.value]);
    const other = document.getElementById('other-control');
    let clicks = 0;
    other.addEventListener('click', () => clicks++);

    document.dispatchEvent(new window.CustomEvent('matchapp:langchange', { detail: { lang: 'ar' } }));
    assert.equal(section.lang, 'ar');
    assert.equal(section.dir, 'rtl');
    assert.match(section.querySelector('[data-vakinha-copy="title"]').textContent, /[\u0600-\u06ff]/);
    window.dispatchEvent(new window.CustomEvent('matchapp:languagechange', { detail: { language: 'zh-Hant' } }));
    assert.equal(section.lang, 'zh-TW');
    assert.equal(section.dir, 'ltr');
    assert.equal(section.querySelector('[data-vakinha-copy="kicker"]').textContent, '支持獨立開發');
    window.localStorage.setItem('match_lang', 'fr');
    window.MATCH_LANG = 'fr';
    document.dispatchEvent(new window.Event('matchapp:langchange'));
    assert.equal(section.lang, 'fr');

    nodes.forEach(node => assert.equal(section.querySelector('[data-vakinha-copy="' + node.getAttribute('data-vakinha-copy') + '"]'), node));
    assert.equal(anchor.getAttribute('href'), originalHref);
    assert.deepEqual([...anchor.attributes].map(attribute => [attribute.name, attribute.value]), originalAttributes);
    assert.equal(section.querySelector('img'), image);
    if (image) assert.equal(image.outerHTML, imageMarkup);
    assert.equal(document.getElementById('other-control'), other);
    assert.equal(other.textContent, 'Find my match');
    other.click();
    assert.equal(clicks, 1);
    assert.equal(document.getElementById('other-link').getAttribute('href'), '/explore/');
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.documentElement.dir, 'ltr');
    assert.equal(window.MATCH_LANG, 'fr');
    assert.equal(window.localStorage.getItem('match_lang'), 'fr');
  } finally { dom.window.close(); }
});

test('storage and page restoration follow deliberate language changes and ignore unrelated storage', () => {
  const { dom, section, window } = fixture({ saved: 'en' });
  try {
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'match_lang', newValue: 'it' }));
    assert.equal(section.lang, 'it');
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'unrelated', newValue: 'de' }));
    assert.equal(section.lang, 'it');
    window.localStorage.setItem('match_lang', 'ko');
    window.dispatchEvent(new window.Event('pageshow'));
    assert.equal(section.lang, 'ko');
  } finally { dom.window.close(); }
});

test('support is suppressed only on explicit Kids and native app surfaces', () => {
  for (const options of [
    { className: 'kids-mode' }, { className: 'matchapp-android' }, { className: 'matchapp-ai-android' },
    { pathname: '/kids/' }, { pathname: '/kids/settings.html' }, { pathname: '/kids' }, { native: true },
    { userAgent: 'Mozilla/5.0 MatchAppTVAndroid/215' }, { userAgent: 'Mozilla/5.0 MatchAppAiAndroid/215' },
    { userAgent: 'Mozilla/5.0 MatchAppAiKidsAndroid/1.0' }
  ]) {
    const { dom, section, window } = fixture(options);
    try {
      assert.equal(section.hidden, true, JSON.stringify(options));
      window.document.dispatchEvent(new window.CustomEvent('matchapp:langchange', { detail: { lang: 'pt-BR' } }));
      assert.equal(section.hidden, true);
      assert.equal(section.querySelector('[data-vakinha-copy="cta"]').getAttribute('href'), originalHref);
    } finally { dom.window.close(); }
  }
  for (const options of [{}, { className: 'ad-free is-pro' }, { userAgent: 'Mozilla/5.0 (iPhone) Safari/605.1' }]) {
    const { dom, section } = fixture(options);
    try { assert.equal(section.hidden, false, 'ordinary paid and free browsers retain voluntary support'); }
    finally { dom.window.close(); }
  }
});
