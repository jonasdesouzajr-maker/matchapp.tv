'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');

function excerpt(file, from, to) {
  const src = read(file);
  const start = src.indexOf(from), end = src.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return src.slice(start, end);
}

const discover = ['discover.js', 'discover-male-only-20261010.js'];
for (const file of discover) {
  test(file + ' checks the destination of both platform and catalog lookups', () => {
    const source = excerpt(file, 'function discoverWatchUrl(', '// Hard exclusions');
    const context = { URL, PLATFORMS: { movie: {} }, justWatchLocale: () => 'br', CONTENT_CATALOG: [] };
    const lookup = vm.runInNewContext(source + '\ndiscoverWatchUrl', context);
    const title = 'Festival';
    for (const direct of [true, false]) {
      const entry = { title, platform: 'movie' };
      context.CONTENT_CATALOG = direct ? [] : [entry];
      const item = direct ? entry : { title };
      context.platformSearchUrl = () => 'https://www.justwatch.com/us/search?q=Festival';
      assert.equal(lookup(item), 'https://www.justwatch.com/br/search?q=Festival');
      for (const target of ['https://www.justwatch.com/no/search?q=Festival', 'https://example.org/search?q=justwatch.com/us/']) {
        context.platformSearchUrl = () => target;
        assert.equal(lookup(item), target);
      }
    }
  });
}

test('event cards request only canonical, same-origin event pages', async () => {
  const calls = [];
  const location = { origin: 'https://matchapp.tv' };
  const ctx = vm.createContext({
    URL, URLSearchParams, location, window: {}, document: { getElementById: () => null },
    fetch: async (path, options) => { calls.push({ path, options }); return { ok: false }; }
  });
  const renderers = discover.map(file => {
    const src = excerpt(file, 'function discoverEventPath(', 'async function runDiscovery(');
    return vm.runInContext(src + '\nshowEventInfoCard', ctx);
  });
  const title = excerpt('title-experience.js', 'async function renderEventQuery(', 'function boot(');
  renderers.push(vm.runInContext(title + '\nrenderEventQuery', ctx));
  for (const render of renderers) {
    for (const input of ['/events/film-festival/', 'https://matchapp.tv/events/film-festival/index.html', '/events/', '/other/', 'https://example.org/events/show/']) {
      location.search = '?event=' + encodeURIComponent(input);
      await render(input);
    }
  }
  assert.equal(calls.length, renderers.length * 2);
  for (const { path, options } of calls) {
    assert.equal(path, '/events/film-festival/');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
  }
});

test('billing diagnostic counts complete, distinct Stripe link values', () => {
  const source = excerpt('billing-check.html', 'const found = ', 'raw.paymentLinks = ');
  const links = txt => Array.from(vm.runInNewContext(source + '\nunique', { txt }));
  assert.deepEqual(links([
    "  annual:'https://buy.stripe.com/Example1',",
    '  monthly: "https://buy.stripe.com/Example1",',
    "  note:'Visit https://buy.stripe.com/Example2',",
    "  info:'https://buy.stripe.com/Example3/more'"
  ].join('\r\n')), ['https://buy.stripe.com/Example1']);
  assert.ok(links(read('pricing.js')).length >= 11);
});
