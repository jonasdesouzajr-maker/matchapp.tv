'use strict';

// Read the existing Pages-owned proof. This helper never dispatches a workflow.
const {completeList, titleFor} = require('./release-smoke-dispatch.cjs');
const SHA = /^[a-f0-9]{40}$/;
const positiveId = value => Number.isSafeInteger(value) && value > 0;

async function findProofArtifact({github, owner, repo, runId, name, headSha,
  notBefore, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  if (!positiveId(runId) || !name || (headSha && !SHA.test(headSha))) {
    throw new Error('Invalid proof artifact identity.');
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const artifacts = await completeList(github.rest.actions.listWorkflowRunArtifacts,
      {owner, repo, run_id: runId}, 'artifacts', {sleep});
    const matches = artifacts.filter(artifact => artifact.name === name);
    if (!matches.length && attempt < 4) {
      // Completed uploads can briefly lag in the artifact index. Retry GETs only.
      await sleep(2000 * 2 ** attempt);
      continue;
    }
    if (matches.length !== 1) throw new Error(`Expected one ${name} proof artifact for run ${runId}; found ${matches.length}.`);
    const artifact = matches[0];
    if (!positiveId(artifact.id) || artifact.expired !== false
        || !/^sha256:[a-f0-9]{64}$/.test(artifact.digest || '')
        || artifact.workflow_run?.id !== runId
        || artifact.workflow_run?.head_branch !== 'main'
        || (headSha && artifact.workflow_run.head_sha !== headSha)
        || (notBefore && (!Number.isFinite(Date.parse(notBefore))
          || !Number.isFinite(Date.parse(artifact.created_at))
          || Date.parse(artifact.created_at) < Date.parse(notBefore)))) {
      throw new Error(`Expired, stale or mismatched ${name} proof artifact for run ${runId}.`);
    }
    return {id: artifact.id, name, runId, digest: artifact.digest};
  }
}

function verifyOwnedSmoke(reservation, run, {expectedSha, pagesRunId, pagesRunAttempt}) {
  if (!SHA.test(expectedSha || '') || !positiveId(pagesRunId) || !positiveId(pagesRunAttempt)
      || reservation?.expectedSha !== expectedSha
      || reservation.pagesRunId !== pagesRunId
      || reservation.pagesRunAttempt !== pagesRunAttempt
      || reservation.workflow !== 'release-smoke.yml'
      || !['run-confirmed', 'already-succeeded'].includes(reservation.status)
      || !positiveId(reservation.smokeRunId)) {
    throw new Error('The smoke reservation does not prove this exact Pages deployment attempt.');
  }
  if (run?.id !== reservation.smokeRunId || !positiveId(run.run_attempt)
      || !Number.isFinite(Date.parse(run.run_started_at))
      || run.path !== '.github/workflows/release-smoke.yml'
      || run.event !== 'workflow_dispatch' || run.head_branch !== 'main'
      || run.display_title !== titleFor(expectedSha)
      || run.status !== 'completed' || run.conclusion !== 'success') {
    throw new Error('The Pages-owned smoke did not complete successfully with the required identity.');
  }
  // The dispatch can use a newer main workflow while its input checks out the
  // expected SHA. The artifact's tested/after markers, not head_sha, prove it.
  return {expectedSha, pagesRunId, pagesRunAttempt, smokeRunId: run.id,
    smokeRunAttempt: run.run_attempt, smokeRunStartedAt: run.run_started_at, smokeUrl: run.html_url};
}

function verifySmokeReport(identity, {expected, tested, after, report}) {
  const expectedSha = identity?.expectedSha;
  if (!SHA.test(expectedSha || '') || [expected, tested, after].some(value =>
    typeof value !== 'string' || value.trim() !== expectedSha)) {
    throw new Error('Owned smoke expected, tested and after SHA must all equal the exact publication SHA.');
  }
  if (!Array.isArray(report?.checks) || !report.checks.length
      || report.checks.some(check => check?.ok !== true || typeof check.check !== 'string' || !check.check.trim())
      || !Array.isArray(report.errors) || report.errors.length
      || (report.warnings !== undefined && !Array.isArray(report.warnings))) {
    throw new Error('The owned smoke report does not prove every production check passed.');
  }
  return {...identity, owner: 'pages-deploy.yml', status: 'success',
    testedSha: tested.trim(), afterSha: after.trim(), checks: report.checks.length,
    errors: [], warnings: report.warnings || []};
}

module.exports = {findProofArtifact, verifyOwnedSmoke, verifySmokeReport};
