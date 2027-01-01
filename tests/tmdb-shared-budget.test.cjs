const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','tmdb.js'),'utf8');
const flush = () => new Promise(r => setImmediate(r));
const ok = { data: { results: [] }, error: null };
function fixture() {
    let now = 1000;
    const timers = [], calls = [], store = new Map();
    function tab(answer = () => ok, enabled = true) {
        const window = {
            get localStorage() {
                if (!enabled) throw Error('storage disabled');
                return { getItem: k => store.get(k) || null, setItem: (k,v) => store.set(k,v) };
            },
            supabaseClient: { functions: { invoke: async (_, {body}) => { calls.push(body); return answer(); } } }
        };
        vm.runInNewContext(code, { window, Date: { now: () => now },
            setTimeout(fn, delay) { timers.push({fn,delay}); return timers.length; } });
        return window.requestTMDB;
    }
    return { tab, calls, store, next() {
        now += 60000;
        for(const timer of timers.splice(0)) { assert.ok(timer.delay > 0 && timer.delay < 61000); timer.fn(); }
    } };
}
test('poster requests share a minute across tabs and reloads, keeping the Match reserve', async () => {
    const f = fixture(), a = f.tab(), b = f.tab();
    await Promise.all(Array.from({length:44},(_,id)=>(id%2?a:b)({id})));
    const c = f.tab();
    const promoted = c({q:'first'}), later = c({q:'later'});
    await flush();
    assert.equal(f.calls.length,44);
    assert.equal(c({q:'first'},{priority:true}),promoted);
    await promoted;
    assert.equal(f.calls.length,45);
    assert.equal([...f.store.values()].join('').includes('first'),false);
    f.next(); await later; assert.equal(f.calls.length,46);
});
test('a rate-limited artwork batch pauses at four in flight and resumes next minute', async () => {
    const f = fixture();
    let first = true;
    const ask = f.tab(() => { if (!first) return ok; first = false; return {error:{context:{status:429}}}; });
    const jobs = Array.from({length:40}, (_,id)=>ask({id}));
    await flush();
    assert.equal(f.calls.length,4);
    const other = f.tab()({id:41});
    await ask({id:42},{priority:true});
    assert.equal(f.calls.length,5);
    f.next(); await Promise.all([...jobs,other]); assert.equal(f.calls.length,42);
});
test('private browsing retains local limits and deduplication without storage',async()=>{
    const f=fixture(), ask=f.tab(()=>ok,false);
    const one=ask({id:1}); assert.equal(ask({id:1}),one); await one;
    await Promise.all(Array.from({length:43},(_,i)=>ask({id:i+2})));
    const queued=ask({id:45}); await flush(); assert.equal(f.calls.length,44);
    f.next(); await queued; assert.equal(f.calls.length,45);
});

test('an isolated throttled lookup can recover immediately on the next call',async()=>{
    const f=fixture();
    let first=true;
    const ask=f.tab(()=>{ if(!first) return ok; first=false; return {error:{context:{status:429}}}; });
    assert.ok((await ask({id:9})).error);
    assert.equal((await ask({id:9})).error,null);
    assert.equal(f.calls.length,2);
});
