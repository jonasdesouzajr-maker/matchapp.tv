'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const sectionId = 'us-year-in-search-2026-hockey-romance';
const source = fs.readFileSync(path.join(root, 'tools/refresh-trending.mjs'), 'utf8');
const declaration = source.match(/^  const yearInSearchSpotlight=.+;$/m)?.[0];

function renderSpotlight(date) {
  assert.ok(declaration, 'The daily generator must own the dated spotlight');
  return vm.runInNewContext(declaration + '\nyearInSearchSpotlight;', {
    Date: { now: () => Date.parse(date), parse: Date.parse }
  }, { timeout: 1000 });
}

test('Year in Search sends Off Campus readers to the exact official series and preserves MatchApp', () => {
  const dom = new JSDOM(renderSpotlight('2026-12-09T12:00:00Z'), { url: 'https://matchapp.tv/' });
  try {
    const section = dom.window.document.getElementById(sectionId);
    assert.ok(section);
    const link = [...section.querySelectorAll('a')].find(a => a.textContent === 'open Off Campus on Prime Video');
    assert.ok(link, 'Off Campus needs a directly identified series destination');
    assert.equal(link.href, 'https://www.primevideo.com/detail/0I4OWKAPLUWIO5013W3F3ZN952');
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener'));
    assert.ok(link.relList.contains('noreferrer'));
    assert.equal(section.querySelector('a[href="/discover.html?q=Off%20Campus"]'), null,
      'The ambiguous query returned an unrelated title during live verification');
    assert.ok(section.querySelector('a[href="/discover.html?q=Heated%20Rivalry"]'));
    assert.ok(section.querySelector('a[href="https://trends.withgoogle.com/year-in-search/2026/us/"]'));
    assert.match(section.textContent, /rising U.S. search interest/);
    assert.match(section.textContent, /availability vary by country/);
  } finally { dom.window.close(); }
});

test('committed Year in Search content matches its daily generator and expires on schedule', () => {
  const page = fs.readFileSync(path.join(root, 'trending/this-week/index.html'), 'utf8');
  const updated = JSON.parse(fs.readFileSync(path.join(root, 'data/trending-week.json'), 'utf8')).updated;
  const sections = [...page.matchAll(/<section id="us-year-in-search-2026-hockey-romance"[\s\S]*?<\/section>/g)];
  const expected = renderSpotlight(updated);
  assert.equal(sections.length, expected ? 1 : 0);
  assert.equal(sections[0]?.[0] || '', expected);
  assert.ok(renderSpotlight('2027-01-10T23:59:59Z'));
  assert.equal(renderSpotlight('2027-01-11T00:00:00Z'), '');
});
