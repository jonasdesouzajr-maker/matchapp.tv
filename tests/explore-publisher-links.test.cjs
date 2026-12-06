const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Explore links both Adv_Dev_Ops games to their official Google Play packages', () => {
  const html = read('explore.html');
  const js = read('patches/explore-games-20261118.js');
  const css = read('patches/explore-games-20261118.css');
  const browser = read('patches/browser-presentation.css');
  const parent = read('patches/jonas-adult-page.js');
  for (const source of [html, js]) {
    assert.match(source, /com\.reelforge\.cinemaclash/);
    assert.match(source, /com\.jonas\.luminamatch/);
    assert.match(source, /Adv_Dev_Ops by Jonas Junior/);
    assert.match(source, /View all apps on Google Play/);
    assert.doesNotMatch(source, /Coming soon/);
  }
  assert.match(html, /ReelForge: Cinema Clash 3D/);
  assert.match(html, /MEMORUNA/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(browser, /grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(html, /publisher=20261206-2/);
  assert.ok(parent.includes("browser-presentation.css?v=20261206-publisher1"));
  assert.ok(parent.includes("explore-games-20261118.js?v=20261206-publisher1"));
});
