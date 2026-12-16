'use strict';

const {execFileSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');

const workflow = 'site-validation.yml';
const jobName = 'MatchApp website release checks';
// The longest parallel checks have 30-minute execution budgets. Allow queueing
// plus the final required job before refusing to publish.
const waitMs = 55 * 60 * 1000;

async function validateCandidate({repo, sha, branch, api, git, signal, pause = delay, now = Date.now}) {
  const ref = 'refs/heads/' + branch;
  const descriptor = 'actions/workflows/' + workflow;
  const deadline = now() + waitMs;
  const request = async (path, options) => {
    const result = await api(path, options);
    if (!result.ok) {
      const error = new Error('GitHub returned ' + result.status + ' for ' + path);
      error.status = result.status;
      throw error;
    }
    return result.json();
  };
  const retryable = error => !error.status || error.status === 429 || error.status >= 500;
  let runId;
  let ownsRef = false;
  try {
    // An empty lease requires a new ref. Never overwrite a competing candidate.
    try {
      git(['push', '--force-with-lease=' + ref + ':', 'origin', sha + ':' + ref]);
    } catch (error) {
      // A transport failure can happen after GitHub accepted this unique ref.
      const remote = git(['ls-remote', '--refs', 'origin', ref]).trim();
      if (remote !== sha + '\t' + ref) throw error;
    }
    ownsRef = true;
    try {
      const receipt = await request(descriptor + '/dispatches', {
        method: 'POST', body: JSON.stringify({ref: branch})
      });
      if (Number.isSafeInteger(receipt.workflow_run_id)) runId = receipt.workflow_run_id;
    } catch (error) {
      if (!retryable(error)) throw error;
      console.warn('Validation dispatch acknowledgement unavailable. Looking up the existing request.');
    }
    while (now() < deadline) {
      signal?.throwIfAborted();
      let run, jobs, candidates;
      try {
        if (!runId) {
          const query = new URLSearchParams({branch, head_sha: sha, event: 'workflow_dispatch', per_page: 2});
          candidates = (await request(descriptor + '/runs?' + query)).workflow_runs;
          if (candidates.length === 1) runId = candidates[0].id;
        }
        if (runId) {
          run = await request('actions/runs/' + runId);
          if (run.status === 'completed' && run.conclusion === 'success') {
            jobs = (await request('actions/runs/' + runId + '/attempts/' + run.run_attempt + '/jobs?per_page=100')).jobs;
          }
        }
      } catch (error) {
        if (!retryable(error) && error.status !== 404) throw error;
        await pause(15000, undefined, {signal});
        continue;
      }
      if (candidates?.length > 1) throw new Error('Ambiguous validation runs for ' + branch);
      if (run) {
        if (run.id !== runId || run.event !== 'workflow_dispatch' || run.head_branch !== branch ||
            run.head_sha !== sha || run.repository?.full_name !== repo ||
            run.path !== '.github/workflows/' + workflow) {
          throw new Error('Unexpected validation run identity for candidate ' + sha);
        }
        if (run.status === 'completed') {
          const matches = (jobs || []).filter(job => job.name === jobName && job.head_sha === sha);
          if (run.conclusion !== 'success' || matches.length !== 1 || matches[0].conclusion !== 'success') {
            throw new Error('Candidate ' + sha + ' failed required validation. See ' + run.html_url);
          }
          console.log('Validated ' + sha + ' at ' + run.html_url);
          return;
        }
      }
      await pause(15000, undefined, {signal});
    }
    throw new Error('Timed out waiting for validation of ' + sha + ' on ' + branch);
  } finally {
    if (ownsRef) {
      // Compare-and-delete only this run's own candidate.
      git(['push', '--force-with-lease=' + ref + ':' + sha, 'origin', ':' + ref]);
    }
  }
}

async function main() {
  const {GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt, GH_TOKEN: token} = process.env;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !/^\d+$/.test(run || '') ||
      !/^\d+$/.test(attempt || '') || !token) throw new Error('Missing publisher GitHub Actions context');
  const git = args => execFileSync('git', args, {encoding: 'utf8', timeout: 60000});
  const sha = git(['rev-parse', 'HEAD']).trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('Invalid candidate SHA');
  const branch = ['ci/publisher', run, attempt, sha + '-' + randomUUID()].join('/');
  const controller = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => controller.abort());
  const api = (path, options) => fetch('https://api.github.com/repos/' + repo + '/' + path, {
    ...options, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    headers: {Accept: 'application/vnd.github+json', 'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2026-03-10'}
  });
  await validateCandidate({repo, sha, branch, api, git, signal: controller.signal});
}

module.exports = {validateCandidate};
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
