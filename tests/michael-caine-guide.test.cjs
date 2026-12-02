const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const root = resolve(__dirname, '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const site = 'https://matchapp.tv';
const routes = {
  'en-US': '/guides/michael-caine-christopher-nolan-movies/',
  'pt-BR': '/guides/filmes-michael-caine-christopher-nolan/',
};
const asFile = (route) => route.slice(1) + (route.endsWith('/') ? 'index.html' : '');

for (const [language, route] of Object.entries(routes)) {
  test(`Michael Caine guide: ${language} metadata and links resolve`, () => {
    const { window } = new JSDOM(read(asFile(route)), { url: site + route });
    const d = window.document;
    assert.equal(d.documentElement.lang, language);
    assert.equal(d.querySelectorAll('h1').length, 1);
    assert.equal(d.querySelector('link[rel="canonical"]').href, site + route);
    assert.equal(d.querySelector('meta[property="og:url"]').content, site + route);
    for (const [lang, alternate] of Object.entries({ ...routes, 'x-default': routes['en-US'] })) {
      assert.equal(d.querySelectorAll(`link[hreflang="${lang}"]`).length, 1);
      assert.equal(d.querySelector(`link[hreflang="${lang}"]`).href, site + alternate);
    }
    const [article] = JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    assert.equal(article.inLanguage, language);
    assert.equal(article.mainEntityOfPage['@id'], site + route);
    assert.equal(d.querySelectorAll('main article.card').length, 4);
    assert.ok(d.querySelector('script[data-ma-consent-defaults]'));
    for (const a of d.querySelectorAll('a[href^="/"]')) {
      assert.ok(existsSync(resolve(root, asFile(a.getAttribute('href')))), a.href);
    }
    for (const file of ['sitemap.xml', 'tools/update-sitemap.js', 'tools/refresh-trending.mjs', 'trending/this-week/index.html']) {
      assert.ok(read(file).includes(route), file);
    }
    window.close();
  });
}
