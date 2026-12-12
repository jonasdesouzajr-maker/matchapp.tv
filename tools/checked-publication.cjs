'use strict';

const fs = require('node:fs');
const path = require('node:path');

const targets = new Map([
  ['data/availability.json', 16 * 1024 * 1024],
  ['kids/artwork.json', 2 * 1024 * 1024],
  ['trending/this-week/index.html', 4 * 1024 * 1024],
  ['artifacts/live-smoke/report.json', 16 * 1024 * 1024]
]);

function validateReportOrCatalog(relative, value) {
  if (relative === 'artifacts/live-smoke/report.json') {
    const lists = ['screens','checks','errors','warnings','liveAnswers','runtimeErrorSources'];
    if (!lists.every(key => Array.isArray(value[key])) ||
        !value.checks.every(row => typeof row?.check === 'string') ||
        !value.errors.every(error => typeof error === 'string'))
      throw Error('Invalid smoke report');
    return;
  }
  if (!value.titles || typeof value.titles !== 'object' || Array.isArray(value.titles) ||
      !Object.keys(value.titles).length) throw Error('Expected a title catalog');
  for (const [title, row] of Object.entries(value.titles)) {
    if (!title.trim() || !row || typeof row !== 'object') throw Error('Invalid title record');
    if (relative === 'data/availability.json') {
      if (!Number.isSafeInteger(row.tmdbId) || row.tmdbId <= 0) throw Error('Missing title ID');
      for (const [country, region] of Object.entries(row.regions || {})) {
        const link = new URL(region.link);
        const watch = /^\/(movie|tv)\/(\d+)(?:-[^/]+)?\/watch\/?$/.exec(link.pathname);
        if (link.origin !== 'https://www.themoviedb.org' || link.username || link.password ||
            !watch || watch[1] !== row.kind || Number(watch[2]) !== row.tmdbId ||
            link.hash || link.search !== '?locale=' + country ||
            !['BR','US','GB','PT'].includes(country)) throw Error('Invalid regional provider URL');
        for (const field of ['stream','rent','buy','free','ads']) {
          const labels = region[field];
          if (labels !== undefined && (!Array.isArray(labels) || labels.length > 300 ||
              labels.some(s => typeof s !== 'string' || !s.trim() || s.length > 256 || /[\u0000-\u001f\u007f<>]/.test(s))))
            throw Error('Invalid provider label');
        }
      }
    } else {
      const poster = new URL(row.poster);
      const sourceMatches = (row.source === 'TMDB' && poster.hostname === 'image.tmdb.org' && /^\/t\/p\/(w\d+|original)\/[\w.-]+$/.test(poster.pathname)) ||
        (row.source === 'TVMaze' && poster.hostname === 'static.tvmaze.com' && poster.pathname.startsWith('/uploads/images/')) ||
        (row.source === 'Apple' && /^is[1-5]-ssl\.mzstatic\.com$/.test(poster.hostname) && poster.pathname.startsWith('/image/'));
      if (!sourceMatches || poster.protocol !== 'https:' || poster.port || poster.username || poster.password ||
          poster.href.length > 2048 || !/\.(?:jpe?g|png|webp)$/i.test(poster.pathname))
        throw Error('Unexpected artwork provider');
    }
  }
}

function checkTrendingPage(html) {
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM(html);
  try {
    const doc = dom.window.document;
    const cards = [...doc.querySelectorAll('article.trend-card')];
    if (cards.length < 12 || cards.length > 40) throw Error('Invalid trending card count');
    for (const card of cards) {
      if (!card.querySelector('h2 a') || !card.querySelector('img') ||
          card.querySelector('script,iframe,object,embed,form,style')) throw Error('Invalid trending card');
      for (const node of [card, ...card.querySelectorAll('*')]) {
        if (node.getAttributeNames().some(name => /^on/i.test(name))) throw Error('Unexpected event handler');
      }
      for (const img of card.querySelectorAll('img')) {
        const src = img.getAttribute('src') || '';
        if (img.hasAttribute('srcset') || (!/^\/assets\/music-videos\/[\w-]{11}\.jpg$/.test(src) &&
            !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[\w.-]+\.(?:jpeg|jpg|png|webp)$/i.test(src)))
          throw Error('Unexpected trending poster');
      }
      for (const link of card.querySelectorAll('a')) {
        const url = link.getAttribute('href') || '';
        if (!url.startsWith('/discover.html?q=') && !/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(url))
          throw Error('Unexpected trending destination');
      }
    }
  } finally { dom.window.close(); }
}

// Validate a private snapshot before opening the staging file. The caller can
// reuse its download buffer without changing bytes that passed validation.
function publicationBytes(relative, data) {
  if (/^assets\/music-videos\/[\w-]{11}\.jpg$/.test(relative)) {
    if (!validThumbnail(data)) throw Error('Invalid music video thumbnail');
    const snapshot = Uint8Array.from(data);
    if (!validFrame(Buffer.from(snapshot.buffer))) throw Error('Invalid music video thumbnail');
    return snapshot;
  } else {
    const limit = targets.get(relative);
    if (!limit || typeof data !== 'string' || !data || Buffer.byteLength(data) > limit)
      throw Error('Unexpected publication path or size');
    if (relative.endsWith('.json')) {
      const value = JSON.parse(data);
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw Error('Expected a JSON object');
      validateReportOrCatalog(relative, value);
      // Re-serialize the validated structure, preserving the publisher's formatting.
      const newline = data.endsWith('\n') ? '\n' : '';
      data = JSON.stringify(value, null, 2) + newline;
      data = data.replace(/</g, '\\u003c');
    } else {
      if (!/^<!doctype html>/i.test(data) || !/<\/html>\s*$/i.test(data)) throw Error('Incomplete trending page');
      checkTrendingPage(data);
    }
    const bytes = new TextEncoder().encode(data);
    if (bytes.length > limit) throw Error('Publication exceeds size limit');
    return bytes;
  }
}

// Stage beside the destination so failures preserve the last good file and a
// pre-existing link at the destination can never be followed during the write.
function publish(root, relative, data) {
  const bytes = publicationBytes(relative, data);
  const base = fs.realpathSync(root);
  const output = path.join(base, relative);
  const parent = path.dirname(output);
  if (fs.realpathSync(parent) !== parent) throw Error('Unexpected output directory alias');
  const staging = fs.mkdtempSync(path.join(parent, '.matchapp-publish-'));
  const temporary = path.join(staging, 'content');
  try {
    fs.writeFileSync(temporary, bytes, {flag: 'wx', mode: relative.startsWith('artifacts/') ? 0o600 : 0o644});
    fs.renameSync(temporary, output);
  } finally {
    fs.rmSync(staging, {recursive: true, force: true});
  }
}

// Inspect every scan, including progressive JPEGs. A second image or trailing
// data after an early end marker must not pass just because the last bytes match.
function validFrame(bytes) {
  if (!validThumbnail(bytes)) return false;
  let framed = false, scanned = false;
  for (let i = 2; i < bytes.length;) {
    if (bytes[i++] !== 0xff) return false;
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (marker === 0xd9) return scanned && i === bytes.length;
    if (i + 2 > bytes.length || marker === 0 || marker === 0xd8) return false;
    const length = bytes.readUInt16BE(i);
    if (length < 2 || i + length > bytes.length - 2) return false;
    if (marker === 0xda) {
      if (!framed || length < 8 || length !== 6 + 2 * bytes[i + 2]) return false;
      i += length;
      const start = i;
      while (i < bytes.length) {
        if (bytes[i] !== 0xff) { i++; continue; }
        const next = bytes[i + 1];
        if (next === 0 || (next >= 0xd0 && next <= 0xd7)) { i += 2; continue; }
        break;
      }
      if (i === start) return false;
      scanned = true;
      continue;
    }
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (framed || length < 11 || length !== 8 + 3 * bytes[i + 7]) return false;
      const height = bytes.readUInt16BE(i + 3), width = bytes.readUInt16BE(i + 5);
      if (!height || !width || width > 4096 || height > 4096) return false;
      framed = true;
    }
    i += length;
  }
  return false;
}

function validThumbnail(data) {
  return Buffer.isBuffer(data) && data.length >= 3000 && data.length <= 2 * 1024 * 1024 &&
    data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff &&
    data.at(-2) === 0xff && data.at(-1) === 0xd9;
}

module.exports = {publish, validThumbnail};
