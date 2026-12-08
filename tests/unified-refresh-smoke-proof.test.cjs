'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {findProofArtifact, verifyOwnedSmoke, verifySmokeReport} = require('../tools/unified-refresh-smoke-proof.cjs');
const SHA = 'a'.repeat(40), NEWER = 'b'.repeat(40);
const context = {expectedSha: SHA, pagesRunId: 101, pagesRunAttempt: 2};
const reservation = {expectedSha: SHA, pagesRunId: 101, pagesRunAttempt: 2,
  workflow: 'release-smoke.yml', status: 'run-confirmed', smokeRunId: 202};
const run = {id: 202, run_attempt: 1, run_started_at: '2026-12-08T16:28:55Z', path: '.github/workflows/release-smoke.yml',
  event: 'workflow_dispatch', head_branch: 'main', head_sha: NEWER,
  display_title: `Release smoke: ${SHA}`, status: 'completed', conclusion: 'success',
  html_url: 'https://github.com/example/site/actions/runs/202'};
const proof = () => ({expected: SHA + '\n', tested: SHA + '\n', after: SHA + '\n',
  report: {checks: [{check: 'real production browser', ok: true}], errors: [], warnings: []}});

test('Pages reservation and artifact markers prove exact testing even when dispatch workflow main advanced', () => {
  const identity = verifyOwnedSmoke(reservation, run, context);
  const result = verifySmokeReport(identity, proof());
  assert.equal(result.testedSha, SHA);
  assert.equal(result.afterSha, SHA);
  assert.equal(result.smokeRunId, 202);
  assert.equal(result.pagesRunAttempt, 2);
  assert.equal(result.smokeRunStartedAt, run.run_started_at);
  assert.equal(result.checks, 1);
  assert.equal(result.status, 'success');
  assert.equal(verifyOwnedSmoke({...reservation, status: 'already-succeeded'}, run, context).smokeRunId, 202);
});

for (const change of [{expectedSha: NEWER}, {pagesRunId: 100}, {pagesRunAttempt: 1},
  {workflow: 'other.yml'}, {status: 'dispatch-outcome-unknown'}, {smokeRunId: null}]) {
  test('mismatched or uncertain Pages reservation fails closed: ' + JSON.stringify(change), () => {
    assert.throws(() => verifyOwnedSmoke({...reservation, ...change}, run, context), /exact Pages deployment/);
  });
}
for (const change of [{id: 203}, {run_attempt: null}, {run_started_at: null}, {path: '.github/workflows/other.yml'},
  {event: 'push'}, {head_branch: 'feature'}, {display_title: `Release smoke: ${NEWER}`},
  {status: 'in_progress'}, {conclusion: 'failure'}, {conclusion: 'cancelled'}]) {
  test('unsuccessful or wrong owned smoke cannot certify production: ' + JSON.stringify(change), () => {
    assert.throws(() => verifyOwnedSmoke(reservation, {...run, ...change}, context), /required identity/);
  });
}
for (const field of ['expected', 'tested', 'after']) {
  test('a successful expected-title smoke tested at a descendant fails exact proof: ' + field, () => {
    const evidence = proof();
    evidence[field] = NEWER + '\n';
    assert.throws(() => verifySmokeReport(verifyOwnedSmoke(reservation, run, context), evidence), /exact publication SHA/);
  });
}
for (const change of [{checks: []}, {checks: [{check: 'broken browser', ok: false}]},
  {checks: [{ok: true}]}, {errors: undefined}, {errors: ['browser failure']}, {warnings: 'missing report'}]) {
  test('missing or failed checks cannot become passing browser proof: ' + JSON.stringify(change), () => {
    const evidence = proof();
    Object.assign(evidence.report, change);
    assert.throws(() => verifySmokeReport(context, evidence), /every production check passed/);
  });
}
test('external-source warnings remain in verified proof', () => {
  const evidence = proof();
  evidence.report.warnings.push({source: 'external player', warning: 'transport unavailable'});
  assert.deepEqual(verifySmokeReport(context, evidence).warnings, evidence.report.warnings);
});

function artifact(extra = {}) {
  return {id: 303, name: 'MatchApp-release-smoke-delivery-2', expired: false,
    digest: 'sha256:' + 'c'.repeat(64), created_at: '2026-12-08T16:35:08Z',
    workflow_run: {id: 101, head_branch: 'main', head_sha: SHA}, ...extra};
}
async function locate(rows) {
  const calls = [], sleeps = [];
  const github = {rest: {actions: {async listWorkflowRunArtifacts(parameters) {
    calls.push(parameters);
    const artifacts = typeof rows === 'function' ? rows(calls.length) : rows;
    return {data: {total_count: artifacts.length, artifacts}};
  }}}};
  let result, error;
  try {
    result = await findProofArtifact({github, owner: 'example', repo: 'site', runId: 101,
      name: 'MatchApp-release-smoke-delivery-2', headSha: SHA,
      notBefore: '2026-12-08T16:22:00Z', sleep: async ms => { sleeps.push(ms); }});
  } catch (caught) { error = caught; }
  return {result, error, calls, sleeps};
}
test('proof selects one immutable artifact from the exact run and tolerates bounded upload indexing lag', async () => {
  const result = await locate(read => read < 3 ? [] : [artifact()]);
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.result.id, 303);
  assert.deepEqual(result.sleeps, [2000, 4000]);
  assert.ok(result.calls.every(call => call.run_id === 101));
});
test('the verified smoke attempt start reaches artifact validation and rejects an older attempt', async () => {
  const identity = verifyOwnedSmoke(reservation, run, context);
  const stale = artifact({name: 'MatchApp-live-browser-screenshots',
    created_at: '2026-12-08T16:28:54Z', workflow_run: {id: 202, head_branch: 'main', head_sha: NEWER}});
  const github = {rest: {actions: {async listWorkflowRunArtifacts(parameters) {
    assert.equal(parameters.run_id, identity.smokeRunId);
    return {data: {total_count: 1, artifacts: [stale]}};
  }}}};
  await assert.rejects(findProofArtifact({github, owner: 'example', repo: 'site',
    runId: identity.smokeRunId, name: stale.name, notBefore: identity.smokeRunStartedAt}), /stale or mismatched/);
});
for (const rows of [[], [artifact(), artifact({id: 304})], [artifact({expired: true})],
  [artifact({digest: null})], [artifact({workflow_run: {id: 100, head_branch: 'main', head_sha: SHA}})],
  [artifact({workflow_run: {id: 101, head_branch: 'main', head_sha: NEWER}})],
  [artifact({created_at: '2026-12-08T16:21:59Z'})]]) {
  test('missing, ambiguous, expired or mismatched proof artifact fails closed: ' + JSON.stringify(rows), async () => {
    const result = await locate(rows);
    assert.ok(result.error);
    assert.equal(result.result, undefined);
    assert.ok(result.calls.length <= 5, 'read reconciliation remains bounded and never dispatches');
  });
}
