'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(require.resolve('../' + file), 'utf8');
const base = 'https://play.google.com/store/apps/details?id=com.jonas.papercup';
const grant = ['consent', 'update', {analytics_storage: 'granted'}];

function setup() {
  const html = read('android/index.html');
  const anchor = html.match(/<a class="cta"[^>]+>/)[0];
  assert.ok(anchor.includes('href="' + base + '"'));
  assert.ok(anchor.includes('referrerpolicy="no-referrer"'));
  assert.ok(html.includes('defer src="/android/play-attribution.js?'));
  const events = [], callbacks = {}, timers = [];
  const listen = (name, handler) => { callbacks[name] = handler; };
  const cta = {href: base, addEventListener: listen};
  const document = {querySelector: selector => selector === 'main a.cta[href="' + base + '"]' ? cta : null};
  const window = {
    location: {href: 'https://matchapp.tv/android/?invite=private'},
    localStorage: {getItem: () => null}, dataLayer: [], gtag: (...args) => events.push(args),
    addEventListener: listen, setTimeout: handler => timers.push(handler)
  };
  vm.runInNewContext(read('android/play-attribution.js'), {window, document, URL, URLSearchParams});
  return {window, cta, events, timers, click: callbacks.click, pageshow: callbacks.pageshow};
}

test('no measurement or referrer without an explicit grant, including when storage is unavailable', () => {
  const {window, cta, events, click} = setup();
  for (const dataLayer of [[], [['consent','default',{analytics_storage:'granted'}]], [['consent','update',{ad_storage:'granted'}]]]) {
    window.dataLayer = dataLayer;
    click();
    assert.equal(cta.href, base);
  }
  window.dataLayer = [grant];
  window.localStorage.getItem = () => { throw new Error('storage disabled'); };
  click();
  assert.equal(cta.href, base);
  assert.equal(events.length, 0);
});

test('a grant permits only fixed campaign fields and a canonical analytics page', () => {
  const {window, cta, events, click, timers, pageshow} = setup();
  window.dataLayer = [['consent','default',{analytics_storage:'denied'}], grant];
  click();
  const url = new URL(cta.href);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.searchParams.get('referrer'))), {
    utm_source:'matchapp_tv', utm_medium:'web_to_app', utm_campaign:'android_landing', utm_content:'primary_cta'
  });
  url.searchParams.delete('referrer');
  assert.equal(url.href, base);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [['event', 'app_store_clicked', {
    growth_surface:'android_landing', growth_campaign:'android_landing',
    page_location:'https://matchapp.tv/android/', page_referrer:'', transport_type:'beacon'
  }]]);
  timers.shift()();
  assert.equal(cta.href, base);
  window.gtag = () => { throw new Error('analytics unavailable'); };
  click();
  assert.ok(new URL(cta.href).searchParams.has('referrer'));
  pageshow();
  assert.equal(cta.href, base);
});

test('a revoked grant and essential-only settings immediately clear prior attribution', () => {
  const {window, cta, events, click} = setup();
  window.dataLayer = [grant];
  click();
  assert.notEqual(cta.href, base);
  window.dataLayer.push(['consent', 'update', {analytics_storage:'denied'}]);
  click();
  assert.equal(cta.href, base);
  assert.equal(events.length, 1);
  window.dataLayer.push(grant);
  click();
  assert.notEqual(cta.href, base);
  window.localStorage.getItem = () => 'essential';
  click();
  assert.equal(cta.href, base);
  assert.equal(events.length, 2);
});
