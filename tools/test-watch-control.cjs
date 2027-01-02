// Run with node tools/test-watch-control.cjs. All page content comes from the checkout.
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const html = read('index.html');
const form = html.match(/<article id="questionnaire-box"[\s\S]*?<\/article>/)[0];
const css = ['patches/reference-home.css','watch-time.css'].map(read).join('\n');
const shell = '<!doctype html><html lang="en" class="ma-reference"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<style>body{font:16px system-ui;color:white;background:#140e20} #questionnaire-box{display:block!important}'+
  ':root{--cinema-surface:#231932;--cinema-panel:#171026;--cinema-gold:#ffe095;--cinema-muted:#ccc;--cinema-text:white}'+
  '.crit-chips[hidden],.crit-collapsible>select{display:none} .crit-chips{flex-wrap:wrap}'+css+'</style><body class="page-home">'+form+'</body></html>';
(async()=>{
    const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined});
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(4000);
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',route=>route.request().isNavigationRequest() ?
            route.fulfill({contentType:'text/html; charset=utf-8',body:shell}) : route.abort());
        const button = n=>page.locator('#watch-budget [data-budget="'+n+'"]');
        const input = page.locator('#watch-custom');
        const max = ()=>page.evaluate(()=>window.getMatchCriteria().maxMinutes);
        const readout = page.locator('#watch-budget output');
        async function load(query=''){
            await page.goto('https://fixture.invalid/'+query);
            for(const file of ['watch-time.js','criteria.js']) await page.addScriptTag({content:read(file)});
            assert.deepEqual(errors,[]);
            assert.ok(await page.locator('#watch-budget').isVisible());
            assert.equal(await page.locator('.match-more-filters[open]').count(),0);
        }
        await load();
        assert.equal(await max(),undefined);
        for(const n of [30,60,90,120]) {
            await button(n).click();
            assert.equal(await max(),n);
            assert.equal(await readout.textContent(),'Up to '+n+' min');
            assert.equal(await page.locator('#watch-budget [aria-pressed=true]').count(),1);
        }
        await button('custom').click();
        for(const bad of ['','0','-3','1.5','1e2','1441','47 mins']){
            await input.fill(bad);
            await input.press('Enter');
            assert.equal(await input.getAttribute('aria-invalid'),'true');
            assert.equal(await max(),120);
        }
        await input.press('Escape');
        assert.equal(await max(),120);
        await button('custom').press('Enter');
        await input.fill('47');
        await input.press('Enter');
        assert.equal(await max(),47);
        assert.equal(await button('custom').getAttribute('aria-pressed'),'true');
        assert.equal(await readout.textContent(),'Up to 47 min');
        await button('custom').click();
        await input.fill('1');
        await page.locator('[data-cancel]').click();
        assert.equal(await max(),47);
        for (const lang of ['en','pt-BR','es']) {
            await page.evaluate(lang=>{window.MATCH_LANG=lang; document.dispatchEvent(new Event('matchapp:langchange'));},lang);
            assert.equal(await readout.textContent(), {'en':'Up to 47 min','pt-BR':'Até 47 min','es':'Hasta 47 min'}[lang]);
            for (const width of [320,360,412,768,1280]){
                await page.setViewportSize({width,height:800});
                const layout=await page.locator('#watch-budget').evaluate(el=>{
                    const bounds=el.getBoundingClientRect();
                    return {width:bounds.width,left:bounds.left,right:bounds.right,
                        buttons:[...el.querySelectorAll('[data-budget]')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.right,r.height]})};
                });
                assert.ok(layout.left>=0 && layout.right<=width+1,JSON.stringify(layout));
                assert.ok(layout.buttons.every(([l,r,h])=>l>=0 && r<=width+1 && h>=44),JSON.stringify(layout));
                assert.ok(await readout.evaluate(el=>el.offsetHeight<=32));
                if (process.env.WATCH_SHOTS && width===360 && lang==='en') await page.locator('#watch-budget').screenshot({path:'control.png'});
            }
        }
        await page.evaluate(()=>localStorage.setItem('match_rematch_criteria',JSON.stringify(window.getMatchCriteria())));
        await load('?rematch=same');
        assert.equal(await max(),47);
        await button('').click();
        assert.equal(await max(),undefined);
        await button(90).click();
        await load('?rematch=new');
        assert.equal(await max(),undefined);
        assert.deepEqual(errors,[]);
        console.log('PASS - presets, exact, invalid, Escape, cancel, clear, same/new, 15 responsive layouts.');
    } finally {await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,450),e.stack.split('\n').find(l=>l.includes('test-watch-control.cjs')));process.exitCode=1;});
