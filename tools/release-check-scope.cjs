'use strict';

const fs = require('node:fs');
const {spawnSync} = require('node:child_process');

// A regression checks these lists against the same workflows’ main-push filters.
const filters = {
  matching: [
    'latest-news.js',
    'news-ui.js',
    'news-ui.css',
    'news/**',
    'tools/refresh-news-rss.js',
    'tools/news-discovery-browser-check.cjs',
    'supabase/functions/regional-news-rss/**',
    'kids/kids.js',
    'kids/index.html',
    'tests/**',
    'tools/live-production-deep-matching.cjs',
    'tools/live-production-smoke.cjs',
    'tools/deployment-marker.cjs',
    'tools/sync-catalog-media.js',
    'tools/fetch-availability.js',
    'discover.js',
    'discover.html',
    'index.html',
    'app-updates.js',
    'tools/mobile-runtime-smoke.cjs',
    'supabase/functions/gemini-proxy/index.ts',
    'supabase/functions/gemini-proxy/openai-primary.ts',
    'supabase/functions/gemini-proxy/openrouter-backup.ts',
    'supabase/functions/gemini-proxy/groq-backup.ts',
    '.github/workflows/matching-ai-triple-audit.yml'
  ],
  android: [
    'android-studio/**',
    '.github/workflows/android-validation.yml'
  ],
  codeql: [
    '**/*.js',
    '**/*.jsx',
    '**/*.ts',
    '**/*.tsx',
    '**/*.mjs',
    '**/*.cjs',
    '**/*.mts',
    '**/*.cts',
    '**/*.html',
    '**/package.json',
    '**/package-lock.json',
    '.github/workflows/codeql.yml'
  ]
};

function planChecks(eventName, event, cwd = '.') {
  const pull = eventName === 'pull_request';
  if (!pull && eventName !== 'merge_group') throw new Error('Expected a PR or merge group');
  const base = pull ? event.pull_request?.base?.sha : event.merge_group?.base_sha;
  const head = pull ? event.pull_request?.head?.sha : event.merge_group?.head_sha;
  const baseRef = pull ? event.pull_request?.base?.ref : event.merge_group?.base_ref;
  if (!/^[0-9a-f]{40}$/.test(base || '') || !/^[0-9a-f]{40}$/.test(head || '') || !baseRef) {
    throw new Error('Missing exact base/head commits or base branch');
  }
  const main = baseRef === 'main' || baseRef === 'refs/heads/main';
  // PR path filters use a three-dot diff. A merge group supplies its actual
  // base and integrated head. Disabling rename detection checks both pathnames.
  const range = base + (pull ? '...' : '..') + head;
  const result = {};
  for (const [job, paths] of Object.entries(filters)) {
    if (job !== 'matching' && !main) {
      result[job] = false;
      continue;
    }
    const diff = spawnSync('git', ['diff', '--quiet', '--no-ext-diff', '--no-renames', range, '--',
      ...paths.map(path => ':(top,glob)' + path)], {cwd, encoding: 'utf8'});
    if (diff.error || (diff.status !== 0 && diff.status !== 1)) {
      throw new Error('Cannot compare ' + range + ' for ' + job + ': ' + (diff.error || diff.stderr));
    }
    result[job] = diff.status === 1;
  }
  return result;
}

function verifyChecks(eventName, needs) {
  const candidate = eventName === 'pull_request' || eventName === 'merge_group';
  if (!candidate && eventName !== 'push' && eventName !== 'workflow_dispatch') {
    throw new Error('Unsupported validation event ' + eventName);
  }
  function expect(job, result) {
    if (needs[job]?.result !== result) {
      throw new Error(job + ': expected ' + result + ', got ' + (needs[job]?.result || 'missing'));
    }
  }
  expect('website', 'success');
  expect('scope', candidate ? 'success' : 'skipped');
  expect('adsense', candidate ? 'success' : 'skipped');
  for (const job of Object.keys(filters)) {
    const planned = needs.scope.outputs?.[job];
    if (candidate && planned !== 'true' && planned !== 'false') {
      throw new Error('Missing or invalid path decision for ' + job);
    }
    expect(job, candidate && planned === 'true' ? 'success' : 'skipped');
  }
}

module.exports = {filters, planChecks, verifyChecks};
if (require.main === module) {
  const eventName = process.env.GITHUB_EVENT_NAME;
  if (process.argv[2] === 'plan') {
    const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const checks = planChecks(eventName, event);
    for (const [name, required] of Object.entries(checks)) {
      console.log(name + ': ' + (required ? 'required' : 'outside changed paths'));
      fs.appendFileSync(process.env.GITHUB_OUTPUT, name + '=' + required + '\n');
    }
  } else if (process.argv[2] === 'verify') {
    verifyChecks(eventName, JSON.parse(process.env.CHECK_RESULTS));
  } else {
    throw new Error('Expected plan or verify');
  }
}
