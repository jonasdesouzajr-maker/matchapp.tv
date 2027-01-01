'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Evaluate the real questionnaire pipeline without app startup, accounts or network.
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = app.indexOf('const CATEGORY_TERMS =');
const end = app.indexOf('function renderQuotaCorner()');
assert.ok(start >= 0 && end > start && app.slice(start, end).includes('window.triggerMatch ='));
const matcher = new vm.Script(app.slice(start, end), {filename: 'app.js', lineOffset: app.slice(0, start).split('\n').length - 1});
const watchTime = new vm.Script(fs.readFileSync(path.join(__dirname, '../watch-time.js'), 'utf8'),
    {filename: 'watch-time.js'});

function movie(title, runtimeMinutes) {
    return {title, runtimeMinutes, _tmdbKind: 'movie', cats: ['movie'], platform: 'any', synopsis: 'Fixture'};
}

function setup(catalog, limit = 47) {
    const choices = {cat:['movie'], mood:[], genre:[], plat:[], vibe:[], rating:[], decade:[]};
    if (limit !== null) choices.maxMinutes = limit;
    const events = [], messages = [], claimed = new Set();
    const element = () => ({style:{setProperty(k,v){ this[k] = v; }}, scrollIntoView(){}});
    const nodes = {'questionnaire-box':element(), 'loading-box':element(), 'result-box':element()};
    const w = vm.createContext({
        CONTENT_CATALOG: catalog, MATCH_LANG: 'en', LANG_NAMES_FOR_PROMPT:{en:'English'}, setTimeout, clearTimeout,
        setInterval: () => 1, clearInterval(){}, requestAnimationFrame: cb => cb(),
        document: {
            getElementById: id => nodes[id] || null, querySelectorAll: () => [],
            body: {classList:{add(){}, remove(){}}}
        },
        getMatchCriteria: () => choices,
        MatchAppTopicFocus: {allow: () => true}, recentTitles: [], upgradeArtwork: url => url,
        fetch: () => { throw Error('Network disabled'); },
        MatchAppTokens: {beforeLookup: () => true, confirmResult: () => events.push('confirm')},
        matchPolicy: {
            ready(){}, key: s => s, known: () => claimed, excludes: item => claimed.has(item.title),
            matches: () => true, matchesCriteria: () => true,
            claim(item) { events.push('claim ' + item.title); return true; }
        },
        checkDailyLimit() { events.push('charge'); return true; },
        renderResult(item) {
            events.push('render ' + item.title);
            nodes['result-box'].style.display = 'block';
            nodes['result-box'].hidden = false;
            w.globalMatchTitle = item.title;
        },
        showMatchRecovery: msg => messages.push(msg), showToast: msg => messages.push(msg),
        tSafe: (k, fallback) => fallback || k
    });
    w.window = w;
    watchTime.runInContext(w);
    matcher.runInContext(w);
    return {w, nodes, events, messages, claimed};
}

function assertRecovered({w, events, messages, nodes}, expected = []) {
    assert.deepEqual(events, expected);
    assert.equal(w.__matchappMatchPhase, 'idle');
    assert.equal(nodes['questionnaire-box'].style.display, 'block');
    assert.equal(nodes['loading-box'].style.display, 'none');
    assert.ok(messages.some(Boolean));
    assert.equal(w.getMatchCriteria().maxMinutes, 47);
    assert.deepEqual(w.getMatchCriteria().cat, ['movie']);
}

test('inclusive limit is recorded and charged once after a successful claim', async () => {
    const {w, events} = setup([movie('Fits', 47)]);
    await w.triggerMatch(false);
    assert.deepEqual(events, ['claim Fits', 'charge', 'render Fits', 'confirm']);
    assert.equal(w.lastMatchCriteria.maxMinutes, 47);
});

test('unlimited matching keeps titles with no runtime eligible', async () => {
    const {w, events} = setup([movie('Legacy')], null);
    await w.triggerMatch(false);
    assert.deepEqual(events, ['claim Legacy', 'charge', 'render Legacy', 'confirm']);
});

test('a valid candidate remains selectable after over-limit and unknown entries', async () => {
    const {w, events} = setup([movie('Over', 48), movie('Unknown'), movie('Fits', 46)]);
    vm.runInContext('Math.random = () => 0', w);
    await w.triggerMatch(false);
    assert.deepEqual(events, ['claim Fits', 'charge', 'render Fits', 'confirm']);
});

test('discovery checks each detail record and keeps searching until a verified fit', async () => {
    const {w, events} = setup([]);
    const seen = [];
    vm.runInContext('Math.random = () => 0', w);
    w.tmdbDiscover = () => [1,2,3].map(tmdbId => ({tmdbId, title:'Film ' + tmdbId, kind:'movie'}));
    w.tmdbDetails = tmdbId => {
        seen.push(tmdbId);
        return {tmdbId, kind:'movie', genres:['Comedy'], runtimeMinutes:[null, 48, 47][tmdbId - 1]};
    };
    await w.triggerMatch(false);
    assert.deepEqual(seen, [1,2,3]);
    assert.deepEqual(events, ['claim Film 3', 'charge', 'render Film 3', 'confirm']);
});

test('AI suggestions require source-confirmed identity and runtime', async () => {
    const {w, events} = setup([]);
    const titles = ['Mismatch', 'No runtime', 'Over', 'Verified'];
    const seen = [];
    w.fetchGeminiData = () => ({results: titles.map(title => ({title, kind:'movie', runtimeMinutes:10}))});
    w.tmdbLookup = title => ({title, tmdbId:titles.indexOf(title) + 1, kind:'movie'});
    w.tmdbDetails = id => {
        seen.push(id);
        return {tmdbId:id === 1 ? 99 : id, kind:'movie', runtimeMinutes:[40, null, 47.01, 47][id - 1]};
    };
    await w.triggerMatch(false);
    assert.deepEqual(seen, [1,2,3,4]);
    assert.deepEqual(events, ['claim Verified', 'charge', 'render Verified', 'confirm']);
});

test('iTunes excludes even one extra millisecond before ranking', async () => {
    const {w, events} = setup([]);
    const ms = 47 * 60000;
    const track = (trackName, trackTimeMillis) => ({trackName, trackTimeMillis,
        kind:'feature-movie', artworkUrl100:'fixture.jpg'});
    w.MatchAppCountry = {regionCode: () => 'BR'};
    w.fetch = async () => ({ok:true, json: async () => ({results:[
        track('Over', ms + 1), track('Unknown'), track('Exact', ms)
    ]})});
    const ranked = [];
    w.MatchAppAIRank = {rank(rows) {
        ranked.push(...rows.map(row => row.title));
        return rows[0];
    }};
    await w.triggerMatch(false);
    assert.deepEqual(ranked, ['Exact']);
    assert.deepEqual(events, ['claim Exact', 'charge', 'render Exact', 'confirm']);
});

test('a named title search clears the old time chip while preserving the questionnaire', async () => {
    const {w, events, nodes} = setup([movie('Fits', 46), movie('Named', 120)]);
    await w.triggerMatch(false);
    assert.match(w.lastMatchCriteria.timeFit, /47 min/);
    assert.deepEqual(events, ['claim Fits', 'charge', 'render Fits', 'confirm']);
    events.length = 0;
    nodes['specific-search-input'] = {value:'Named'};
    await w.triggerMatch(true);
    assert.deepEqual(events, ['claim Named', 'charge', 'render Named', 'confirm']);
    assert.equal(w.lastMatchCriteria?.timeFit, undefined);
    assert.equal(w.getMatchCriteria().maxMinutes, 47);
});

for (const [label, catalog] of [['empty', []], ['unknown', [movie('Unknown')]], ['over', [movie('Over', 48)]]]) {
    test(label + ' catalog recovers without spending or losing filters', async () => {
        const fixture = setup(catalog);
        await fixture.w.triggerMatch(false);
        assertRecovered(fixture);
        assert.match(fixture.messages[0], /47 min/);
    });
}

test('a relaxed fallback cannot bypass the cap', async () => {
    const fixture = setup([]);
    let recovered = false;
    fixture.w.pickGuaranteedCatalog = () => {
        recovered = true;
        return {...movie('Relaxed', 48), source:'catalog-guaranteed', _relaxedStage:'broaden-platform'};
    };
    await fixture.w.triggerMatch(false);
    assert.equal(recovered, true);
    assertRecovered(fixture);
});

test('a collision cannot substitute an over-limit title before charging', async () => {
    const fixture = setup([]);
    const {w, events, claimed} = fixture;
    let attempts = 0;
    w.pickFromCatalog = () => ++attempts === 1 ? movie('First', 46) : movie('Replacement', 48);
    w.matchPolicy.claim = item => {
        events.push('claim ' + item.title);
        claimed.add(item.title);
        return item.title !== 'First';
    };
    await w.triggerMatch(false);
    assert.equal(attempts, 2);
    assertRecovered(fixture, ['claim First']);
});

test('a stale catalog duration cannot reach a claim, even with no provider selected', async () => {
    const row = {tmdb_id:9, media_kind:'movie', normalized_title:'example', year:2026, runtime_minutes:42};
    for (const detail of [null, {runtimeMinutes:48}, {runtimeMinutes:47,tmdbId:10}, {runtimeMinutes:46,kind:'tv'},
        {runtimeMinutes:null}, {runtimeMinutes:42,year:2001}, {runtimeMinutes:47}]) {
        const {w, events} = setup([{...movie('Example'),year:2026}]);
        w.MatchAppCatalogMedia = {normalise:s=>s.toLowerCase(),watchTimes:async()=>[row]};
        w.tmdbDetails = () => detail && {tmdbId:9,kind:'movie',year:2026,...detail};
        await w.triggerMatch(false);
        assert.deepEqual(events,detail?.runtimeMinutes===47 && !detail.tmdbId ?
            ['claim Example','charge','render Example','confirm'] : [],JSON.stringify(detail));
    }
});

test('a platform lookup cannot swap a verified time onto another identity', async () => {
    const {w} = setup([]);
    const movieRow = {...movie('Example',42),year:2026,source:'catalog',_tmdbId:9,_verifyWatchRuntime:true};
    w.tmdbDetails = () => ({tmdbId:9,kind:'movie',year:2026,runtimeMinutes:42});
    w.MatchAppCatalogMedia = {regionCode:()=>'BR',lookupLive:async()=>({
        tmdb_id:10,media_kind:'movie',year:2026,runtime_minutes:null,availability:{BR:{stream:['Netflix']}}
    })};
    const request={plat:['Netflix'],maxMinutes:47};
    assert.equal(await w.verifyCuratedPlatform(movieRow,request),null);
    w.getCatalogTmdbIdentity = () => ({tmdbId:10,kind:'movie'});
    assert.equal(await w.verifyCuratedPlatform(movieRow,request),null);
});
