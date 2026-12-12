'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stagePages } = require('../tools/stage-pages.cjs');

test('Pages preserves app routes and domain files without shipping development sources', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const root = path.join(dir, 'repo');
    const out = path.join(dir, 'site');
    fs.mkdirSync(out);

    const runtime = ['index.html', 'CNAME', '.nojekyll', '.well-known/assetlinks.json',
        'sitemap.xml', 'robots.txt', 'deployment-sha.txt', 'together.html', 'together.js',
        'jonas/jonas.js', 'sw.js', 'patches/reference-header.css', 'br/example/index.html', 'assets/movie.webp', 'app-ads.txt'];
    const internal = ['.git/config', '.github/workflows/ci.yml', 'node_modules/lib/index.js',
        'tools/preview.js', 'docs/guide.md', 'supabase/migrations/test.sql', 'tests/spec.cjs',
        'reports/run.log', 'README.md', 'package-lock.json', 'assets/.env.local'];
    for (const file of [...runtime, ...internal]) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), file);
    }

    assert.throws(() => stagePages(root, path.join(root, 'site')), /outside/);
    stagePages(root, out);
    for (const file of runtime) assert.equal(fs.readFileSync(path.join(out, file), 'utf8'), file);
    for (const file of internal) assert.equal(fs.existsSync(path.join(out, file)), false, file);
    assert.throws(() => stagePages(root, out), /empty/);
});
