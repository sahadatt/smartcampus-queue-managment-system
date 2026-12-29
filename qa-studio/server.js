import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getRegistryMetadata,
  checkSystemHealth,
  executeTestSuite,
  loadRunHistory
} from '../testing/engine/runner.js';
import { getRunById, exportRunAsJson, exportRunAsCsv } from '../testing/reports/exporter.js';
import { httpRequest } from '../testing/utilities/httpClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.QA_STUDIO_PORT || 5200);
const QA_USER = process.env.QA_STUDIO_USER || 'qaadmin';
const QA_PASS = process.env.QA_STUDIO_PASS || 'SmartCampusQA@2026';
const SESSION_SECRET = process.env.QA_STUDIO_SECRET || crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.join(__dirname, '.data');
const CONN_FILE = path.join(DATA_DIR, 'connection.json');

function loadConnection() {
  const defaults = {
    frontendUrl: process.env.SMARTCAMPUS_FRONTEND_URL || 'http://localhost:5173',
    backendUrl: process.env.SMARTCAMPUS_BACKEND_URL || 'http://localhost:5000',
    environment: process.env.SMARTCAMPUS_ENV || 'development'
  };
  try {
    if (!fs.existsSync(CONN_FILE)) return defaults;
    const raw = JSON.parse(fs.readFileSync(CONN_FILE, 'utf8'));
    return {
      frontendUrl: raw.frontendUrl || defaults.frontendUrl,
      backendUrl: raw.backendUrl || defaults.backendUrl,
      environment: ['development', 'staging', 'production'].includes(raw.environment) ? raw.environment : defaults.environment
    };
  } catch {
    return defaults;
  }
}

function saveConnection(conn) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONN_FILE, JSON.stringify(conn, null, 2), 'utf8');
}

function signSession(username) {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ u: username, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(cookieHeader) {
  const raw = String(cookieHeader || '')
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith('qa_studio_session='));
  if (!raw) return null;
  const token = raw.slice('qa_studio_session='.length);
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.u || !data?.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function requireStudioAuth(req, res, next) {
  const session = verifySession(req.headers.cookie);
  if (!session) return res.status(401).json({ error: 'Authentication required' });
  req.qaUser = session.u;
  next();
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/studio/session', (req, res) => {
  const session = verifySession(req.headers.cookie);
  res.json({ authenticated: Boolean(session), username: session?.u || null });
});

app.post('/api/studio/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  if (String(username).trim() !== QA_USER || String(password) !== QA_PASS) {
    return res.status(401).json({ error: 'Invalid QA Studio credentials' });
  }
  const cookieVal = signSession(QA_USER);
  res.setHeader('Set-Cookie', `qa_studio_session=${cookieVal}; HttpOnly; SameSite=Lax; Path=/`);
  return res.json({ authenticated: true, username: QA_USER });
});

app.post('/api/studio/logout', (_req, res) => {
  res.setHeader('Set-Cookie', 'qa_studio_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/studio/overview', requireStudioAuth, async (_req, res) => {
  const conn = loadConnection();
  const [health, history] = await Promise.all([
    checkSystemHealth({ backendUrl: conn.backendUrl, frontendUrl: conn.frontendUrl }),
    Promise.resolve(loadRunHistory())
  ]);
  res.json({
    connection: conn,
    registry: getRegistryMetadata(),
    health,
    latestRun: history[0] || null,
    history: history.slice(0, 15)
  });
});

app.post('/api/studio/connection', requireStudioAuth, async (req, res) => {
  const { frontendUrl, backendUrl, environment } = req.body || {};
  const next = {
    frontendUrl: String(frontendUrl || 'http://localhost:5173').replace(/\/+$/, ''),
    backendUrl: String(backendUrl || 'http://localhost:5000').replace(/\/+$/, ''),
    environment: ['development', 'staging', 'production'].includes(environment) ? environment : 'development'
  };
  saveConnection(next);
  const health = await checkSystemHealth({ backendUrl: next.backendUrl, frontendUrl: next.frontendUrl });
  res.json({ connection: next, health });
});

app.post('/api/studio/run', requireStudioAuth, async (req, res) => {
  const conn = loadConnection();
  const { testIds = null, categories = null, confirmProductionWrite = false } = req.body || {};
  let authToken = '';
  const targetEmail = process.env.QA_TARGET_ADMIN_EMAIL || '';
  const targetPwd = process.env.QA_TARGET_ADMIN_PASSWORD || '';
  if (targetEmail && targetPwd) {
    const loginRes = await httpRequest(`${conn.backendUrl}/api/admin/login`, {
      method: 'POST',
      body: { email: targetEmail, password: targetPwd }
    }).catch(() => null);
    authToken = loginRes?.json?.token || '';
  }

  const report = await executeTestSuite({
    backendUrl: conn.backendUrl,
    frontendUrl: conn.frontendUrl,
    environment: conn.environment,
    confirmProductionWrite: Boolean(confirmProductionWrite),
    testIds,
    categories,
    authToken
  });
  res.json(report);
});

app.get('/api/studio/export/:runId', requireStudioAuth, (req, res) => {
  const run = getRunById(req.params.runId);
  if (!run) return res.status(404).json({ error: 'Run not found' });
  const format = String(req.query.format || 'json').toLowerCase();
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="SmartCampus_QA_${run.runId}.csv"`);
    return res.send(exportRunAsCsv(run));
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="SmartCampus_QA_${run.runId}.json"`);
  return res.send(exportRunAsJson(run));
});

app.listen(PORT, () => {
  console.log(`SmartCampus QA Studio listening on http://localhost:${PORT}`);
});
