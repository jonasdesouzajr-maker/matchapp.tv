'use strict';

const {setTimeout: delay} = require('node:timers/promises');

const requiredJobs = [
  'Website tests and build',
  'adsense / Verify immutable AdSense contract',
  'matching / Complete matching and AI audit',
  'android / build',
  'codeql / analyze',
  'MatchApp website release checks'
];
const publisherWorkflows = new Set(['archive-international-day', 'brand-normalize', 'kids-seo-refresh',
  'music-video-refresh', 'seo-hardening', 'sitemap-refresh', 'unified-refresh'].map(name => '.github/workflows/' + name + '.yml'));
const actionsBot = {login: 'github-actions[bot]', id: 41898282};
const safeId = value => Number.isSafeInteger(value) && value > 0;
const fromActions = actor => actor?.id === actionsBot.id && actor.login === actionsBot.login;

function verifiedJobs(repo, run, jobs) {
  if (!safeId(run.id) || !safeId(run.run_attempt) || !/^[a-f0-9]{40}$/.test(run.head_sha) ||
      run.status !== 'completed' || run.conclusion !== 'success' || !Array.isArray(jobs) || jobs.length >= 100) {
    throw new Error('Expected a completed successful candidate validation with all job receipts.');
  }
  return requiredJobs.map(name => {
    const matches = jobs.filter(job => job.name === name);
    const job = matches[0];
    if (matches.length !== 1 || !safeId(job.id) || job.head_sha !== run.head_sha ||
        job.run_id !== run.id || job.status !== 'completed' || job.conclusion !== 'success' ||
        job.html_url !== 'https://github.com/' + repo + '/actions/runs/' + run.id + '/job/' + job.id) {
      throw new Error('Candidate failed required validation or has an invalid job receipt: ' + name);
    }
    return job;
  });
}

function existingReceipts(statuses, jobs) {
  // GitHub returns latest statuses first. A previous success must never mask a newer state.
  if (!Array.isArray(statuses) || statuses.length >= 100) throw new Error('Cannot establish all candidate statuses.');
  const matched = new Set();
  for (const job of jobs) {
    const latest = statuses.find(s => s.context === job.name);
    if (!latest) continue;
    if (!fromActions(latest.creator) || latest.state !== 'success' || latest.target_url !== job.html_url) {
      throw new Error('Different or stale job status on this candidate: ' + job.name);
    }
    matched.add(job.name);
  }
  return matched;
}

async function attestPublisher({repo, runId, attempt, get, post, pause = delay}) {
  if (!safeId(runId) || !safeId(attempt)) throw new Error('Invalid validation identity.');
  const getRun = () => get('actions/runs/' + runId);
  const run = await getRun();
  const match = /^ci\/publisher\/([1-9]\d*)\/([1-9]\d*)\/([a-f0-9]{40})-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.exec(run.head_branch || '');
  if (!match || run.id !== runId || run.run_attempt !== attempt || run.head_sha !== match[3] ||
      run.repository?.full_name !== repo || run.head_repository?.full_name !== repo ||
      !fromActions(run.actor) || run.event !== 'workflow_dispatch' || run.path !== '.github/workflows/site-validation.yml') {
    throw new Error('Unexpected publisher candidate identity.');
  }
  const [,ownerId,ownerAttempt,sha] = match;
  const refPath = 'git/ref/heads/' + run.head_branch;
  async function assertActiveOwner() {
    const parent = await get('actions/runs/' + ownerId);
    if (parent.id !== Number(ownerId) || parent.run_attempt !== Number(ownerAttempt) || parent.status !== 'in_progress' ||
        !publisherWorkflows.has(parent.path) || parent.repository?.full_name !== repo || parent.head_branch !== 'main') {
      throw new Error('Original publisher is no longer the active default-branch owner.');
    }
    const ref = await get(refPath);
    if (ref.ref !== 'refs/heads/' + run.head_branch || ref.object?.type !== 'commit' || ref.object.sha !== sha) {
      throw new Error('Publisher no longer owns the candidate ref.');
    }
    const latest = await getRun();
    if (latest.id !== runId || latest.run_attempt !== attempt || latest.status !== 'completed' ||
        latest.conclusion !== 'success' || latest.head_sha !== sha || latest.head_branch !== run.head_branch) {
      throw new Error('Validation attempt was superseded or unsuccessful.');
    }
  }
  await assertActiveOwner();
  const commit = await get('git/commits/' + sha);
  const trailers = commit.message.trimEnd().split('\n').filter(line => line.startsWith('MatchApp-Publisher: '));
  if (commit.sha !== sha || commit.parents?.length !== 1 || trailers.length !== 1 ||
      ![1, 2, 3].some(n => trailers[0] === 'MatchApp-Publisher: ' + ownerId + '/' + ownerAttempt + '/' + n)) {
    throw new Error('Candidate commit is not unique to this publication attempt.');
  }
  const parentSha = commit.parents[0].sha;
  if (!/^[a-f0-9]{40}$/.test(parentSha)) throw new Error('Invalid candidate parent.');
  const main = await get('git/ref/heads/main');
  if (main.object?.sha !== parentSha) {
    const comparison = await get('compare/' + parentSha + '...' + main.object.sha + '?per_page=1');
    if (comparison.status !== 'ahead' || comparison.merge_base_commit?.sha !== parentSha) {
      throw new Error('Candidate parent is outside protected main history.');
    }
  }
  const parentCommit = await get('git/commits/' + parentSha);
  async function verifyTrees(parentTree, candidateTree, paths) {
    const original = await get('git/trees/' + parentTree);
    const candidate = await get('git/trees/' + candidateTree);
    if (original.truncated || candidate.truncated || paths.some(path => {
      const before = original.tree.find(entry => entry.path === path);
      const after = candidate.tree.find(entry => entry.path === path);
      return !before || !after || before.sha !== after.sha || before.mode !== after.mode;
    })) throw new Error('Publisher candidate changed protected validation sources.');
    return [original, candidate];
  }
  const roots = await verifyTrees(parentCommit.tree.sha, commit.tree.sha, ['.github', 'tests', 'package.json', 'package-lock.json']);
  const toolsTrees = roots.map(tree => tree.tree.find(entry => entry.path === 'tools' && entry.type === 'tree')?.sha);
  if (!toolsTrees.every(Boolean)) throw new Error('Missing publisher validation tools.');
  if (toolsTrees[0] !== toolsTrees[1]) {
    await verifyTrees(toolsTrees[0], toolsTrees[1], ['verify-release-checks.cjs', 'validate-publisher-commit.cjs', 'publisher-status.cjs']);
  }
  const {jobs} = await get('actions/runs/' + runId + '/attempts/' + attempt + '/jobs?per_page=100');
  const required = verifiedJobs(repo, run, jobs);
  const statusesPath = 'commits/' + sha + '/statuses?per_page=100';
  const existing = existingReceipts(await get(statusesPath), required);
  for (const job of required) {
    if (existing.has(job.name)) continue;
    if (job === required.at(-1)) await assertActiveOwner();
    try {
      await post('statuses/' + sha, {context: job.name, target_url: job.html_url, state: 'success',
        description: 'Verified Actions job ' + job.id + ', run ' + runId + ', attempt ' + attempt});
    } catch (error) {
      if (error.status && error.status < 500 && error.status !== 429) throw error;
      // A lost acknowledgement can follow a successful write. Reconcile it
      // without creating a second status or rerunning the underlying tests.
      let acknowledged = false;
      for (const wait of [1000, 2000, 4000]) {
        await pause(wait);
        if (existingReceipts(await get(statusesPath), required).has(job.name)) { acknowledged = true; break; }
      }
      if (!acknowledged) throw error;
    }
  }
  await assertActiveOwner();
  for (const wait of [0, 1000, 2000, 4000]) {
    if (wait) await pause(wait);
    if (existingReceipts(await get(statusesPath), required).size === required.length) return;
  }
  throw new Error('GitHub has not confirmed all six publisher commit statuses.');
}
module.exports = {requiredJobs, verifiedJobs, existingReceipts, attestPublisher};
