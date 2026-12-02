'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..');
const store = 'https://play.google.com/store/apps/details?id=com.jonas.luminamatch';

test('all retired game and guide entry points go directly to the official store without loading the website or game', () => {
  const directory = path.join(root, 'lumina-match');
  const files = fs.readdirSync(directory, {recursive: true}).filter(name => fs.statSync(path.join(directory, name)).isFile());
  const entries = files.filter(name => path.basename(name) === 'index.html');
  assert.equal(entries.length, 15);
  assert.ok(entries.includes(path.join('browser', 'index.html')));
  assert.ok(files.every(name => path.basename(name) === 'index.html' || name === 'AGENTS.md'));
  for (const name of entries) {
    const dom = new JSDOM(fs.readFileSync(path.join(directory, name), 'utf8'));
    const doc = dom.window.document;
    assert.equal(doc.querySelector('meta[http-equiv="refresh"]').content, '0;url=' + store);
    assert.equal(doc.querySelector('link[rel="canonical"]').href, store);
    assert.equal(doc.querySelector('meta[name="referrer"]').content, 'no-referrer');
    assert.match(doc.querySelector('meta[name="robots"]').content, /noindex/);
    assert.equal(doc.querySelector('a').href, store);
    assert.equal(doc.querySelectorAll('script,iframe,canvas').length, 0);
    dom.window.close();
  }
  assert.ok(!fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').includes('/lumina-match/'));
});

test('Home, Explore and the founder page all advertise the store version', () => {
  for (const file of ['index.html','explore.html','founder/index.html']) {
    const dom = new JSDOM(fs.readFileSync(path.join(root, file), 'utf8'));
    const doc = dom.window.document;
    const links = [...doc.querySelectorAll('a')].filter(a => /MEMORUNA/.test(a.textContent));
    assert.ok(links.length > 0, file);
    assert.ok(links.every(a => a.href === store), file);
    assert.equal(doc.querySelectorAll('[src^="/lumina-match/"],[href^="/lumina-match/"]').length, 0);
    dom.window.close();
  }
});
