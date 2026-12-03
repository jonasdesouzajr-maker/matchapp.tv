'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const src = '/patches/google-ads-visit.js';
const code = fs.readFileSync(path.join(root, src), 'utf8');
const pages = ['index.html', 'br/index.html', 'discover.html', 'together.html', 'how-it-works.html',
  'guides/choose-what-to-watch/index.html', 'guides/what-to-watch-when-you-disagree/index.html'];

test('every Search landing page loads the visit tag once after the consent defaults', () => {
  for (const file of pages) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const includes = html.match(/<script[^>]+src="\/patches\/google-ads-visit\.js"[^>]*>/g) || [];
    assert.equal(includes.length, 1, file);
    const consent = html.indexOf('data-ma-consent-defaults=');
    assert.ok(consent >= 0 && consent < html.indexOf(includes[0]), file);
    assert.equal(includes[0].includes('data-load-google-tag'), !html.includes('GTM-M7J3NNBN'), file);
  }
});

function visit({url = 'https://matchapp.tv/', standalone = false, storage = {}, privacy = false,
  embedded = false, userAgent = '', needsLoader = true} = {}) {
  const scripts = [];
  const win = {dataLayer: [], matchMedia: () => ({matches: standalone})};
  win.top = embedded ? {} : win;
  const env = {window: win, URL, location: new URL(url), navigator: {globalPrivacyControl: privacy, userAgent},
    localStorage: {getItem: key => storage[key]},
    document: {currentScript: {hasAttribute: () => needsLoader}, documentElement: {matches: () => false},
      referrer: 'https://source.example/search?private=1', createElement: () => ({}),
      head: {appendChild: script => scripts.push(script)}}};
  vm.runInNewContext(code, env);
  vm.runInNewContext(code, env);
  return {configs: win.dataLayer.filter(entry => entry[0] === 'config'), scripts};
}

test('the Ads destination is configured once without putting query data into page metadata', () => {
  for (const needsLoader of [true, false]) {
    const {configs, scripts} = visit({url: 'https://matchapp.tv/br/?utm_source=google&gclid=sample', needsLoader});
    assert.equal(configs.length, 1);
    assert.equal(configs[0][1], 'AW-16532998474');
    assert.equal(configs[0][2].page_location, 'https://matchapp.tv/br/');
    assert.equal(configs[0][2].page_referrer, 'https://source.example');
    assert.equal(configs[0][2].allow_ad_personalization_signals, false);
    assert.equal(scripts.length, needsLoader ? 1 : 0);
  }
});

test('excluded visits do not initialize or load the Ads destination', () => {
  for (const options of [{privacy:true}, {storage:{match_cookie_choice:'essential'}},
    {storage:{match_kids_mode:'true'}}, {embedded:true}, {standalone:true},
    {userAgent:'MatchAppAiAndroid/1'}, {url:'https://preview.example/'},
    {url:'https://matchapp.tv/discover.html?q=a-private-question'},
    {url:'https://matchapp.tv/together.html#invitation'}]) {
    assert.deepEqual(visit(options), {configs: [], scripts: []});
  }
});
