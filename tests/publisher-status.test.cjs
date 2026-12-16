'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {attestPublisher, requiredJobs} = require('../tools/publisher-status.cjs');

function fixture(configure = () => {}) {
  const repo = 'matchapp/example', sha = 'af'.repeat(20);
  const branch = 'ci/publisher/81/2/' + sha + '-8ff17f64-1ce9-4b16-89a9-eb36525a5102';
  const bot = {id: 41898282, login: 'github-actions[bot]'};
  const run = {id: 93, run_attempt: 1, status: 'completed', conclusion: 'success', actor: bot, head_sha: sha, head_branch: branch,
    path: '.github/workflows/site-validation.yml', event: 'workflow_dispatch', repository: {full_name: repo}, head_repository: {full_name: repo}};
  const parent = {id: 81, run_attempt: 2, status: 'in_progress', path: '.github/workflows/brand-normalize.yml', head_branch: 'main', repository: {full_name: repo}};
  const commit = {sha, tree: {sha: 'aa'.repeat(20)}, parents: [{sha: 'ab'.repeat(20)}], message: 'Brand content\n\nMatchApp-Publisher: 81/2/1\n'};
  const ref = {ref: 'refs/heads/' + branch, object: {type: 'commit', sha}};
  const jobs = requiredJobs.map((name,i) => ({name, id: i+31, status: 'completed', conclusion: 'success', head_sha: sha,
    run_id: 93, html_url: 'https://github.com/' + repo + '/actions/runs/93/job/' + (i+31)}));
  const protection = ['.github','tests','package.json','package-lock.json'].map(path => ({path,sha: 'ff'.repeat(20)}));
  protection.push({path:'tools', type:'tree', sha: 'ee'.repeat(20)});
  const trees = {before: {tree: protection}, after: {tree: structuredClone(protection)}};
  const statuses = [{context: 'Vercel', state: 'success'}], writes = [];
  const main = {object: {sha: commit.parents[0].sha}};
  const comparison = {status: 'ahead', merge_base_commit: {sha: commit.parents[0].sha}};
  const data = {run,parent,ref,commit,jobs,trees,statuses,writes,main,comparison,afterWrite: () => {}};
  configure(data);
  const get = async path => {
    if (path === 'actions/runs/93') return run;
    if (path === 'actions/runs/81') return parent;
    if (path === 'git/ref/heads/' + branch) return ref;
    if (path === 'git/commits/' + sha) return commit;
    if (path === 'git/ref/heads/main') return main;
    if (path === 'compare/' + commit.parents[0].sha + '...' + main.object.sha + '?per_page=1') return comparison;
    if (path === 'git/commits/' + commit.parents[0].sha) return {tree: {sha: 'bb'.repeat(20)}};
    if (path === 'git/trees/' + commit.tree.sha) return trees.after;
    if (path === 'git/trees/' + 'bb'.repeat(20)) return trees.before;
    if (path === 'actions/runs/93/attempts/1/jobs?per_page=100') return {jobs};
    assert.equal(path,'commits/' + sha + '/statuses?per_page=100');
    return statuses;
  };
  const post = async (path, fields) => {
    assert.equal(path, 'statuses/' + sha);
    statuses.unshift({...fields, creator: bot});
    writes.push(fields); data.afterWrite(writes.length);
  };
  return {...data, execute: () => attestPublisher({repo, runId: 93, attempt: 1, get, post, pause: async () => {}})};
}
test('published status names match all six required GitHub Actions contexts', () => {
  assert.deepEqual(requiredJobs, ['Website tests and build', 'adsense / Verify immutable AdSense contract',
    'matching / Complete matching and AI audit', 'android / build', 'codeql / analyze', 'MatchApp website release checks']);
});
test('a newer protected main still permits validation of its ancestor snapshot', async () => {
  const f = fixture(state => { state.main.object.sha = 'f0'.repeat(20); });
  await f.execute(); assert.equal(f.writes.length, 6);
});
test('only the six completed exact jobs produce statuses with their immutable URLs, and repeat reads are idempotent', async () => {
  const f = fixture(); await f.execute(); await f.execute();
  assert.deepEqual(f.writes.map(s => [s.context,s.target_url,s.state]), f.jobs.map(j => [j.name,j.html_url,'success']));
});
for (const [title,change] of [
  ['untrusted workflow actor', f => {f.run.actor.id = 0;}],
  ['wrong source repository', f => {f.run.head_repository = {full_name: 'other/repo'};}],
  ['invalid source ref', f => {f.run.head_branch += 'x';}],
  ['stale validation attempt', f => {f.run.run_attempt++;}],
  ['expired publisher attempt', f => {f.parent.run_attempt++;}],
  ['untrusted owner workflow', f => {f.parent.path = '.github/workflows/other.yml';}],
  ['untrusted owner branch', f => {f.parent.head_branch = 'fork';}],
  ['moved candidate', f => {f.ref.object.sha = '00'.repeat(20);}],
  ['unbound commit', f => {f.commit.message = 'Brand\n';}],
  ['duplicate binder', f => {f.commit.message += 'MatchApp-Publisher: 81/2/2';}],
  ['diverged base', f => {f.main.object.sha = 'f0'.repeat(20); f.comparison.status = 'diverged';}],
  ['rewritten validation workflow', f => {f.trees.after.tree[0].sha = '11'.repeat(20);}],
  ['missing check', f => {f.jobs.splice(1,1);}],
  ['skipped check', f => {f.jobs[0].conclusion = 'skipped';}],
  ['different run', f => {f.jobs[0].run_id++;}],
  ['wrong job link', f => {f.jobs[1].html_url += 'wrong';}],
  ['different latest source', f => {f.statuses.push({context: f.jobs[0].name, state: 'success', target_url: f.jobs[0].html_url, creator: {login:'person'}});}]
]) test('no commit statuses emitted for ' + title, async () => {
  const f=fixture(change); await assert.rejects(f.execute); assert.equal(f.writes.length,0);
});
test('partial write acknowledgement is reconciled using each existing receipt', async () => {
  const f=fixture(state => { state.afterWrite = n => { if(n===3) throw new Error('lost HTTP acknowledgement'); }; });
  await f.execute(); await f.execute(); assert.equal(f.writes.length,6);
});
test('a source that moves during attestation cannot confirm publication', async () => {
  const f=fixture(state => { state.afterWrite = () => { state.ref.object.sha = '00'.repeat(20); }; });
  await assert.rejects(f.execute,/no longer owns/);
});
