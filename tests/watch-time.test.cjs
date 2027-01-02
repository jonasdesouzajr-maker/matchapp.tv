'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const window = {MatchAppCatalogMedia:{normalise:s=>s.toLowerCase()}};
vm.runInNewContext(read('watch-time.js'),{window});
const time = window.MatchAppWatchTime;
const provider = require('../supabase/functions/_shared/watch-minutes.ts');

test('whole-minute custom input accepts only 1 through 1440', () => {
    for (const n of [1,15,25,30,47,60,90,120,240,1440]) {
        assert.equal(time.limit(n), n);
        assert.equal(time.limit(' 00'+n+' '), n);
    }
    for (const n of [true,false,null,[],undefined,{},NaN,Infinity,1.5,0,-2,'','  ','-1','0','1.2','47.0','47 min','1e2','0x2f','1441','1:30']) {
        assert.equal(time.limit(n), null);
    }
});

test('browser and both metadata writers agree on runtime precision and malformed values', () => {
    const cases = [[0.1,1],['.1',null],['0.001',1],[46.9,47],[47,47],[' 047.000 ',47],[47.01,48],
        ['47.000000000000001',48],['1440.0',1440],[1440.01,null],[1441,null]];
    for(const raw of [undefined,NaN,Infinity,0,null,-10,true,false,'','null','N/A','047.','1e2','+3','2:10','2h','47,5',[],[47],{}]) cases.push([raw,null]);
    for(const [raw, expected] of cases) {
        assert.equal(time.minutes(raw),expected,String(raw));
        assert.equal(provider.minutes(raw),expected,String(raw));
        assert.equal(provider.watchRuntime({runtime:raw},'movie'),expected);
        assert.equal(provider.watchRuntime({episode_run_time:[raw]},'tv'),expected);
        const item = {kind:'movie',runtimeMinutes:raw};
        assert.equal(time.fits(item,47),expected!==null && expected<=47);
        assert.equal(time.fits(item,null),true);
    }
});
test('every allowed limit includes the boundary and rejects even a fractional overrun', () => {
    for (let cap=1; cap<=1440; cap++) {
        for (const kind of ['tv','movie']) {
            assert.equal(time.fits({kind,runtimeMinutes:cap},cap), true);
            assert.equal(time.fits({kind,runtimeMinutes:cap-0.01},cap), true);
            assert.equal(time.fits({kind,runtimeMinutes:cap+0.01},cap), false);
        }
    }
});
test('series use the longest valid representative episode, never the feature or a full season', () => {
    assert.equal(provider.watchRuntime({runtime:150,episode_run_time:[null,0,-1,22,'47.2',34]},'tv'),48);
    assert.equal(provider.watchRuntime({runtime:40,episode_run_time:[]},'tv'),null);
    assert.equal(provider.watchRuntime({episode_run_time:'47'},'tv'),null);
    assert.equal(provider.watchRuntime({runtime:47,episode_run_time:[60]},'movie'),47);
    assert.equal(time.fits({kind:'channel',runtimeMinutes:20},47),false);
    assert.match(time.resultText({kind:'tv',runtimeMinutes:44},47), /Up to 47 min.*44 min per episode/);
});
test('runtime evidence must describe the verified identity', () => {
    const base={tmdbId:7,kind:'tv'};
    const row={...base,runtimeMinutes:47};
    assert.ok(time.detailFits(base,row,47));
    for (const bad of [null,{...row,tmdbId:9},{...row,kind:'movie'},{...row,adult:true},{...row,runtimeMinutes:null}])
        assert.equal(time.detailFits(base,bad,47),false);
});
test('catalog metadata cannot cross years, media, IDs, duplicate identities or increase the budget', () => {
    const item={title:'Example',year:2026,cats:['movie']};
    const meta={normalized_title:'example',year:2026,media_kind:'movie',runtime_minutes:47,tmdb_id:9};
    assert.equal(time.catalog([item],[meta],47)[0].runtimeMinutes,47);
    for(const rows of [[{...meta,year:1990}],[{...meta,media_kind:'tv'}],[meta,meta],[],[{...meta,runtime_minutes:47.1}]])
        assert.equal(time.catalog([item],rows,47).length,0);
    assert.equal(time.catalog([{...item,_tmdbId:4}],[meta],47).length,0);
    assert.equal(time.catalog([{...item,runtimeMinutes:48}],[meta],47).length,0);
    assert.equal(item.runtimeMinutes,undefined);
    const a = [item]; assert.equal(time.catalog(a,[],null),a);
});
test('Apple millisecond lengths cannot round down or stand for a season', () => {
    assert.equal(time.apple({kind:'tv-episode',trackTimeMillis:47*60000}).runtimeMinutes,47);
    assert.equal(time.apple({kind:'feature-movie',trackTimeMillis:47*60000+1}).runtimeMinutes,48);
    for (const kind of ['tv-season','song','podcast']) assert.equal(time.apple({kind,trackTimeMillis:60000}),null);
});
test('provider discovery retains its short-film ceiling and does not constrain unlimited queries', () => {
    assert.equal(provider.discoverCap(47,false),47);
    assert.equal(provider.discoverCap(47,true),39);
    assert.equal(provider.discoverCap(22,true),22);
    assert.equal(provider.discoverCap(undefined,true),39);
    for(const n of [undefined,0,1441,'47',1.5,null]) assert.equal(provider.discoverCap(n,false),null);
});

test('timed matches never promise a partial restore from legacy Android links', () => {
    const api = require('../one-match-continuation.js');
    const events = {};
    const slot = {hidden:false, replaceChildren(){this.cleared=true;}};
    const w = {
        location:{pathname:'/',hash:''}, MatchAppGrowthCore:{androidBrowser:()=>true},
        localStorage:{getItem:()=>null}, getMatchCriteria:()=>({maxMinutes:47,cat:['movie']}),
        document:{documentElement:{dataset:{}},readyState:'complete',
            getElementById:id=>id==='one-match-app-slot'?slot:null,
            addEventListener:(type,fn)=>{events[type]=fn;}}
    };
    api.boot(w);
    events['matchapp:newmatch']();
    assert.equal(slot.cleared,true);
    assert.equal(slot.hidden,true);
    const seven = {cat:['movie'],plat:[],mood:[],genre:[],vibe:[],decade:[],rating:[]};
    assert.deepEqual({...api.parse(api.serialize(seven))},seven);
});

test('a time budget hides the unverified shelf count', async () => {
    const source = read('match-insights.js');
    const start = source.indexOf('async function updateHint()');
    const end = source.indexOf('function scheduleHint',start);
    assert.ok(start > 0 && end > start);
    const el = {hidden:false,dataset:{}};
    let reads=0;
    const run = vm.runInNewContext('let hintSeq=0;\n'+source.slice(start,end)+'\nupdateHint()',{
        hintEl:()=>el, FIELDS:{cat:1}, vals:x=>x, t:k=>k, countPool:()=>{reads++;return 100;},
        window:{matchPolicy:{},getMatchCriteria:()=>({maxMinutes:47,cat:['movie']})}
    });
    await run;
    assert.equal(el.hidden,true);
    assert.equal(reads,0);
});

test('untyped catalog records use the same film and single-episode categories as Android', () => {
    for(const cat of ['movie','film','short film','family movie','stand-up comedy special','series','tv',
        'limited series','telenovela','reality show','vertical micro-drama']) {
        assert.ok(time.fits({cats:[cat],runtimeMinutes:47},47));
    }
    for(const cat of ['podcast','YouTube channel','Spotify single','music artist','audiobook']) {
        assert.equal(time.fits({cats:[cat],runtimeMinutes:22},47),false);
        assert.equal(time.fits({cats:[cat],runtimeMinutes:22},null),true);
    }
    assert.equal(time.fits({kind:'audio',cats:['movie'],runtimeMinutes:20},47),false);
});
