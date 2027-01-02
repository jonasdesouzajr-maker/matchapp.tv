'use strict';

function verifyReleaseChecks(results) {
  const required = ['website', 'matching', 'android', 'codeql', 'adsense', 'supabase'];
  for (const job of new Set([...required, ...Object.keys(results)])) {
    const status = results[job]?.result;
    if (status !== 'success') throw new Error(job + ': expected success, got ' + (status || 'missing'));
  }
}

module.exports = {verifyReleaseChecks};
if (require.main === module) verifyReleaseChecks(JSON.parse(process.env.CHECK_RESULTS));
