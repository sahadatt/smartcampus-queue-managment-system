import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HISTORY_DIR = path.resolve(__dirname, '../.history');
const HISTORY_FILE = path.join(HISTORY_DIR, 'runs.json');
const MAX_HISTORY = 30;

export function loadRunHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveRunRecord(runReport) {
  try {
    if (!fs.existsSync(HISTORY_DIR)) {
      fs.mkdirSync(HISTORY_DIR, { recursive: true });
    }
    const existing = loadRunHistory();
    const updated = [runReport, ...existing].slice(0, MAX_HISTORY);
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  } catch {
    return [];
  }
}

export function getRunById(runId) {
  const runs = loadRunHistory();
  if (!runId || runId === 'latest') return runs[0] || null;
  return runs.find((r) => r.runId === runId) || null;
}

export function exportRunAsJson(runReport) {
  return JSON.stringify(runReport, null, 2);
}

function csvCell(v) {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return `"${s.replace(/"/g, '""')}"`;
}

export function exportRunAsCsv(runReport) {
  const header = [
    'Test ID',
    'Test Name',
    'Category',
    'Status',
    'Execution Time (ms)',
    'Expected Result',
    'Actual Result',
    'Error Message',
    'Relevant File or API',
    'Suggested Fix'
  ].map(csvCell).join(',');

  const rows = (runReport.results || []).map((r) =>
    [
      r.id,
      r.name,
      r.category,
      r.status,
      r.durationMs,
      r.expectedResult,
      r.actualResult,
      r.errorMessage || '',
      r.relevantFileOrApi || '',
      r.diagnostic?.recommendedFix || ''
    ]
      .map(csvCell)
      .join(',')
  );
  return [header, ...rows].join('\n');
}
