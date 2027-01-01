#!/usr/bin/env node
/* ============================================================
   Rebuild sitemap.xml from the core pages plus whatever the generators
   actually produced.

   Reads generator-owned URL manifests for catalog sections. The curated news hub
   is indexable; RSS-derived source wrappers stay out of the canonical sitemap until
   they contain substantial original MatchApp editorial content.

   Run: node tools/update-sitemap.js
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { randomUUID } = require('crypto');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://matchapp.tv';

const CORE = [
    ...['music-discovery','trending/first-episodes','trending/movie-night'].flatMap(path =>
        ['', 'pt-br/'].map(locale => ({ loc: `${SITE}/${path}/${locale}`, freq:'monthly', pri:'0.8' }))),
    { loc: `${SITE}/guides/netflix-weekly-top-movie-series-by-country-december-2026/`, freq: 'monthly', pri: '0.8', lastmod: '2026-12-14T00:00:00+00:00' },
    { loc: `${SITE}/guides/filmes-series-em-alta-dezembro-2026/`, freq: 'monthly', pri: '0.8', lastmod: '2026-12-14T00:00:00+00:00' },
    { loc: `${SITE}/guides/michael-caine-christopher-nolan-movies/`, freq: 'monthly', pri: '0.8', lastmod: '2026-12-02T00:00:00+00:00' },
    { loc: `${SITE}/guides/filmes-michael-caine-christopher-nolan/`, freq: 'monthly', pri: '0.8', lastmod: '2026-12-02T00:00:00+00:00' },
    { loc: `https://matchapp.tv/guides/what-to-watch-singapore/`, freq: 'monthly', pri: '0.8', lastmod: '2026-11-30T00:00:00+00:00' },
    { loc: `https://matchapp.tv/guides/thanksgiving-streaming-trends-2026/`, freq: 'monthly', pri: '0.8', lastmod: '2026-11-25T00:00:00+00:00' },
    { loc: `https://matchapp.tv/guides/filmes-series-em-alta-novembro-2026/`, freq: 'monthly', pri: '0.8', lastmod: '2026-11-25T00:00:00+00:00' },
    { loc: `${SITE}/founder/`, freq: 'monthly', pri: '0.6' },
    { loc: `${SITE}/streaming/`, freq: "monthly", pri: "0.7" },
    { loc: `${SITE}/guides/choose-what-to-watch/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/guides/what-to-watch-when-you-disagree/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/watch-night/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/links/`, freq: 'monthly', pri: '0.7' },
    { loc: `${SITE}/pt-br/noite-de-filme/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/pt-br/ccxp-2026/`, freq: 'weekly', pri: '0.7' },
    { loc: `${SITE}/guides/streaming-device-discovery/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/explore.html`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/how-it-works.html`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/music.html`, freq: 'daily', pri: '0.8' },
    { loc: `${SITE}/guides/coffee-music-tv-trends-september-30-2026/`, freq: 'monthly', pri: '0.7' },
    { loc: `${SITE}/guides/streaming-music-books-october-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/guides/what-to-watch-october-9-12-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/`,                         freq: 'daily',   pri: '1.0' },
    { loc: `${SITE}/trending/this-week/`,   freq: 'daily',   pri: '0.8' },
    { loc: `${SITE}/discover.html`,            freq: 'daily',   pri: '0.9' },
    { loc: `${SITE}/jonas/`,                   freq: 'weekly',  pri: '0.9' },
    { loc: `${SITE}/anime.html`,                freq: 'daily',   pri: '0.8' },
    { loc: `${SITE}/ebooks/`,                   freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/cooking/`,                 freq: 'weekly',  pri: '0.7' },
    { loc: `${SITE}/guides/worldwide-entertainment-discovery/`, freq: 'monthly', pri: '0.8' },
    { loc: `${SITE}/au/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/br/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/us/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/uk/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/ca/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/jp/`,                      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/guides/what-to-watch-september-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/guides/global-music-september-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/guides/books-september-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/guides/filmes-series-em-alta-brasil-setembro-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/guides/peliculas-series-tendencia-mexico-septiembre-2026/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/collections/indian-cinema/`,    freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/collections/mexican-series-films/`, freq: 'weekly', pri: '0.8' },
    { loc: `${SITE}/android/`,                  freq: 'weekly',  pri: '0.6' },
    { loc: `${SITE}/desktop/windows.html`,      freq: 'weekly',  pri: '0.6' },
    { loc: `${SITE}/desktop/macos.html`,        freq: 'weekly',  pri: '0.6' },
    { loc: `${SITE}/kids/`,                    freq: 'weekly',  pri: '0.9' },
    { loc: `${SITE}/featured/a-gata-comeu/`,   freq: 'weekly',  pri: '0.8', lastmod: '2026-10-15T00:00:00+00:00' },
    { loc: `${SITE}/featured/american-horror-story-13/`, freq: 'weekly', pri: '0.8', lastmod: '2026-12-12T00:00:00+00:00' },
    { loc: `${SITE}/featured/antartida/`,     freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/featured/this-week/`,    freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/updates.html`,              freq: 'monthly', pri: '0.7' },
    { loc: `${SITE}/together.html`,             freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/pricing/pricing.html`,      freq: 'weekly',  pri: '0.8' },
    { loc: `${SITE}/events-archive.html`,       freq: 'weekly',  pri: '0.6' },
    { loc: `${SITE}/about.html`,                freq: 'monthly', pri: '0.5' },
    { loc: `${SITE}/contact.html`,              freq: 'monthly', pri: '0.4' },
    { loc: `${SITE}/accessibility/`,            freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/privacy.html`,              freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/terms.html`,                freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/cookies.html`,              freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/copyright.html`,            freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/termos.html`,               freq: 'monthly', pri: '0.3' },
    { loc: `${SITE}/privacidade.html`,          freq: 'monthly', pri: '0.3' },
];

function readList(file) {
    const p = path.join(ROOT, 'tools', file);
    if (!fs.existsSync(p)) return [];
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return []; }
}

function readObject(file) {
    const value = readList(file);
    return value && !Array.isArray(value) && typeof value === 'object' ? value : {};
}

function newsUrlsFromDisk() {
    return [`${SITE}/news/`];
}

function validLastmod(value, fallback) {
    if (!value) return fallback;
    const d = new Date(value);
    if (Number.isNaN(d.valueOf())) return fallback;
    return d.toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

function readOptional(file) {
    try { return fs.readFileSync(file, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function writeChanged(file, content, previous) {
    if (content === previous) return;
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
        fs.writeFileSync(temporary, content, {encoding:'utf8', flag:'wx'});
        fs.renameSync(temporary, file);
    } finally {
        try { fs.unlinkSync(temporary); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
}

function fileForUrl(loc) {
    try {
        const u = new URL(loc);
        let p = decodeURIComponent(u.pathname);
        if (p === '/') return 'index.html';
        p = p.replace(/^\//, '');
        return p.endsWith('/') ? p + 'index.html' : p;
    } catch (_) {
        return null;
    }
}

function gitLastmodForUrl(loc, fallback, publishedLastmod, sitemapRevision) {
    const rel = fileForUrl(loc);
    if (!rel) return fallback;
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return fallback;
    try {
        const dirty = execFileSync('git', ['status', '--porcelain', '--', rel], {cwd:ROOT, encoding:'utf8'}).trim();
        if (dirty) return fallback;
        // Keep the real published render date when this page's contents did not
        // change since that sitemap, including later updates to unrelated URLs.
        if (publishedLastmod && sitemapRevision) {
            try {
                execFileSync('git', ['diff', '--quiet', sitemapRevision, 'HEAD', '--', rel], {cwd:ROOT, stdio:'ignore'});
                return validLastmod(publishedLastmod, fallback);
            } catch (error) { if (error.status !== 1) throw error; }
        }
        // The brand workflow only normalizes existing HTML presentation.
        // Preserve the published render date if that is the only later commit.
        const range = publishedLastmod && sitemapRevision ? [`${sitemapRevision}..HEAD`] : [];
        const iso = execFileSync('git', [
            'log', '-1', '--format=%cI', '--invert-grep',
            '--grep=^Normalize public MatchApp branding \\[brand-normalized\\]$',
            ...range, '--', rel
        ], {cwd:ROOT, encoding:'utf8'}).trim();
        return validLastmod(iso || publishedLastmod, fallback);
    } catch (_) {
        return fallback;
    }
}

function main() {
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    const sitemapPath = path.join(ROOT, 'sitemap.xml');
    const sitemapIndexPath = path.join(ROOT, 'sitemaps.xml');
    const previousXml = readOptional(sitemapPath);
    const previousIndex = readOptional(sitemapIndexPath);
    const publishedDates = new Map([...String(previousXml || '').matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(match => [match[1], match[2]]));
    let sitemapRevision = '';
    try { sitemapRevision = execFileSync('git', ['log', '-1', '--format=%H', '--', 'sitemap.xml'], {cwd:ROOT, encoding:'utf8', stdio:['ignore','pipe','ignore']}).trim(); }
    catch (_) { /* Source archives without Git retain the existing date fallback. */ }
    const seo   = readList('seo-urls.json').map(loc => ({ loc, freq: 'weekly', pri: '0.7' }));
    const watch = readList('watch-urls.json').map(loc => ({loc,freq:'weekly',pri:loc.endsWith('/where-to-watch/')?'0.8':'0.6'}));

    const kidsMeta = readObject('kids-sitemap-meta.json');
    const kids  = readList('kids-urls.json').map(loc => ({
        loc,
        freq:'weekly',
        pri:loc.endsWith('/nostalgia/')?'0.7':'0.6',
        lastmod:validLastmod(kidsMeta[loc], '2026-09-17T00:00:00+00:00')
    }));

    const events= readList('event-urls.json').map(loc => ({loc,freq:'weekly',pri:'0.7'}));
    const roku  = readList('roku-urls.json').map(loc => ({loc,freq:'weekly',pri:'0.7'}));
    const plusSbt = readList('plus-sbt-urls.json').map(loc => ({loc,freq:'weekly',pri:'0.8'}));

    const newsMeta = readObject('news-sitemap-meta.json');
    const news  = newsUrlsFromDisk().map(loc => ({
        loc,
        freq: loc.endsWith('/news/') ? 'hourly' : 'daily',
        pri: loc.endsWith('/news/') ? '0.8' : '0.6',
        lastmod: newsMeta[loc] ? validLastmod(newsMeta[loc], now) : undefined
    }));

    const awareness = readList('awareness-urls.json').map(loc => ({loc,freq:'weekly',pri:'0.6'}));

    const channels = readList('discovery-channel-urls.json').map(loc => ({loc, freq:'monthly', pri:'0.7'}));
    const halloween = readList('halloween-urls.json').map(loc => ({loc, freq:'weekly', pri:'0.8'}));
    const usTrends = readList('us-trends-urls.json').map(loc => ({loc, freq:'monthly', pri:'0.8'}));
    const tonight = readList('tonight-edition-urls.json').map(loc => ({loc, freq:'monthly', pri:'0.8'}));
    const all = [...channels, ...halloween, ...usTrends, ...tonight, ...CORE, ...seo, ...watch, ...kids, ...events, ...roku, ...plusSbt, ...news, ...awareness];
    const seen = new Set();
    const unique = all.filter(u => (seen.has(u.loc) ? false : seen.add(u.loc)));

    const body = unique.map(u => {
        const lastmod = u.lastmod || gitLastmodForUrl(u.loc, now, publishedDates.get(u.loc), sitemapRevision);
        return `    <url>\n        <loc>${u.loc}</loc>\n        <lastmod>${lastmod}</lastmod>\n        <changefreq>${u.freq}</changefreq>\n        <priority>${u.pri}</priority>\n    </url>`;
    }).join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
    // The index records a sitemap change, not the time of an unchanged check.
    const indexLastmod = previousXml === xml
        ? validLastmod(previousIndex?.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1], now)
        : now;
    const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>https://matchapp.tv/sitemap.xml</loc>
    <lastmod>${indexLastmod}</lastmod>
  </sitemap>
</sitemapindex>
`;
    writeChanged(sitemapPath, xml, previousXml);
    writeChanged(sitemapIndexPath, indexXml, previousIndex);

    console.log(`sitemap.xml: ${unique.length} URLs (${kids.length} kids, ${news.length} news, ${awareness.length} awareness)`);
}

main();
