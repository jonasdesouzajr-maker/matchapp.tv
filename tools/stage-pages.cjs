'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Runtime URLs are rooted in the checkout. Keep those paths, without shipping
// the test installation, database sources, build tooling or internal reports.
const developmentOnly = new Set([
    'android-studio', 'artifacts', 'docs', 'node_modules', 'ops',
    'reports', 'supabase', 'tests', 'tools', 'package.json', 'package-lock.json',
    'vercel.json', 'wrangler.toml', 'wrangler.jsonc', 'audit-results.json', 'search-audit-results.json'
]);

function stagePages(root, output) {
    const inside = path.relative(root, output);
    if (!inside || inside === '..' || (!inside.startsWith('..' + path.sep) && !path.isAbsolute(inside))) {
        throw new Error('Pages output must be outside the checkout');
    }
    if (fs.readdirSync(output).length) throw new Error('Pages output must be empty');

    for (const name of fs.readdirSync(root)) {
        if (name.startsWith('.') && !['.nojekyll', '.well-known'].includes(name)) continue;
        if (developmentOnly.has(name) || /\.(?:md|log|patch)$/i.test(name)) continue;
        fs.cpSync(path.join(root, name), path.join(output, name), {
            recursive: true,
            filter(file) {
                const base = path.basename(file);
                if (base === 'node_modules' || base === '.git' || /^\.env(?:\.|$)/.test(base)) return false;
                if (fs.lstatSync(file).isSymbolicLink()) throw new Error('Unexpected symlink in ' + name);
                return true;
            }
        });
    }

    require('./launch-assets.cjs').stampLaunchAssets(output);

    for (const file of ['index.html', 'CNAME', '.nojekyll', 'sitemap.xml', 'robots.txt',
        'deployment-sha.txt', 'together.html', 'together.js', 'jonas/jonas.js', 'sw.js']) {
        if (!fs.statSync(path.join(output, file)).isFile()) throw new Error('Missing ' + file);
    }
}

if (require.main === module) {
    const output = fs.mkdtempSync(path.join(os.tmpdir(), 'matchapp-pages-'));
    stagePages(path.resolve(__dirname, '..'), output);
    console.log(output);
}

module.exports = { stagePages };
