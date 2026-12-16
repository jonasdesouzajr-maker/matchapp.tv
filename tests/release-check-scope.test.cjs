'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {filters, planChecks, verifyChecks} = require('../tools/release-check-scope.cjs');

function readWorkflow(name) {
  return fs.readFileSync(path.join(__dirname, '../.github/workflows', name + '.yml'), 'utf8').replace(/\r\n/g, '\n');
}

test('the required gate owns each applicable check once and uses its existing push path policy', () => {
  const main = readWorkflow('site-validation');
  const jobs = {matching: 'matching-ai-triple-audit', android: 'android-validation', codeql: 'codeql', adsense: 'adsense-lock'};
  for (const [job, file] of Object.entries(jobs)) {
    const workflow = readWorkflow(file);
    assert.match(workflow, /^  workflow_call:/m);
    assert.doesNotMatch(workflow, /^  pull_request:/m);
    assert.match(workflow, /^  push:/m);
    assert.match(workflow, /^  workflow_dispatch:/m);
    const definition = main.split('\n  ' + job + ':\n')[1].split(/\n  [\w-]+:\n/)[0];
    assert.ok(definition.includes('uses: ./.github/workflows/' + file + '.yml'));
    if (job !== 'adsense') {
      assert.ok(definition.includes("if: needs.scope.outputs." + job + " == 'true'"));
      const declared = workflow.match(/^  push:\n([\s\S]*?)(?=^  [\w-]+:)/m)[1];
      const paths = declared.split('    paths:\n')[1].trimEnd().split('\n');
      assert.deepEqual(paths, filters[job].map(pattern => "      - '" + pattern + "'"));
    }
    if (job === 'codeql') assert.match(definition, /permissions:\n      actions: read\n      contents: read\n      security-events: write/);
  }
  assert.equal((main.match(/security-events: write/g) || []).length, 1);
  assert.match(main, /if: always\(\)\n    needs: \[website, scope, matching, android, codeql, adsense\]/);
  assert.match(main, /CHECK_RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
  const matching = readWorkflow(jobs.matching);
  assert.match(matching, /Serve the checked-out merge candidate[^\n]*\n        if: github.event_name == 'pull_request' \|\| github.event_name == 'merge_group'/);
  assert.ok(matching.includes('MATCHAPP_TEST_BASE=http://127.0.0.1:8899'));
});

test('full Git differences count deletions and both sides of renames and use the right base on PRs and merge groups', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'matchapp-check-scope-'));
  t.after(() => fs.rmSync(cwd, {recursive: true, force: true}));
  const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8'}).trim();
  const put = (name, value) => {
    fs.mkdirSync(path.dirname(path.join(cwd, name)), {recursive: true});
    fs.writeFileSync(path.join(cwd, name), value);
  };
  const commit = message => {
    git('add', '-A');
    git('commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-qb', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.test');
  put('news/archive/item.txt', 'renamed');
  put('deep/.hidden/retired.cjs', 'deleted');
  const initial = commit('initial');
  git('switch', '-qc', 'candidate');
  put('docs/readme.md', 'docs');
  const docs = commit('docs');
  git('switch', '-q', 'main');
  put('android-studio/app/build.gradle', 'main-only');
  const latestMain = commit('main advanced');
  const pr = (base, head, ref = 'main') => planChecks('pull_request', {pull_request: {base: {sha: base, ref}, head: {sha: head}}}, cwd);
  const group = (base_sha, head_sha, base_ref = 'refs/heads/main') => planChecks('merge_group', {merge_group: {base_sha, head_sha, base_ref}}, cwd);
  assert.deepEqual(pr(latestMain, docs), {matching: false, android: false, codeql: false});
  git('switch', '-q', 'candidate');
  fs.renameSync(path.join(cwd, 'news/archive/item.txt'), path.join(cwd, 'docs/item.txt'));
  fs.unlinkSync(path.join(cwd, 'deep/.hidden/retired.cjs'));
  const removed = commit('move and delete');
  assert.deepEqual(pr(latestMain, removed), {matching: true, android: false, codeql: true});
  assert.deepEqual(pr(latestMain, removed, 'feature'), {matching: true, android: false, codeql: false});
  git('switch', '-q', 'main');
  git('merge', '--no-ff', '--no-edit', 'candidate');
  const merged = git('rev-parse', 'HEAD');
  assert.deepEqual(group(latestMain, merged), {matching: true, android: false, codeql: true});
  assert.deepEqual(group(initial, merged), {matching: true, android: true, codeql: true});
  assert.deepEqual(group(initial, merged, 'main'), group(initial, merged));
  put('package.json', '{}');
  assert.deepEqual(group(merged, commit('root package')), {matching: false, android: false, codeql: true});
  assert.throws(() => group('0'.repeat(40), merged), /Cannot compare/);
  assert.throws(() => group(null, merged), /Missing/);
});

test('a merged check requires a real success for every selected job and a valid scope', () => {
  const good = {website: {result: 'success'}, adsense: {result: 'success'}, scope: {
    result: 'success', outputs: {android: 'false', matching: 'true', codeql: 'true'}},
    android: {result: 'skipped'}, matching: {result: 'success'}, codeql: {result: 'success'}};
  for (const event of ['pull_request', 'merge_group']) {
    assert.doesNotThrow(() => verifyChecks(event, good));
    for (const job of ['website', 'scope', 'adsense', 'matching', 'codeql']) {
      for (const result of ['failure', 'cancelled', 'skipped', undefined]) {
        const needs = structuredClone(good);
        needs[job].result = result;
        assert.throws(() => verifyChecks(event, needs), new RegExp(job));
      }
    }
    const missing = structuredClone(good);
    delete missing.scope.outputs.android;
    assert.throws(() => verifyChecks(event, missing), /decision for android/);
    missing.scope.outputs.android = 'true';
    assert.throws(() => verifyChecks(event, missing), /android: expected success/);
  }
  const direct = Object.fromEntries(Object.keys(good).map(job => [job, {result: job === 'website' ? 'success' : 'skipped'}]));
  for (const event of ['workflow_dispatch', 'push']) {
    assert.doesNotThrow(() => verifyChecks(event, direct));
    assert.throws(() => verifyChecks(event, {...direct, website: {result: 'skipped'}}), /website/);
  }
  assert.throws(() => verifyChecks('schedule', direct), /Unsupported/);
});

test('new independent PR and merge-queue checks must be wired into the required workflow', () => {
  function candidateTrigger(source) {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const start = lines.findIndex(line => /^(?:on|'on'|"on")\s*:/.test(line));
    assert.ok(start >= 0, 'Cannot identify workflow triggers');
    const trigger = [lines[start]];
    for (const line of lines.slice(start + 1)) {
      if (/^[^\s#]/.test(line)) break;
      trigger.push(line);
    }
    const declaration = trigger.join('\n').replace(/#[^\n]*/g, '');
    assert.doesNotMatch(declaration, /(?:^|\s)[&*][a-zA-Z_]/, 'Declare workflow triggers directly so their coverage is reviewable');
    return /\b(?:pull_request|merge_group)\b/.test(declaration);
  }
  for (const source of ['on: [push, merge_group]', '"on": {pull_request: {}}', 'on:\n  - pull_request']) {
    assert.equal(candidateTrigger(source), true);
  }
  const workflows = path.join(__dirname, '../.github/workflows');
  const owners = fs.readdirSync(workflows).filter(name => /\.ya?ml$/i.test(name))
    .filter(name => candidateTrigger(fs.readFileSync(path.join(workflows, name), 'utf8')));
  assert.deepEqual(owners, ['site-validation.yml'],
    'Call each applicable candidate check from site-validation.yml and include its outcome in the required gate');
});
