'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

function setup(t, session, order = ['activity', 'activity-cloud-bridge']) {
    const { window } = new JSDOM('', { url: 'https://matchapp.tv/', runScripts: 'outside-only' });
    t.after(() => window.close());
    const calls = [];
    const events = [];
    window.supabaseClient = {
        auth: { getSession: async () => ({ data: { session } }) },
        rpc: async (name, args) => {
            calls.push([name, JSON.parse(JSON.stringify(args))]);
            return { error: null };
        }
    };
    for (const file of order) {
        window.eval(readFileSync(join(__dirname, '..', file + '.js'), 'utf8'));
    }
    window.document.addEventListener('matchapp:historychange', () => events.push('changed'));
    return { activity: window.MatchActivity, client: window.supabaseClient, calls, events };
}

const settle = () => new Promise(resolve => setImmediate(resolve));
const member = { user: { id: 'test-member' } };

test('guest actions stay local and never attempt a protected write', async t => {
    const { activity, calls, events } = setup(t, null);
    activity.log('ai', 'private question');
    await activity.record('settings', 'Changed a setting');
    await settle();
    assert.equal(activity.all()[0].detail, 'private question');
    assert.deepEqual(calls, []);
    assert.equal(events.length, 1);
});

for (const scripts of [['activity', 'activity-cloud-bridge'], ['activity-cloud-bridge', 'activity']]) {
    test('signed-in sync sends only approved metadata when loading ' + scripts[0] + ' first', async t => {
        const { activity, calls } = setup(t, member, scripts);
        activity.log('match', 'private title', { platform: 'p'.repeat(100), secret: 'private detail' });
        await settle();
        assert.deepEqual(calls, [['record_user_activity', {
            p_type: 'match', p_label: 'Matched a title', p_data: { platform: 'p'.repeat(60) }
        }]]);
    });
}

test('failed writes and interrupted sessions do not announce a saved record', async t => {
    const { activity, client, events } = setup(t, member);
    client.rpc = async () => ({ error: { message: 'denied' } });
    await activity.record('save', 'Saved a title');
    client.auth.getSession = async () => { throw new Error('unavailable'); };
    await activity.record('save', 'Saved a title');
    assert.equal(events.length, 0);
});
