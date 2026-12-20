'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const NEWS = 'https://news.matchapp.tv/';
const retiredBlog = 'https://matchappainews.' + 'blogspot.com/';

test('homepage links to MatchApp Ai News in English and Portuguese', () => {
  const home = read('index.html');
  assert.ok(home.includes(`href="${NEWS}">MatchApp Ai News</a>`));
  assert.ok(home.includes('MatchApp Ai News — notícias'));
  assert.ok(home.includes('Less scrolling. More watching.'));
  assert.ok(home.includes('Menos rolagem. Mais cinema.'));
  assert.ok(home.includes('href="/accessibility/"'));
});

test('links and ferramentas hubs point to the news site, not the retired blog', () => {
  for (const path of [
    'links/index.html',
    'ferramentas/index.html',
    'ferramentas/sem-spoiler.html',
    'ferramentas/casal-sem-briga.html',
    'ferramentas/por-tempo-e-humor.html',
    'ferramentas/por-pais-e-idioma.html',
    'ferramentas/assistir-com-a-mae.html',
    'ferramentas/o-que-assistir-em-47-minutos.html',
    'ferramentas/en/what-to-watch-in-47-minutes.html',
  ]) {
    const html = read(path);
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    const hosts = hrefs.flatMap((href) => {
      try { const url = new URL(href); return [url.protocol + '//' + url.hostname + url.pathname]; }
      catch { return []; }
    });
    assert.ok(hosts.some((href) => href === NEWS), path);
    assert.ok(!hosts.some((href) => href === retiredBlog), path);
  }
});

test('root security.txt and accessibility page are published', () => {
  const security = read('.well-known/security.txt');
  assert.match(security, /^Contact: mailto:support@matchapp\.tv$/m);
  assert.match(security, /^Expires: 2027-12-20T00:00:00\.000Z$/m);
  assert.match(security, /^Canonical: https:\/\/matchapp\.tv\/\.well-known\/security\.txt$/m);
  assert.match(security, /^Policy: https:\/\/matchapp\.tv\/contact\.html$/m);

  const accessibility = read('accessibility/index.html');
  assert.ok(accessibility.includes('<link rel="canonical" href="https://matchapp.tv/accessibility/">'));
  assert.equal((accessibility.match(/<h1>/g) || []).length, 1);
  assert.ok(accessibility.includes('WCAG 2.2 Level AA'));
  assert.ok(accessibility.includes('support@matchapp.tv'));
  assert.ok(read('sitemap.xml').includes('<loc>https://matchapp.tv/accessibility/</loc>'));
});

test('/watch/ forwards to the movie night planner', () => {
  const watch = read('watch/index.html');
  assert.ok(watch.includes('<link rel="canonical" href="https://matchapp.tv/watch-night/">'));
  assert.ok(watch.includes('http-equiv="refresh" content="0;url=https://matchapp.tv/watch-night/"'));
  assert.ok(watch.includes('content="noindex,follow"'));
});

test('watch-night CTR titles and FAQ schema match the visible copy', () => {
  const en = read('watch-night/index.html');
  assert.ok(en.includes('<title>What Time Will My Movie End? Free End-Time Calculator | MatchApp Ai</title>'));
  assert.ok(en.includes('Enter the start time, runtime and breaks — get the exact finish time'));
  assert.ok(en.includes(`href="${NEWS}">MatchApp Ai News</a>`));

  const pt = read('pt-br/noite-de-filme/index.html');
  assert.ok(pt.includes('<title>Que horas meu filme termina? Calculadora grátis | MatchApp Ai</title>'));
  assert.ok(pt.includes('Informe o horário de início, a duração e os intervalos'));
  assert.ok(pt.includes('MatchApp Ai News — notícias'));

  for (const html of [en, pt]) {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((match) => JSON.parse(match[1]));
    const faq = blocks.find((block) => block['@type'] === 'FAQPage');
    assert.ok(faq, 'FAQPage schema present');
    for (const question of faq.mainEntity) {
      assert.ok(html.includes(question.name), question.name);
      assert.ok(question.acceptedAnswer.text.length > 0);
    }
  }
});
