import crypto from 'crypto';
import { TEST_CATEGORIES, TEST_REGISTRY } from '../test-registry/registry.js';
import { buildDiagnosticReport } from '../diagnostics/analyzer.js';
import { httpRequest } from '../utilities/httpClient.js';
import { saveRunRecord, loadRunHistory } from '../reports/exporter.js';

export function getRegistryMetadata() {
  return {
    categories: TEST_CATEGORIES,
    tests: TEST_REGISTRY.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      preconditions: t.preconditions,
      steps: t.steps,
      expectedResult: t.expectedResult,
      relevantFileOrApi: t.relevantFileOrApi,
      isWriteTest: Boolean(t.isWriteTest)
    }))
  };
}

export async function checkSystemHealth({ backendUrl, frontendUrl }) {
  const [be, fe] = await Promise.all([
    httpRequest(`${backendUrl}/api/health`).catch(() => ({ ok: false, status: 0, json: null })),
    httpRequest(`${frontendUrl}/`).catch(() => ({ ok: false, status: 0 }))
  ]);
  return {
    backend: be.status === 200 && be.json?.ok ? 'HEALTHY' : 'OFFLINE',
    database: be.status === 200 ? (be.json?.dbConnected ? 'CONNECTED' : 'FALLBACK_JSON') : 'UNKNOWN',
    frontend: fe.status >= 200 && fe.status < 400 ? 'HEALTHY' : 'OFFLINE',
    socketIo: 'POLLING_FALLBACK'
  };
}

export async function executeTestSuite({
  backendUrl = 'http://localhost:5000',
  frontendUrl = 'http://localhost:5173',
  environment = 'development',
  confirmProductionWrite = false,
  testIds = null,
  categories = null,
  authToken = ''
} = {}) {
  const runId = `run-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const startedAt = new Date().toISOString();
  const startPerf = performance.now();

  let selected = TEST_REGISTRY;
  if (Array.isArray(testIds) && testIds.length > 0) {
    const idSet = new Set(testIds);
    selected = selected.filter((t) => idSet.has(t.id));
  }
  if (Array.isArray(categories) && categories.length > 0) {
    const catSet = new Set(categories);
    selected = selected.filter((t) => catSet.has(t.category));
  }

  const results = [];
  for (const testDef of TEST_REGISTRY) {
    const shouldRun = selected.some((s) => s.id === testDef.id);
    if (!shouldRun) {
      results.push({
        id: testDef.id,
        name: testDef.name,
        category: testDef.category,
        description: testDef.description,
        expectedResult: testDef.expectedResult,
        actualResult: 'Not included in this run.',
        durationMs: 0,
        status: 'NOT TESTED',
        errorMessage: '',
        relevantFileOrApi: testDef.relevantFileOrApi,
        diagnostic: null
      });
      continue;
    }

    if (environment === 'production' && testDef.isWriteTest && !confirmProductionWrite) {
      results.push({
        id: testDef.id,
        name: testDef.name,
        category: testDef.category,
        description: testDef.description,
        expectedResult: testDef.expectedResult,
        actualResult: 'Skipped in Production read-only safety mode (explicit confirmation required for write tests).',
        durationMs: 0,
        status: 'SKIPPED',
        errorMessage: '',
        relevantFileOrApi: testDef.relevantFileOrApi,
        diagnostic: null
      });
      continue;
    }

    const tStart = performance.now();
    let outcome;
    try {
      outcome = await testDef.run({ backendUrl, frontendUrl, environment, authToken });
    } catch (err) {
      outcome = {
        status: 'FAIL',
        actualResult: err?.message || 'Unhandled test exception',
        errorMessage: err?.message || 'Unhandled test exception',
        errorDetails: err?.stack || err?.message
      };
    }
    const durationMs = Math.round(performance.now() - tStart);
    const resultRecord = {
      id: testDef.id,
      name: testDef.name,
      category: testDef.category,
      description: testDef.description,
      expectedResult: testDef.expectedResult,
      actualResult: outcome.actualResult || '',
      durationMs,
      status: outcome.status || 'FAIL',
      errorMessage: outcome.errorMessage || '',
      relevantFileOrApi: testDef.relevantFileOrApi,
      diagnostic: buildDiagnosticReport(testDef, outcome)
    };
    results.push(resultRecord);
  }

  const totalDurationMs = Math.round(performance.now() - startPerf);
  const executed = results.filter((r) => r.status !== 'NOT TESTED');
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const warnings = results.filter((r) => r.status === 'WARNING').length;
  const skipped = results.filter((r) => r.status === 'SKIPPED').length;
  const pending = results.filter((r) => r.status === 'NOT TESTED').length;
  const successRate = executed.length > 0 ? Math.round((passed / executed.length) * 100) : 0;

  const health = await checkSystemHealth({ backendUrl, frontendUrl });

  const report = {
    runId,
    projectName: 'SmartCampus Queue Management System',
    executedAt: startedAt,
    environment,
    backendUrl,
    frontendUrl,
    totalDurationMs,
    summary: {
      totalTests: TEST_REGISTRY.length,
      executedTests: executed.length,
      passed,
      failed,
      warnings,
      skipped,
      pending,
      criticalIssues: failed,
      successRate
    },
    health,
    results
  };

  saveRunRecord(report);
  return report;
}

export { loadRunHistory };
