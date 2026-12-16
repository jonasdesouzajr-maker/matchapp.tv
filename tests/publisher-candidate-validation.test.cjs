'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {requiredJobs} = require('../tools/publisher-status.cjs');
const {validateCandidate} = require('../tools/validate-publisher-commit.cjs');

const sha = 'ab'.repeat(20);
const branch = 'ci/publisher/100/1/' + sha + '-test';
const repo = 'matchapp/example';
const descriptor = 'actions/workflows/site-validation.yml';
const result = (data, status = 200) => ({ok: status === 200, status, json: async () => data});
const baseRun = {id: 12, event: 'workflow_dispatch', path: '.github/workflows/site-validation.yml',
  head_branch: branch, head_sha: sha, run_attempt: 1, repository: {full_name: repo},
  html_url: 'https://github.com/' + repo + '/actions/runs/12', status: 'completed', conclusion: 'success'};
const jobUrl = id => 'https://github.com/' + repo + '/actions/runs/12/job/' + id;
const goodJobs = requiredJobs.map((name, i) => ({name, id: 10 + i, run_id: 12, head_sha: sha, status: 'completed',
  conclusion: 'success', html_url: jobUrl(10 + i)}));
const statuses = goodJobs.map(job => ({context: job.name, state: 'success', target_url: job.html_url,
  creator: {id: 41898282, login: 'github-actions[bot]'}}));
const baseJob = goodJobs.at(-1);
const verifier = {id: 54, event: 'workflow_dispatch', path: '.github/workflows/publisher-status.yml', head_branch: 'main',
  repository: {full_name: repo}, status: 'completed', conclusion: 'success', display_title: 'Attest publisher 12 attempt 1'};

function fixture({run = {}, jobs = goodJobs, verifierRun = {}, queuedVerifier = false, attested = statuses, lostVerifierReceipt = false, target = 'main', verifierMatches = [verifier], stale = false, delayedStatuses = false, noReceipt = false, found = [baseRun], queue = false,
  pushAcknowledged = true, creationConflict = false, dispatchStatus = 200} = {}) {
  const calls = [], commands = [];
  let clock = 0, validatorReads = 0, statusReads = 0;
  const api = async (path, options) => {
    calls.push(path);
    if (path === descriptor + '/dispatches') {
      assert.deepEqual(options, {method: 'POST', body: JSON.stringify({ref: branch})});
      if (noReceipt) throw new Error('lost HTTP response');
      return result({workflow_run_id: 12}, dispatchStatus);
    }
    if (path.startsWith(descriptor + '/runs?')) {
      const params = new URLSearchParams(path.split('?')[1]);
      assert.deepEqual([params.get('event'), params.get('head_sha'), params.get('branch')],
        ['workflow_dispatch', sha, branch]);
      return result({workflow_runs: found});
    }
    if (path === 'actions/workflows/publisher-status.yml/dispatches') {
      assert.deepEqual(JSON.parse(options.body), {ref: 'main', inputs: {validation_run: '12', validation_attempt: '1'}});
      if (lostVerifierReceipt) throw new Error('lost verifier acknowledgement');
      return result({workflow_run_id: 54});
    }
    if (path.startsWith('actions/workflows/publisher-status.yml/runs?')) return result({workflow_runs: verifierMatches});
    if (path === 'actions/runs/54' && queuedVerifier && !clock) return result({id: 54, status: 'queued'});
    if (path === 'actions/runs/54') return result({...verifier, ...verifierRun});
    if (path === 'commits/' + sha + '/statuses?per_page=100') return result(delayedStatuses && !statusReads++ ? [] : attested);
    if (path === 'actions/runs/12') {
      if (stale && validatorReads++ > 0) return result({...baseRun, run_attempt: 2});
      if (queue && !clock) return result({...baseRun, status: 'queued', conclusion: null});
      return result({...baseRun, ...run});
    }
    assert.equal(path, 'actions/runs/12/attempts/1/jobs?per_page=100');
    return result({jobs});
  };
  const git = args => {
    commands.push(args);
    if (args[0] === 'ls-remote') return (creationConflict ? 'f'.repeat(40) : sha) + '\trefs/heads/' + branch;
    if (commands.length === 1 && !pushAcknowledged) throw new Error('stage push failed');
  };
  const execute = () => validateCandidate({repo, sha, branch, api, git, target,
    now: () => clock, pause: async () => { clock += 60 * 1000; }});
  return {calls, commands, execute};
}

test('publication validates the exact candidate, waits for the successful named job and drops only its leased ref', async () => {
  const f = fixture({queue: true});
  await f.execute();
  const ref = 'refs/heads/' + branch;
  assert.deepEqual(f.commands, [
    ['push', '--force-with-lease=' + ref + ':', 'origin', sha + ':' + ref],
    ['ls-remote', '--refs', 'origin', ref],
    ['push', '--force-with-lease=' + ref + ':' + sha, 'origin', ':' + ref]
  ]);
  assert.equal(f.calls.filter(x => x === 'actions/runs/12').length, 3);
});

test('lost stage-push or dispatch acknowledgement reconciles the same candidate without a second dispatch', async () => {
  const f = fixture({pushAcknowledged: false, noReceipt: true, lostVerifierReceipt: true});
  await f.execute();
  assert.equal(f.calls.filter(x => x.endsWith('/dispatches')).length, 2);
  assert.equal(new Set(f.calls.filter(x => x.endsWith('/dispatches'))).size, 2);
  assert.equal(f.commands[1][0], 'ls-remote');
});

test('an incomplete queued verifier remains bound to its single dispatch', async () => {
  const f = fixture({queuedVerifier: true});
  await f.execute();
  assert.equal(f.calls.filter(path => path === 'actions/runs/54').length, 2);
  assert.equal(f.calls.filter(path => path === 'actions/workflows/publisher-status.yml/dispatches').length, 1);
  const wrong = fixture({queuedVerifier: true, verifierRun: {display_title: 'another request'}});
  await assert.rejects(wrong.execute, /verifier identity/);
});

test('delayed status readback reuses the existing successful verifier', async () => {
  const f = fixture({delayedStatuses:true});
  await f.execute();
  assert.equal(f.calls.filter(x => x === 'actions/workflows/publisher-status.yml/dispatches').length,1);
});

test('non-main manual targets retain six real checks without issuing protected-main receipts', async () => {
  const f = fixture({target:'preview'});
  await f.execute();
  assert.equal(f.calls.some(x => x.includes('/publisher-status.yml/')), false);
  assert.ok(f.calls.includes('actions/runs/12/attempts/1/jobs?per_page=100'));
});

test('a conflicting staging ref is preserved and the validator is never dispatched', async () => {
  const f = fixture({pushAcknowledged: false, creationConflict: true});
  await assert.rejects(f.execute, /stage push failed/);
  assert.deepEqual(f.commands.map(args => args[0]), ['push', 'ls-remote']);
  assert.equal(f.calls.length, 0);
});

for (const [name, options, error] of [
  ['wrong revision', {run: {head_sha: 'c'.repeat(40)}}, /identity/],
  ['wrong workflow', {run: {path: '.github/workflows/unified-refresh.yml'}}, /identity/],
  ['wrong event', {run: {event: 'push'}}, /identity/],
  ['wrong ref', {run: {head_branch: 'main'}}, /identity/],
  ['red run', {run: {conclusion: 'failure'}}, /failed required/],
  ['skipped required job', {jobs: [...goodJobs.slice(0,-1), {...baseJob, conclusion: 'skipped'}]}, /failed required/],
  ['missing required job', {jobs: []}, /failed required/],
  ['green aggregate with missing upstream job', {jobs: goodJobs.slice(1)}, /failed required/],
  ['different attempt after attestation', {stale: true}, /changed before/],
  ['failed trusted verifier', {verifierRun: {conclusion: 'failure'}}, /did not confirm/],
  ['wrong verifier branch', {verifierRun: {head_branch: 'other'}}, /verifier identity/],
  ['missing status', {attested: statuses.slice(1)}, /did not confirm/],
  ['stale status', {attested: [{...statuses[0], target_url: 'https://example.invalid/'}, ...statuses.slice(1)]}, /stale/],
  ['ambiguous verifier', {lostVerifierReceipt: true, verifierMatches: [verifier,verifier]}, /Ambiguous/],
  ['wrong revision on job', {jobs: [{...baseJob, head_sha: 'e'.repeat(40)}]}, /failed required/],
  ['ambiguous dispatch', {noReceipt: true, found: [baseRun, baseRun]}, /Ambiguous/],
  ['missing dispatch', {noReceipt: true, found: []}, /Timed out/],
  ['forbidden dispatch', {dispatchStatus: 403}, /GitHub returned 403/]
]) test('publisher stops on ' + name + ' and releases its staging ref', async () => {
  const f = fixture(options);
  await assert.rejects(f.execute, error);
  assert.equal(f.commands.at(-1).at(-1), ':refs/heads/' + branch);
});

test('all seven publication steps validate the committed source before their normal non-force pushes', () => {
  for (const name of ['archive-international-day','brand-normalize','kids-seo-refresh','music-video-refresh',
    'seo-hardening','sitemap-refresh','unified-refresh']) {
    const workflow = fs.readFileSync('.github/workflows/' + name + '.yml', 'utf8');
    assert.match(workflow, /  statuses: read\n/);
    assert.doesNotMatch(workflow, /statuses: write/);
    const step = workflow.slice(workflow.indexOf('        id: publish')).split(/\n      - name:/)[0];
    assert.match(step, /env:\s+GH_TOKEN: \$\{\{ github.token \}\}/);
    assert.ok(step.includes('--trailer "MatchApp-Publisher: $GITHUB_RUN_ID/$GITHUB_RUN_ATTEMPT/$attempt"'));
    assert.match(step, /published="\$\(git rev-parse HEAD\)"\s+node tools\/validate-publisher-commit\.cjs\s+if git push origin /);
  }
});

test('the required website check runs for PRs, merge queues and dispatched publisher candidates', () => {
  const workflow = fs.readFileSync('.github/workflows/site-validation.yml', 'utf8').replace(/\r\n/g, '\n');
  for (const event of ['pull_request', 'merge_group', 'workflow_dispatch']) {
    // An event-level path filter can leave a required status pending indefinitely.
    assert.match(workflow, new RegExp('^  ' + event + ':[ \\t]*\\n(?!    )', 'm'));
  }
  assert.match(workflow, /  validate:\n    name: MatchApp website release checks\n/);
  for (const command of ['npm test', 'npm run audit:site', 'npm run build']) {
    assert.ok(workflow.includes('      - run: ' + command + '\n'), command);
  }
});
