'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');
const source = path => readFileSync(join(__dirname, '..', 'kids', path), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
async function fresh(t, pref) {
  const dom = new JSDOM(source('index.html'), {url:'https://matchapp.tv/kids/', runScripts:'outside-only'});
  const w = dom.window;
  t.after(() => w.close());
  const $ = selector => w.document.querySelector(selector);
  w.HTMLDialogElement.prototype.showModal = function(){ this.open = true };
  w.HTMLDialogElement.prototype.close = function(){ this.open = false; this.dispatchEvent(new w.Event('close')) };
  Object.defineProperty(w.navigator, 'userAgent', {value:'Mozilla/5.0 (Linux; Android 16; Tablet)'});
  w.localStorage.setItem('match_kids_mode','true');
  if (pref) w.localStorage.setItem('match_kids_parent_auth_v1', pref);
  w.eval(source('kids-guardian.js'));
  await new Promise(resolve => w.setTimeout(resolve, 10));
  return {w,$};
}
async function enroll($, pin, confirm = pin) {
  $('#kids-parent-pin-one').value = pin;
  $('#kids-parent-pin-two').value = confirm;
  $('.kids-parent-pin-setup').requestSubmit();
  await tick();
}
async function verify($, pin) {
  $('#kids-gate-pin').value = pin;
  $('.kids-gate-pin-form').requestSubmit();
  await tick();
}

test('The web gate requires a paired PIN on touch devices and never offers arithmetic or direct parent links',async t=>{
  const {w,$} = await fresh(t);
  assert.ok($('.kids-parent-setup[open]'));
  assert.ok($('.kids-parent-bio').hidden);
  assert.equal($('.kids-parent-pin-setup').hidden,false);
  await enroll($,'7341','7381');
  assert.ok($('.kids-parent-setup[open]'));
  assert.equal(w.localStorage.getItem('match_kids_parent_pin_v1'),null);
  await enroll($,'7341');
  assert.equal($('.kids-parent-setup[open]'),null);
  assert.equal($('#kids-parent-pin-one').value,'');
  for (const selector of ['#kids-exit','#kids-account-help','#kids-time-limit']) {
    const control = $(selector);
    assert.equal(control.tagName,'BUTTON');
    assert.equal(control.hasAttribute('href'),false);
    control.click();
    assert.ok($('.kids-gate[open] .kids-gate-pin-form'));
    assert.ok($('.kids-gate[open] .kids-gate-hold').hidden);
    await verify($,'7351');
    assert.ok($('.kids-gate[open] .kids-gate-msg').textContent);
    assert.equal(w.localStorage.getItem('match_kids_mode'),'true');
    $('.kids-gate[open] .kids-gate-cancel').click();
    assert.equal($('.kids-gate[open]'),null);
  }
  w.document.documentElement.lang = 'pt-BR';
  $('#kids-time-limit').click();
  assert.equal($('.kids-gate[open] label').textContent,'PIN do responsável');
  await verify($,'7341');
  assert.ok($('.kids-time-settings[open]'));
  assert.equal($('#kids-gate-pin').value,'');
});

test('Failed or unavailable prior platform verification cannot reset its gate to a new PIN',async t=>{
  const {w,$} = await fresh(t,'webauthn');
  assert.equal(await w.KidsGrownUpCheck(),false);
  assert.equal($('.kids-parent-setup[open]'),null);
  assert.equal(w.localStorage.getItem('match_kids_parent_pin_v1'),null);
});

test('Unavailable storage keeps setup open and never reports that a PIN has been registered',async t=>{
  const {$,w} = await fresh(t);
  w.Storage.prototype.setItem = () => {throw new Error('blocked')};
  await enroll($,'9184');
  assert.ok($('.kids-parent-setup[open]'));
  assert.match($('.kids-parent-setup .kids-gate-msg').textContent,/browser/);
});

test('A shared title outside the first page uses the existing age-filtered search without spending a match',async t=>{
  for (const [age,allowed] of [['all',true],['3-5',false],['9-12',true]]) {
    const dom = new JSDOM(source('index.html'), {url:'https://matchapp.tv/kids/?title=ben-10',runScripts:'outside-only'});
    const w = dom.window;
    t.after(() => w.close());
    w.localStorage.setItem('match_kids_age_band', age);
    w.matchMedia = () => ({matches:true});
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.eval(source('kids.js'));
    await tick();
    assert.equal(!!w.document.querySelector('#kids-grid [data-title="Ben 10"]'), allowed);
    assert.equal(w.document.getElementById('kids-search').value, allowed ? 'Ben 10' : '');
    assert.equal(w.localStorage.getItem('match_kids_dailyCount'),null);
  }
});

test('All reviewed moods are reachable from the Kids touch grid',async t=>{
  const dom = new JSDOM(source('index.html'), {url:'https://matchapp.tv/kids/',runScripts:'outside-only'});
  const w = dom.window;
  t.after(() => w.close());
  w.matchMedia = () => ({matches:true});
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(source('kids.js'));
  w.eval(source('immersive.js'));
  await tick();
  const mood = w.document.getElementById('kids-match-mood');
  const choices = [...w.document.querySelector('#kids-quest .kids-quest-step').querySelectorAll('.kids-quest-choice')];
  assert.deepEqual(choices.map(button=>button.dataset.value),[...mood.options].map(o=>o.value));
  choices.find(button=>button.dataset.value==='family').click();
  assert.equal(mood.value,'family');
});

test('Saving a Kids result updates its visible hearts and shows only distinct viewing destinations',async t=>{
  const dom = new JSDOM(source('index.html'), {url:'https://matchapp.tv/kids/',runScripts:'outside-only'});
  const w = dom.window;
  t.after(() => w.close());
  w.matchMedia = () => ({matches:true});
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function(){this.open=true};
  w.KidsAccount = {prepare:async()=>{},consume:async()=>({allowed:true,userId:null}),remember:async()=>{}};
  w.fetch = async url=>({ok:true,json:async()=>url.includes('watch-links') ? JSON.parse(source('watch-links.json')) : {}});
  const $ = selector => w.document.querySelector(selector);
  w.eval(source('kids.js'));
  await tick();
  $('#kids-search').value='Inspector Gadget';
  $('#kids-search').dispatchEvent(new w.Event('input'));
  $('#kids-grid .kids-card-poster').click();
  await tick();
  const region = $('#kids-watch-region');
  for (const country of ['BR','US']) {
    region.value=country;
    region.dispatchEvent(new w.Event('change'));
    assert.equal($('#kids-watch-fallback').hidden,$('#kids-watch-fallback').href===$('#kids-watch-continue').href);
  }
  $('[data-match-choice=save]').click();
  await tick();
  assert.equal($('#kids-grid [data-save="inspector-gadget"]').getAttribute('aria-pressed'),'true');
  assert.ok($('#kids-saved-results [data-save="inspector-gadget"]'));
});
