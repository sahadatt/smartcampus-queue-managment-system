/**
 * Automatic Bug Diagnostics Generator
 * Differentiates confirmed root causes (observed directly in error/stack/response)
 * from possible causes, without inventing unsupported claims.
 */

export function buildDiagnosticReport(testDef, outcome) {
  if (!outcome || outcome.status === 'PASS' || outcome.status === 'SKIPPED' || outcome.status === 'NOT TESTED') {
    return null;
  }

  const errMsg = String(outcome.errorMessage || outcome.actualResult || 'Assertion failed');
  const confirmed = outcome.confirmedRootCause || null;
  const possible = Array.isArray(outcome.possibleCauses) && outcome.possibleCauses.length > 0
    ? outcome.possibleCauses
    : inferPossibleCauses(errMsg, testDef);

  return {
    whatFailed: `${testDef.name} (${testDef.id})`,
    whereFailed: outcome.sourceFile || testDef.relevantFileOrApi || 'See test target',
    expected: testDef.expectedResult,
    actual: outcome.actualResult || errMsg,
    errorDetails: outcome.errorDetails || errMsg,
    relatedTarget: outcome.relatedTarget || testDef.relevantFileOrApi || 'N/A',
    sourceFile: outcome.sourceFile || testDef.relevantFileOrApi || 'Unknown',
    confirmedRootCause: confirmed,
    possibleCauses: confirmed ? [] : possible,
    recommendedFix: outcome.recommendedFix || 'Inspect the reported endpoint, component, or database log at the referenced location.',
    reproductionSteps: Array.isArray(testDef.steps) && testDef.steps.length > 0
      ? testDef.steps
      : [`Execute test ${testDef.id} (${testDef.category}) against target environment.`]
  };
}

function inferPossibleCauses(errMsg, testDef) {
  const lower = errMsg.toLowerCase();
  if (lower.includes('econnrefused') || lower.includes('fetch failed')) {
    return [
      'Target server or database service is not running or unreachable at the configured URL.',
      'Firewall or port mismatch prevented the connection.'
    ];
  }
  if (lower.includes('401') || lower.includes('unauthorized')) {
    return [
      'Missing, expired, or invalid admin JWT authorization token.',
      'Protected route middleware rejected unauthenticated access as expected or due to missing test credentials.'
    ];
  }
  if (lower.includes('socket.io')) {
    return [
      'Socket.IO server/client dependency is not installed in this project; real-time sync currently relies on BroadcastChannel and HTTP polling.'
    ];
  }
  if (lower.includes('timeout')) {
    return [
      'Target endpoint or browser render exceeded the configured timeout threshold.'
    ];
  }
  return [
    `Insufficient evidence to confirm a single root cause for ${testDef.category}; review errorDetails and actual output.`
  ];
}
