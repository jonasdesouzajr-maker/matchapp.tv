'use strict';

const {execFileSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');

const workflow = 'site-validation.yml';
const {verifiedJobs, existingReceipts} = require('./publisher-status.cjs');
// The longest parallel checks have 30-minute execution budgets. Allow queueing
// plus the final required job before refusing to publish.
const waitMs = 55 * 60 * 1000;

async function validateCandidate({repo, sha, branch, api, git, signal, pause = delay, now = Date.now, target = 'main'}) {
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
          if (run.conclusion !== 'success') throw new Error('Candidate failed required validation. See ' + run.html_url);
          const required = verifiedJobs(repo, run, jobs);
          if (target === 'main') {
            await confirmPublisherStatuses({repo, run, required, request, retryable, now, pause, deadline, signal});
          }
          const current = await request('actions/runs/' + runId);
          const remote = git(['ls-remote', '--refs', 'origin', ref]).trim();
          if (current.run_attempt !== run.run_attempt || current.conclusion !== 'success' ||
              current.head_sha !== sha || remote !== sha + '\t' + ref) {
            throw new Error('Validation or candidate changed before publication.');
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

async function confirmPublisherStatuses({repo, run, required, request, retryable, now, pause, deadline, signal}) {
  const descriptor = 'actions/workflows/publisher-status.yml';
  const title = 'Attest publisher ' + run.id + ' attempt ' + run.run_attempt;
  const start = new Date(now()).toISOString().replace(/\.\d+Z$/, 'Z');
  let verifierId, readbackDeadline;
  try {
    const receipt = await request(descriptor + '/dispatches', {
      method: 'POST',
      body: JSON.stringify({ref: 'main', inputs: {validation_run: String(run.id), validation_attempt: String(run.run_attempt)}})
    });
    if (Number.isSafeInteger(receipt.workflow_run_id)) verifierId = receipt.workflow_run_id;
  } catch (error) {
    if (!retryable(error)) throw error;
    console.warn('Publisher verifier acknowledgement unavailable. Looking for the original request.');
  }
  while (now() < deadline) {
    signal?.throwIfAborted();
    let verifier, statuses, found;
    try {
      if (!verifierId) {
        const query = new URLSearchParams({branch: 'main', event: 'workflow_dispatch', created: '>=' + start, per_page: 100});
        const page = (await request(descriptor + '/runs?' + query)).workflow_runs;
        if (!Array.isArray(page) || page.length >= 100) throw Object.assign(new Error('Cannot disambiguate verifier history.'), {status: 409});
        found = page.filter(r => r.display_title === title);
        if (found.length === 1) verifierId = found[0].id;
      }
      if (verifierId) {
        verifier = await request('actions/runs/' + verifierId);
        if (verifier.status === 'completed' && verifier.conclusion === 'success') {
          statuses = await request('commits/' + run.head_sha + '/statuses?per_page=100');
        }
      }
    } catch (error) {
      if (!retryable(error) && error.status !== 404) throw error;
      await pause(15000, undefined, {signal});
      continue;
    }
    if (found?.length > 1) throw new Error('Ambiguous publisher verifier requests.');
    if (verifier) {
      if (verifier.id !== verifierId || verifier.repository?.full_name !== repo ||
          verifier.event !== 'workflow_dispatch' || verifier.head_branch !== 'main' ||
          verifier.path !== '.github/workflows/publisher-status.yml' || (verifier.display_title !== title && verifier.status === 'completed')) { // GitHub can briefly report the workflow name instead of the run-name after dispatch; keep polling until the title settles, but never accept a completed verifier with the wrong title.
        throw new Error('Unexpected publisher verifier identity: ' + JSON.stringify({id: verifier.id, repository: verifier.repository?.full_name, head_branch: verifier.head_branch, event: verifier.event, path: verifier.path, display_title: verifier.display_title, expected_title: title, status: verifier.status}));
      }
      if (verifier.status === 'completed') {
        if (verifier.conclusion !== 'success') throw new Error('GitHub did not confirm publisher verification. See ' + verifier.html_url);
        if (existingReceipts(statuses, required).size === required.length) return;
        readbackDeadline ??= now() + 60000;
        if (now() >= readbackDeadline) throw new Error('GitHub did not confirm all six job-linked commit statuses. See ' + verifier.html_url);
      }
    }
    await pause(15000, undefined, {signal});
  }
  throw new Error('Timed out waiting for the trusted publisher verifier.');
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
  await validateCandidate({repo, sha, branch, api, git, signal: controller.signal, target: process.env.PUBLISHER_TARGET_BRANCH || 'main'});
}

module.exports = {validateCandidate, confirmPublisherStatuses};
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
