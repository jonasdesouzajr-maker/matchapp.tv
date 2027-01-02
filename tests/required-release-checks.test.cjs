'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {verifyReleaseChecks} = require('../tools/verify-release-checks.cjs');

function readWorkflow(name) {
  return fs.readFileSync(path.join(__dirname, '../.github/workflows', name + '.yml'), 'utf8').replace(/\r\n/g, '\n');
}

test('every PR, queue, main push and publisher dispatch runs all six real jobs once', () => {
  const gate = readWorkflow('site-validation');
  const triggered = gate.split('permissions:')[0];
  assert.match(triggered, /  push:\n    branches: \[main,/);
  for (const event of ['pull_request', 'merge_group', 'workflow_dispatch']) {
    assert.ok(triggered.includes('  ' + event + ':\n'));
  }
  assert.doesNotMatch(triggered, /paths|branches-ignore/);
  assert.doesNotMatch(gate, /^concurrency:/m);
  const jobs = {matching: 'matching-ai-triple-audit', android: 'android-validation', codeql: 'codeql', adsense: 'adsense-lock'};
  for (const [job, name] of Object.entries(jobs)) {
    const caller = gate.split('\n  ' + job + ':\n')[1].split(/\n  [\w-]+:\n/)[0];
    assert.ok(caller.includes('uses: ./.github/workflows/' + name + '.yml'));
    assert.doesNotMatch(caller, /^    (?:needs|if|continue-on-error):/m);
    if (job === 'codeql') assert.match(caller, /permissions:\n      actions: read\n      contents: read\n      security-events: write/);
    const workflow = readWorkflow(name);
    assert.match(workflow, /^  workflow_call:/m);
    assert.match(workflow, /^  workflow_dispatch:/m);
    assert.doesNotMatch(workflow, /^  (?:pull_request|merge_group):|^concurrency:|^    (?:if|continue-on-error):/m);
    if (job === 'adsense') {
      assert.match(workflow, /branches-ignore: \[main, fix\/stability-premium-ui, fix\/content-bot-retry\]/);
      assert.match(workflow, /tags: \['\*\*'\]/);
    } else {
      assert.doesNotMatch(workflow, /^  push:/m);
    }
    if (job === 'android') assert.ok(caller.includes('release_candidate: true'));
    if (job === 'matching') assert.ok(caller.includes("release_candidate: ${{ github.event_name != 'push' || github.ref != 'refs/heads/main' }}"));
  }
  const supabase = gate.split('\n  supabase:\n')[1].split('\n  website:\n')[0];
  assert.doesNotMatch(supabase, /^\s*(?:needs|if|continue-on-error):/m);
  assert.doesNotMatch(supabase, /secrets\./);
  assert.match(supabase, /run: python3 tools\/check-supabase\.py/);
  assert.match(supabase, /run: node --test tests\/catalog-vibe-lab\.test\.cjs/);
  const website = gate.split('\n  website:\n')[1].split('\n  validate:\n')[0];
  assert.doesNotMatch(website, /^    (?:needs|if|continue-on-error):/m);
  assert.match(gate, /if: always\(\)\n    needs: \[website, matching, android, codeql, adsense, supabase\]/);
  assert.match(gate, /CHECK_RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
  const matching = readWorkflow('matching-ai-triple-audit');
  assert.match(matching, /CANDIDATE_SITE: .*inputs\.release_candidate \|\| startsWith/);
  assert.match(matching, /PRODUCTION_SITE: .* !inputs\.release_candidate && github\.ref == 'refs\/heads\/main'/);
  assert.match(matching, /Serve the checked-out merge candidate[^\n]*\n        if: env.CANDIDATE_SITE == 'true'/);
  assert.ok(matching.includes('MATCHAPP_TEST_BASE=http://127.0.0.1:8899'));
});

test('a release requires six successes and fails on missed, skipped, cancelled or red checks', () => {
  const jobs = ['website', 'matching', 'android', 'codeql', 'adsense', 'supabase'];
  const good = Object.fromEntries(jobs.map(job => [job, {result: 'success'}]));
  assert.doesNotThrow(() => verifyReleaseChecks(good));
  for (const job of jobs) {
    for (const result of ['failure', 'cancelled', 'skipped', 'neutral', undefined]) {
      const needs = {...good, [job]: {result}};
      assert.throws(() => verifyReleaseChecks(needs), new RegExp(job));
    }
    const missing = {...good};
    delete missing[job];
    assert.throws(() => verifyReleaseChecks(missing), new RegExp(job));
  }
  assert.throws(() => verifyReleaseChecks({...good, futureCheck: {result: 'failure'}}), /futureCheck/);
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
    'Call each candidate check from site-validation.yml and include its outcome in the required gate');
});

test('release evidence archives the verified CodeQL output and requires the matching report', () => {
  const codeql = readWorkflow('codeql');
  assert.match(codeql, /id: scan\n        uses: github\/codeql-action\/analyze@v4/);
  assert.ok(codeql.includes('output: ${{ runner.temp }}/matchapp-codeql'));
  assert.ok(codeql.includes('SARIF_DIR: ${{ steps.scan.outputs.sarif-output }}'));
  assert.ok(codeql.includes('path: ${{ steps.scan.outputs.sarif-output }}/*.sarif'));
  assert.match(codeql, /Verify generated CodeQL SARIF[\s\S]*Preserve SARIF/);
  assert.match(codeql, /if-no-files-found: error/);
  assert.match(codeql, /actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
  assert.ok(readWorkflow('matching-ai-triple-audit').includes(
    "if-no-files-found: ${{ (env.CANDIDATE_SITE == 'true' || env.PRODUCTION_SITE == 'true') && 'error' || 'ignore' }}"));
});
