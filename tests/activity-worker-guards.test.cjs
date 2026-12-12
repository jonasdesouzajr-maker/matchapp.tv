'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('service worker accepts update messages only from its own origin', () => {
    const handlers = {};
    let updates = 0;
    const origin = 'https://matchapp.tv';
    const self = {
        location: { origin },
        addEventListener(type, listener) { handlers[type] = listener; },
        skipWaiting() { updates++; }
    };
    vm.runInNewContext(read('sw.js'), { self });
    const data = { type: 'SKIP_WAITING' };
    for (const sender of [undefined, '', 'null', 'https://other.example', 'http://matchapp.tv']) {
        handlers.message({ origin: sender, data });
    }
    handlers.message({ origin, data: { type: 'OTHER' } });
    assert.equal(updates, 0);
    handlers.message({ origin, data });
    assert.equal(updates, 1);
});

test('activity buttons remove the original legacy entry without inline handlers', t => {
    const { JSDOM } = require('jsdom');
    const { window } = new JSDOM('<div id="activity-list"></div>', {
        url: 'https://matchapp.tv/', runScripts: 'outside-only'
    });
    t.after(() => window.close());
    const legacy = { ts: 'legacy-entry', type: 'save', detail: 'A <Title> & B' };
    const other = { ts: 12345, type: 'seen', detail: 'Second' };
    window.localStorage.setItem('match_activity', JSON.stringify([legacy, other]));
    window.eval(read('activity.js'));
    window.renderActivity();
    const button = window.document.querySelector('.activity-del');
    assert.equal(button.hasAttribute('onclick'), false);
    assert.equal(window.document.querySelector('.activity-detail').textContent, legacy.detail);
    button.click();
    assert.deepEqual(JSON.parse(window.localStorage.getItem('match_activity')), [other]);
    assert.equal(window.document.querySelectorAll('.activity-row').length, 1);
});
