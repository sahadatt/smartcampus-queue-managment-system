import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import Counter from './models/Counter.js';
import Token from './models/Token.js';
import DeletedHistory from './models/DeletedHistory.js';
import QueueTransition from './models/QueueTransition.js';
import { emitRealtimeUpdate } from './realtime.js';
import Admin from './models/Admin.js';
import Session from './models/Session.js';
import { getRolePermissions, hasPermission, PERMISSIONS } from './rbac.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FALLBACK_DATA_DIR = process.env.SQMS_DATA_DIR
  ? path.resolve(process.env.SQMS_DATA_DIR)
  : path.resolve(__dirname, '.data');
const FALLBACK_STATE_FILE = path.join(FALLBACK_DATA_DIR, 'sqms_state.json');

const SEED_COUNTER = {
  key: 'default',
  number: '01',
  name: 'Main Counter',
  collegeName: 'Enter College Name',
  department: '',
  location: 'Main Building',
  hours: 'Not Configured',
  openTime: '',
  closeTime: '',
  status: 'closed',
  pauseReason: '',
  nextNum: 1,
  avgServiceSeconds: 300,
  autoAdvance: true,
  autoStart: true,
  preOpenBooking: true,
  adminClosed: false,
  actualStartAt: 0,
  scheduleOffsetMs: 0,
  lastAutoOpenedDate: '',
  lastAutoClosedDate: '',
  servingStartedAt: 0,
  pausedElapsedMs: 0,
  lastNextActionAt: 0,
  transitionEpoch: 0,
  previewDelaySteps: 0,
  previewTokenId: '',
  delayAdjustments: []
};

const SEED_TOKENS = [];

const SEED_HISTORY = [];

const memoryState = {
  counter: { ...SEED_COUNTER },
  admins: [],
  tokens: SEED_TOKENS.map((t) => ({ ...t })),
  deletedHistory: SEED_HISTORY.map((h) => ({ ...h })),
  transitionHistory: [],
  sessions: []
};

function loadFallbackState() {
  try {
    if (!fs.existsSync(FALLBACK_STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(FALLBACK_STATE_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      if (raw.counter) memoryState.counter = { ...SEED_COUNTER, ...raw.counter };
      if (Array.isArray(raw.admins)) memoryState.admins = raw.admins;
      if (Array.isArray(raw.tokens)) memoryState.tokens = raw.tokens;
      if (Array.isArray(raw.deletedHistory)) memoryState.deletedHistory = raw.deletedHistory;
      if (Array.isArray(raw.transitionHistory)) memoryState.transitionHistory = raw.transitionHistory;
    }
  } catch {
    // ignore corrupt fallback file
  }
}

function saveFallbackState() {
  try {
    fs.mkdirSync(FALLBACK_DATA_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_STATE_FILE, JSON.stringify(memoryState, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

loadFallbackState();

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

let legacyIndexesChecked = false;
let seededConfirmed = false;
let lastSchedulerRunAt = 0;
let cachedPublicState = null;
let cachedPublicStateAt = 0;

export function invalidatePublicStateCache() {
  cachedPublicState = null;
  cachedPublicStateAt = 0;
}

async function dropLegacyTokenIndexes() {
  if (legacyIndexesChecked || !isDbConnected()) return;
  legacyIndexesChecked = true;
  try {
    const indexes = await Token.collection.indexes();
    for (const idx of indexes) {
      if (idx?.name && idx.name !== '_id_' && idx.key && Object.prototype.hasOwnProperty.call(idx.key, 'tokenId')) {
        await Token.collection.dropIndex(idx.name);
      }
    }
  } catch {
    // ignore if collection or index does not exist
  }
}

export async function ensureSeeded() {
  if (!isDbConnected() || seededConfirmed) return;
  await dropLegacyTokenIndexes();
  const counterCount = await Counter.countDocuments();
  if (counterCount === 0) {
    await Counter.create(SEED_COUNTER);
  }
  const tokenCount = await Token.countDocuments();
  if (tokenCount === 0 && SEED_TOKENS.length > 0) {
    await Token.insertMany(SEED_TOKENS);
  }
  const histCount = await DeletedHistory.countDocuments();
  if (histCount === 0 && SEED_HISTORY.length > 0) {
    await DeletedHistory.insertMany(SEED_HISTORY);
  }
  seededConfirmed = true;
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

let autoAdvancing = false;

function getKolkataDateStr(nowMs = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(nowMs));
}

function getScheduledTimeMsToday(hhmm, nowMs = Date.now()) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const dateStr = getKolkataDateStr(nowMs);
  const parsed = new Date(`${dateStr}T${m[1]}:${m[2]}:00+05:30`);
  const ms = parsed.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function isPreOpenTokenAllowed(c, nowMs = Date.now()) {
  if (!c || c.status !== 'closed' || c.adminClosed || c.preOpenBooking === false) return false;
  const openMs = getScheduledTimeMsToday(c.openTime, nowMs);
  if (!openMs) return false;
  const closeMs = getScheduledTimeMsToday(c.closeTime, nowMs);
  if (closeMs && nowMs >= closeMs) return false;
  return true;
}

let scheduledOpening = false;

export async function maybeScheduledOpen(nowMs = Date.now()) {
  if (scheduledOpening) return;
  scheduledOpening = true;
  lastSchedulerRunAt = nowMs;
  try {
    const todayStr = getKolkataDateStr(nowMs);
    if (!isDbConnected()) {
      const c = memoryState.counter;
      if (!c || c.autoStart !== true) return;

      const closeMs = getScheduledTimeMsToday(c.closeTime, nowMs);
      if (closeMs && nowMs >= closeMs) {
        if (c.status !== 'closed') {
          if (c.status === 'active' && c.servingStartedAt > 0) {
            c.pausedElapsedMs = (c.pausedElapsedMs || 0) + Math.max(0, nowMs - c.servingStartedAt);
          }
          c.status = 'closed';
          c.adminClosed = false;
          c.pauseReason = '';
          c.lastAutoClosedDate = todayStr;
          saveFallbackState();
          emitRealtimeUpdate('counter:closed', { counter: c });
        }
        return;
      }

      const openMs = getScheduledTimeMsToday(c.openTime, nowMs);
      if (openMs && nowMs < openMs) {
        const hasServing = memoryState.tokens.some((t) => t.status === 'serving');
        if (c.status === 'active' && !hasServing) {
          c.status = 'closed';
          c.adminClosed = false;
          c.pauseReason = '';
          saveFallbackState();
        }
        return;
      }

      if (c.adminClosed === true || c.status !== 'closed') return;
      if (c.lastAutoOpenedDate === todayStr) return;
      if (!openMs || nowMs < openMs) return;
      c.status = 'active';
      c.adminClosed = false;
      c.actualStartAt = nowMs;
      c.lastAutoOpenedDate = todayStr;
      c.servingStartedAt = nowMs;
      c.pausedElapsedMs = 0;
      saveFallbackState();
      if (!memoryState.tokens.some((t) => t.status === 'serving') && memoryState.tokens.some((t) => t.status === 'waiting')) {
        await callNextToken();
      } else {
        emitRealtimeUpdate('counter:opened', { counter: c });
      }
      return;
    }

    await ensureSeeded();
    const c = await Counter.findOne({ key: 'default' }).lean();
    if (!c || c.autoStart !== true) return;

    const closeMs = getScheduledTimeMsToday(c.closeTime, nowMs);
    if (closeMs && nowMs >= closeMs) {
      if (c.status !== 'closed') {
        const nextPaused =
          c.status === 'active' && c.servingStartedAt > 0
            ? (c.pausedElapsedMs || 0) + Math.max(0, nowMs - c.servingStartedAt)
            : c.pausedElapsedMs || 0;
        await Counter.findOneAndUpdate(
          { key: 'default', status: { $ne: 'closed' } },
          {
            status: 'closed',
            adminClosed: false,
            pauseReason: '',
            pausedElapsedMs: nextPaused,
            lastAutoClosedDate: todayStr
          }
        );
        emitRealtimeUpdate('counter:closed');
      }
      return;
    }

    const openMs = getScheduledTimeMsToday(c.openTime, nowMs);
    if (openMs && nowMs < openMs) {
      const hasServing = await Token.exists({ status: 'serving' });
      if (c.status === 'active' && !hasServing) {
        await Counter.findOneAndUpdate(
          { key: 'default', status: 'active' },
          { status: 'closed', adminClosed: false, pauseReason: '' }
        );
      }
      return;
    }

    if (c.adminClosed === true || c.status !== 'closed') return;
    if (c.lastAutoOpenedDate === todayStr) return;
    if (!openMs || nowMs < openMs) return;

    const opened = await Counter.findOneAndUpdate(
      { key: 'default', status: 'closed', adminClosed: { $ne: true }, lastAutoOpenedDate: { $ne: todayStr } },
      {
        status: 'active',
        adminClosed: false,
        actualStartAt: nowMs,
        lastAutoOpenedDate: todayStr,
        servingStartedAt: nowMs,
        pausedElapsedMs: 0
      },
      { new: true }
    ).lean();
    if (!opened) return;
    const activeStatuses = await Token.find(
      { status: { $in: ['serving', 'waiting'] } },
      { status: 1, _id: 0 }
    ).lean();
    const hasServing = activeStatuses.some((t) => t.status === 'serving');
    const hasWaiting = activeStatuses.some((t) => t.status === 'waiting');
    if (!hasServing && hasWaiting) {
      await callNextToken();
    } else {
      emitRealtimeUpdate('counter:opened');
    }
  } finally {
    scheduledOpening = false;
  }
}

function computeEtaStats(counter, tokens, nowMs = Date.now()) {
  const perTokenSeconds = Math.max(0, Number(counter?.avgServiceSeconds || 0));
  const serving = (tokens || []).find((t) => t.status === 'serving');
  let servingRemainingSeconds = 0;
  if (serving && perTokenSeconds > 0) {
    const pausedMs = Number(counter?.pausedElapsedMs || 0);
    const startedAt = Number(counter?.servingStartedAt || nowMs);
    const elapsedMs =
      counter?.status === 'active'
        ? pausedMs + Math.max(0, nowMs - startedAt)
        : pausedMs;
    servingRemainingSeconds = Math.max(0, perTokenSeconds - Math.floor(elapsedMs / 1000));
  }

  const scheduledOpenMs = getScheduledTimeMsToday(counter?.openTime, nowMs);
  const scheduledCloseMs = getScheduledTimeMsToday(counter?.closeTime, nowMs);
  const withinCloseBound = !scheduledCloseMs || nowMs < scheduledCloseMs;
  const preOpenActive = Boolean(
    counter?.status === 'closed' &&
    !counter?.adminClosed &&
    !serving &&
    scheduledOpenMs &&
    nowMs < scheduledOpenMs
  );
  const waitingForAdmin = Boolean(
    counter?.status === 'closed' &&
    !counter?.adminClosed &&
    counter?.autoStart !== true &&
    scheduledOpenMs &&
    nowMs >= scheduledOpenMs &&
    withinCloseBound
  );
  const timeUntilOpenSec = preOpenActive ? Math.max(0, Math.ceil((scheduledOpenMs - nowMs) / 1000)) : 0;
  const delaySinceOpenSec =
    waitingForAdmin && scheduledOpenMs
      ? Math.max(0, Math.floor((nowMs - scheduledOpenMs) / 1000))
      : 0;
  const recordedAdjustments = Array.isArray(counter?.delayAdjustments) ? counter.delayAdjustments : [];
  const previewDelaySeconds =
    recordedAdjustments.length > 0
      ? recordedAdjustments.reduce((acc, a) => acc + Math.max(0, Number(a?.deltaSeconds || 0)), 0)
      : Math.max(0, Number(counter?.previewDelaySteps || 0)) * perTokenSeconds;

  return {
    perTokenSeconds,
    previewDelaySeconds,
    servingRemainingSeconds,
    scheduledOpenMs,
    preOpenActive,
    waitingForAdmin,
    timeUntilOpenSec,
    delaySinceOpenSec
  };
}

function enrichTokensWithEta(tokens, counter, etaStats, nowMs = Date.now()) {
  const hasServing = (tokens || []).some((t) => t.status === 'serving');
  const perTokenSec = Math.max(0, Number(etaStats.perTokenSeconds || 0));
  let waitingIdx = 0;
  return (tokens || []).map((t) => {
    const base = {
      ...t,
      tokenUid: t.tokenUid || String(t._id || t.id),
      generatedAt: t.generatedAt || t.createdAt || null
    };
    if (t.status !== 'waiting') {
      return { ...base, estSeconds: 0, estCompletionSeconds: 0, estTurnAt: null, estCompletionAt: null };
    }
    const idx = waitingIdx;
    waitingIdx += 1;

    if (counter?.adminClosed || (counter?.status === 'closed' && !etaStats.preOpenActive && !etaStats.waitingForAdmin)) {
      return { ...base, estSeconds: null, estCompletionSeconds: null, estTurnAt: null, estCompletionAt: null };
    }

    if (perTokenSec <= 0) {
      if (etaStats.preOpenActive) {
        return {
          ...base,
          estSeconds: etaStats.timeUntilOpenSec,
          estCompletionSeconds: etaStats.timeUntilOpenSec,
          estTurnAt: etaStats.scheduledOpenMs,
          estCompletionAt: etaStats.scheduledOpenMs
        };
      }
      if (etaStats.waitingForAdmin) {
        return {
          ...base,
          estSeconds: etaStats.delaySinceOpenSec,
          estCompletionSeconds: etaStats.delaySinceOpenSec,
          estTurnAt: nowMs + etaStats.delaySinceOpenSec * 1000,
          estCompletionAt: nowMs + etaStats.delaySinceOpenSec * 1000
        };
      }
      return { ...base, estSeconds: null, estCompletionSeconds: null, estTurnAt: null, estCompletionAt: null };
    }

    const delaySec = Math.max(0, Number(etaStats.previewDelaySeconds || 0));

    if (etaStats.preOpenActive) {
      const estSeconds = etaStats.timeUntilOpenSec + idx * perTokenSec + delaySec;
      const estCompletionSeconds = estSeconds + perTokenSec;
      const estTurnAt = etaStats.scheduledOpenMs + (idx * perTokenSec + delaySec) * 1000;
      const estCompletionAt = estTurnAt + perTokenSec * 1000;
      return { ...base, estSeconds, estCompletionSeconds, estTurnAt, estCompletionAt };
    }

    if (etaStats.waitingForAdmin) {
      const estSeconds = etaStats.delaySinceOpenSec + idx * perTokenSec + delaySec;
      const estCompletionSeconds = estSeconds + perTokenSec;
      const estTurnAt = nowMs + estSeconds * 1000;
      const estCompletionAt = nowMs + estCompletionSeconds * 1000;
      return { ...base, estSeconds, estCompletionSeconds, estTurnAt, estCompletionAt };
    }

    const estSeconds =
      (hasServing ? etaStats.servingRemainingSeconds + idx * perTokenSec : idx * perTokenSec) +
      delaySec;
    const estCompletionSeconds = estSeconds + perTokenSec;
    const estTurnAt = counter?.status === 'active' ? nowMs + estSeconds * 1000 : null;
    const estCompletionAt = counter?.status === 'active' ? nowMs + estCompletionSeconds * 1000 : null;
    return { ...base, estSeconds, estCompletionSeconds, estTurnAt, estCompletionAt };
  });
}

export async function maybeAutoAdvance() {
  if (autoAdvancing) return;
  autoAdvancing = true;
  try {
    if (!isDbConnected()) {
      const c = memoryState.counter;
      const perSec = Math.max(0, Number(c?.avgServiceSeconds || 0));
      if (c.status !== 'active' || c.autoAdvance === false || perSec <= 0) return;
      const hasServing = memoryState.tokens.some((t) => t.status === 'serving');
      if (!hasServing) return;
      const delaySec = Array.isArray(c.delayAdjustments) && c.delayAdjustments.length > 0
        ? c.delayAdjustments.reduce((acc, a) => acc + Math.max(0, Number(a?.deltaSeconds || 0)), 0)
        : Math.max(0, Number(c.previewDelaySteps || 0)) * perSec;
      const avgMs = (perSec + delaySec) * 1000;
      const elapsed = (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()));
      if (elapsed >= avgMs) {
        await callNextToken({ source: 'auto', expectedEpoch: Number(c.transitionEpoch || 0) });
      }
      return;
    }

    await ensureSeeded();
    const c = await Counter.findOne({ key: 'default' }).lean();
    const perSec = Math.max(0, Number(c?.avgServiceSeconds || 0));
    if (!c || c.status !== 'active' || c.autoAdvance === false || perSec <= 0) return;
    const hasServing = await Token.exists({ status: 'serving' });
    if (!hasServing) return;
    const delaySec = Array.isArray(c.delayAdjustments) && c.delayAdjustments.length > 0
      ? c.delayAdjustments.reduce((acc, a) => acc + Math.max(0, Number(a?.deltaSeconds || 0)), 0)
      : Math.max(0, Number(c.previewDelaySteps || 0)) * perSec;
    const avgMs = (perSec + delaySec) * 1000;
    const elapsed = (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()));
    if (elapsed >= avgMs) {
      await callNextToken({ source: 'auto', expectedEpoch: Number(c.transitionEpoch || 0) });
    }
  } finally {
    autoAdvancing = false;
  }
}

const ADMIN_TOKEN_SECRET =
  process.env.ADMIN_TOKEN_SECRET ||
  process.env.JWT_SECRET ||
  crypto.randomBytes(32).toString('hex');
if (!process.env.ADMIN_TOKEN_SECRET && !process.env.JWT_SECRET) {
  console.warn('Warning: ADMIN_TOKEN_SECRET / JWT_SECRET not set; using ephemeral runtime secret.');
}
const ADMIN_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SHORT_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_SESSIONS_PER_ADMIN = 5;

function sanitizeAdmin(doc) {
  if (!doc) return null;
  const { password, resetCodeHash, resetCodeExpiresAt, __v, ...safe } = doc;
  const role = safe.role || 'none';
  return {
    ...safe,
    role,
    permissions: getRolePermissions(role),
    id: String(safe._id || safe.id || '')
  };
}

async function hashPassword(plain) {
  return argon2.hash(String(plain), {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });
}

async function verifyPassword(plain, stored) {
  const candidate = String(plain || '');
  const saved = String(stored || '');
  if (!candidate || !saved) return false;
  if (saved.startsWith('$argon2')) {
    try {
      return await argon2.verify(saved, candidate);
    } catch {
      return false;
    }
  }
  if (saved.startsWith('scrypt$')) {
    const parts = saved.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    const derived = crypto.scryptSync(candidate, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  return false;
}

function createAdminToken(admin, sid = '', exp = Date.now() + ADMIN_TOKEN_TTL_MS) {
  const payload = Buffer.from(
    JSON.stringify({
      id: String(admin?._id || admin?.id || ''),
      email: String(admin?.email || '').trim().toLowerCase(),
      sid,
      exp
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function issueAdminSession(admin, rememberMe = true) {
  const nowMs = Date.now();
  const ttlMs = rememberMe ? ADMIN_TOKEN_TTL_MS : ADMIN_SHORT_TTL_MS;
  const exp = nowMs + ttlMs;
  const sid = crypto.randomUUID();
  const adminId = String(admin?._id || admin?.id || '');

  if (!isDbConnected()) {
    memoryState.sessions = (memoryState.sessions || []).filter((s) => s.expiresAt > nowMs);
    const sameAdmin = memoryState.sessions.filter((s) => s.adminId === adminId);
    if (sameAdmin.length >= MAX_SESSIONS_PER_ADMIN) {
      const oldestSid = sameAdmin[0].sid;
      memoryState.sessions = memoryState.sessions.filter((s) => s.sid !== oldestSid);
    }
    memoryState.sessions.push({ sid, adminId, expiresAt: exp });
    saveFallbackState();
  } else {
    await Session.deleteMany({ expiresAt: { $lte: new Date(nowMs) } });
    const existing = await Session.find({ adminId }).sort({ createdAt: 1 }).lean();
    if (existing.length >= MAX_SESSIONS_PER_ADMIN) {
      const toRemove = existing.slice(0, existing.length - MAX_SESSIONS_PER_ADMIN + 1).map((s) => s.sid);
      await Session.deleteMany({ sid: { $in: toRemove } });
    }
    await Session.create({ sid, adminId, expiresAt: new Date(exp) });
  }

  return {
    token: createAdminToken(admin, sid, exp),
    maxAgeSec: Math.floor(ttlMs / 1000)
  };
}

export async function revokeAdminSession(authToken) {
  const parsed = parseVerifiedAdminToken(authToken);
  if (!parsed?.sid) return;
  if (!isDbConnected()) {
    memoryState.sessions = (memoryState.sessions || []).filter((s) => s.sid !== parsed.sid);
    saveFallbackState();
    return;
  }
  await Session.deleteOne({ sid: parsed.sid });
}

function parseVerifiedAdminToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payloadB64).digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function authenticateAdminToken(authToken) {
  const parsed = parseVerifiedAdminToken(authToken);
  if (!parsed) return null;
  const cleanEmail = String(parsed.email || '').trim().toLowerCase();
  const nowMs = Date.now();
  if (!isDbConnected()) {
    if (parsed.sid) {
      const activeSess = (memoryState.sessions || []).find(
        (s) => s.sid === parsed.sid && s.expiresAt > nowMs
      );
      if (!activeSess) return null;
    }
    const found = memoryState.admins.find(
      (a) => (parsed.id && String(a._id || a.id) === String(parsed.id)) || a.email === cleanEmail
    );
    return found ? { adminDoc: found, safeAdmin: sanitizeAdmin(found) } : null;
  }
  await ensureSeeded();
  if (parsed.sid) {
    const activeSess = await Session.findOne({ sid: parsed.sid, expiresAt: { $gt: new Date(nowMs) } }).lean();
    if (!activeSess) return null;
  }
  let adminDoc = null;
  if (parsed.id && mongoose.Types.ObjectId.isValid(parsed.id)) {
    adminDoc = await Admin.findById(parsed.id).lean();
  }
  if (!adminDoc && cleanEmail) {
    adminDoc = await Admin.findOne({ email: cleanEmail }).lean();
  }
  return adminDoc ? { adminDoc, safeAdmin: sanitizeAdmin(adminDoc) } : null;
}

export async function getAdminMe(authToken) {
  const auth = await authenticateAdminToken(authToken);
  if (!auth) {
    throw Object.assign(new Error('Unauthorized. Please sign in as an admin.'), { status: 401 });
  }
  return auth.safeAdmin;
}

function formatTime12h(hhmm) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return '';
  let h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${suffix}`;
}

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code || '').trim()).digest('hex');
}

export async function getPublicSnapshot() {
  const nowMs = Date.now();
  if (!isDbConnected()) {
    const etaMeta = computeEtaStats(memoryState.counter, memoryState.tokens, nowMs);
    const enrichedCounter = {
      ...memoryState.counter,
      scheduledOpenMs: etaMeta.scheduledOpenMs,
      preOpenActive: etaMeta.preOpenActive,
      waitingForAdmin: etaMeta.waitingForAdmin,
      delaySinceOpenSec: etaMeta.delaySinceOpenSec
    };
    const activeTokens = enrichTokensWithEta(
      memoryState.tokens.filter((t) => t.status === 'serving' || t.status === 'waiting'),
      enrichedCounter,
      etaMeta,
      nowMs
    );
    return {
      dbConnected: false,
      serverTime: nowMs,
      collegeName: memoryState.counter.collegeName || 'Enter College Name',
      counter: enrichedCounter,
      etaMeta,
      tokens: activeTokens
    };
  }
  await ensureSeeded();
  const [counter, activeTokensRaw] = await Promise.all([
    Counter.findOne({ key: 'default' }).lean(),
    Token.find({ status: { $in: ['serving', 'waiting'] } }).sort({ createdAt: 1, id: 1 }).lean()
  ]);
  const etaMeta = computeEtaStats(counter, activeTokensRaw, nowMs);
  const enrichedCounter = counter
    ? {
        ...counter,
        scheduledOpenMs: etaMeta.scheduledOpenMs,
        preOpenActive: etaMeta.preOpenActive,
        waitingForAdmin: etaMeta.waitingForAdmin,
        delaySinceOpenSec: etaMeta.delaySinceOpenSec
      }
    : null;
  const snap = {
    dbConnected: true,
    serverTime: nowMs,
    collegeName: counter?.collegeName || 'Enter College Name',
    counter: enrichedCounter,
    etaMeta,
    tokens: enrichTokensWithEta(activeTokensRaw, enrichedCounter, etaMeta, nowMs)
  };
  cachedPublicState = { ...snap, admin: null, tokens: [], deletedHistory: [] };
  cachedPublicStateAt = nowMs;
  return snap;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

function clampPageSize(rawLimit, fallback = DEFAULT_PAGE_SIZE) {
  const n = Number(rawLimit);
  if (!Number.isFinite(n) || n < 1) return Math.min(MAX_PAGE_SIZE, fallback);
  return Math.min(MAX_PAGE_SIZE, Math.floor(n));
}

function encodeCursor(doc) {
  if (!doc) return '';
  const ts = doc.createdAt ? new Date(doc.createdAt).toISOString() : '';
  const oid = String(doc._id || doc.id || '');
  return ts && oid ? `${ts}|${oid}` : '';
}

function parseCursor(cursorStr) {
  const raw = String(cursorStr || '').trim();
  if (!raw || !raw.includes('|')) return null;
  const [ts, id] = raw.split('|');
  const date = new Date(ts);
  if (Number.isNaN(date.getTime()) || !id) return null;
  return { date, id };
}

function buildMongoCursorCondition(cursorStr) {
  const parsed = parseCursor(cursorStr);
  if (!parsed) return null;
  if (mongoose.Types.ObjectId.isValid(parsed.id)) {
    const oid = new mongoose.Types.ObjectId(parsed.id);
    return {
      $or: [
        { createdAt: { $lt: parsed.date } },
        { createdAt: parsed.date, _id: { $lt: oid } }
      ]
    };
  }
  return { createdAt: { $lt: parsed.date } };
}

export async function getFullState(authToken = '', options = {}) {
  const nowMs = Date.now();
  const scope = String(options?.scope || (authToken ? 'admin' : 'full')).toLowerCase();
  if (scope === 'public' && !authToken && cachedPublicState && nowMs - cachedPublicStateAt < 1500) {
    return { ...cachedPublicState, serverTime: nowMs };
  }
  if (nowMs - lastSchedulerRunAt >= 2500) {
    await maybeScheduledOpen(nowMs);
    await maybeAutoAdvance();
  }
  const targetTokenUid = String(options?.tokenUid || '').trim();
  const targetTokenId = String(options?.tokenId || '').trim();
  const tokensLimit = clampPageSize(options?.tokensLimit, MAX_PAGE_SIZE);
  const historyLimit = clampPageSize(options?.historyLimit, DEFAULT_PAGE_SIZE);
  const auth = authToken ? await authenticateAdminToken(authToken) : null;
  const canReadAdminQueue = Boolean(auth?.safeAdmin && hasPermission(auth.safeAdmin, PERMISSIONS.QUEUE_READ));
  const canReadHistory = Boolean(auth?.safeAdmin && hasPermission(auth.safeAdmin, PERMISSIONS.HISTORY_READ));

  if (!isDbConnected()) {
    const etaMeta = computeEtaStats(memoryState.counter, memoryState.tokens, nowMs);
    const enrichedCounter = {
      ...memoryState.counter,
      scheduledOpenMs: etaMeta.scheduledOpenMs,
      preOpenActive: etaMeta.preOpenActive,
      waitingForAdmin: etaMeta.waitingForAdmin,
      delaySinceOpenSec: etaMeta.delaySinceOpenSec
    };
    const allEnriched =
      scope === 'public'
        ? []
        : enrichTokensWithEta(memoryState.tokens, enrichedCounter, etaMeta, nowMs);
    const scopedTokens =
      scope === 'token'
        ? allEnriched.filter(
            (t) =>
              t.status === 'serving' ||
              t.status === 'waiting' ||
              (targetTokenUid && t.tokenUid === targetTokenUid) ||
              (targetTokenId && t.id === targetTokenId)
          )
        : allEnriched.slice(-tokensLimit);
    const histSlice = canReadHistory && (scope === 'admin' || scope === 'full')
      ? memoryState.deletedHistory.slice(0, historyLimit)
      : [];
    return {
      dbConnected: false,
      serverTime: nowMs,
      collegeName: memoryState.counter.collegeName || 'Enter College Name',
      counter: enrichedCounter,
      etaMeta,
      admin: auth ? auth.safeAdmin : null,
      tokens: (scope === 'admin' && !canReadAdminQueue) ? [] : scopedTokens,
      deletedHistory: histSlice,
      tokensPageInfo: {
        limit: tokensLimit,
        maxLimit: MAX_PAGE_SIZE,
        hasMore: allEnriched.length > tokensLimit,
        nextCursor: ''
      },
      historyPageInfo: {
        limit: historyLimit,
        maxLimit: MAX_PAGE_SIZE,
        hasMore: memoryState.deletedHistory.length > historyLimit,
        nextCursor: ''
      }
    };
  }

  await ensureSeeded();
  const counterPromise = Counter.findOne({ key: 'default' }).lean();
  let tokensPromise;
  if (scope === 'public' || (scope === 'admin' && !canReadAdminQueue)) {
    tokensPromise = Token.find({ status: { $in: ['serving', 'waiting'] } }, { id: 1, status: 1, createdAt: 1 }).lean();
  } else if (scope === 'token') {
    const orFilter = [{ status: { $in: ['serving', 'waiting'] } }];
    if (targetTokenUid) orFilter.push({ tokenUid: targetTokenUid });
    if (targetTokenId) orFilter.push({ id: targetTokenId });
    tokensPromise = Token.find({ $or: orFilter }).sort({ createdAt: 1, id: 1 }).lean();
  } else {
    tokensPromise = Token.find().sort({ createdAt: -1, _id: -1 }).limit(tokensLimit + 1).lean();
  }
  const historyPromise =
    canReadHistory && (scope === 'admin' || scope === 'full')
      ? DeletedHistory.find().sort({ createdAt: -1, _id: -1 }).limit(historyLimit + 1).lean()
      : Promise.resolve([]);

  const [counter, rawTokens, rawHistory] = await Promise.all([
    counterPromise,
    tokensPromise,
    historyPromise
  ]);
  const isAdminList = scope === 'admin' || scope === 'full';
  const hasMoreTokens = isAdminList && canReadAdminQueue && rawTokens.length > tokensLimit;
  const trimmedTokens = hasMoreTokens ? rawTokens.slice(0, tokensLimit) : rawTokens;
  const orderedTokens = isAdminList && canReadAdminQueue ? [...trimmedTokens].reverse() : trimmedTokens;

  const hasMoreHistory = rawHistory.length > historyLimit;
  const deletedHistory = hasMoreHistory ? rawHistory.slice(0, historyLimit) : rawHistory;

  const etaMeta = computeEtaStats(counter, orderedTokens, nowMs);
  const enrichedCounter = counter
    ? {
        ...counter,
        scheduledOpenMs: etaMeta.scheduledOpenMs,
        preOpenActive: etaMeta.preOpenActive,
        waitingForAdmin: etaMeta.waitingForAdmin,
        delaySinceOpenSec: etaMeta.delaySinceOpenSec
      }
    : null;
  const result = {
    dbConnected: true,
    serverTime: nowMs,
    collegeName: counter?.collegeName || 'Enter College Name',
    counter: enrichedCounter,
    etaMeta,
    admin: auth ? auth.safeAdmin : null,
    tokens: scope === 'public' || (scope === 'admin' && !canReadAdminQueue) ? [] : enrichTokensWithEta(orderedTokens, enrichedCounter, etaMeta, nowMs),
    deletedHistory,
    tokensPageInfo: {
      limit: tokensLimit,
      maxLimit: MAX_PAGE_SIZE,
      hasMore: hasMoreTokens,
      nextCursor: hasMoreTokens && trimmedTokens.length > 0 ? encodeCursor(trimmedTokens[trimmedTokens.length - 1]) : ''
    },
    historyPageInfo: {
      limit: historyLimit,
      maxLimit: MAX_PAGE_SIZE,
      hasMore: hasMoreHistory,
      nextCursor: hasMoreHistory && deletedHistory.length > 0 ? encodeCursor(deletedHistory[deletedHistory.length - 1]) : ''
    }
  };
  if (scope === 'public' && !authToken) {
    cachedPublicState = result;
    cachedPublicStateAt = nowMs;
  }
  return result;
}

export async function getPaginatedTokens({ cursor = '', limit = DEFAULT_PAGE_SIZE, status = '', q = '' } = {}) {
  const safeLimit = clampPageSize(limit, DEFAULT_PAGE_SIZE);
  const cleanStatus = String(status || '').trim().toLowerCase();
  const cleanQ = String(q || '').trim();
  const nowMs = Date.now();

  if (!isDbConnected()) {
    const etaMeta = computeEtaStats(memoryState.counter, memoryState.tokens, nowMs);
    let list = enrichTokensWithEta([...memoryState.tokens].reverse(), memoryState.counter, etaMeta, nowMs);
    if (cleanStatus && cleanStatus !== 'all') {
      list = list.filter((t) => t.status === cleanStatus);
    }
    if (cleanQ) {
      const ql = cleanQ.toLowerCase();
      list = list.filter(
        (t) =>
          String(t.id || '').toLowerCase().includes(ql) ||
          String(t.name || '').toLowerCase().includes(ql) ||
          String(t.enrollment || '').toLowerCase().includes(ql)
      );
    }
    const parsed = parseCursor(cursor);
    if (parsed) {
      const idx = list.findIndex((t) => String(t._id || t.id) === parsed.id);
      if (idx >= 0) list = list.slice(idx + 1);
    }
    const hasMore = list.length > safeLimit;
    const items = hasMore ? list.slice(0, safeLimit) : list;
    return {
      items,
      pageInfo: {
        limit: safeLimit,
        maxLimit: MAX_PAGE_SIZE,
        hasMore,
        nextCursor: hasMore && items.length > 0 ? encodeCursor({ createdAt: items[items.length - 1].generatedAt || nowMs, id: items[items.length - 1].id }) : ''
      }
    };
  }

  await ensureSeeded();
  const filter = {};
  if (cleanStatus && cleanStatus !== 'all' && ['waiting', 'serving', 'completed', 'cancelled'].includes(cleanStatus)) {
    filter.status = cleanStatus;
  }
  if (cleanQ) {
    const escaped = cleanQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(escaped, 'i');
    filter.$or = [{ id: rx }, { name: rx }, { enrollment: rx }];
  }
  const cursorCond = buildMongoCursorCondition(cursor);
  const finalQuery = cursorCond ? { $and: [filter, cursorCond] } : filter;

  const [counter, activeQueue, docs] = await Promise.all([
    Counter.findOne({ key: 'default' }).lean(),
    Token.find({ status: { $in: ['serving', 'waiting'] } }).sort({ createdAt: 1, id: 1 }).lean(),
    Token.find(finalQuery).sort({ createdAt: -1, _id: -1 }).limit(safeLimit + 1).lean()
  ]);
  const hasMore = docs.length > safeLimit;
  const rawItems = hasMore ? docs.slice(0, safeLimit) : docs;
  const etaMeta = computeEtaStats(counter, activeQueue, nowMs);
  const etaById = new Map(
    enrichTokensWithEta(activeQueue, counter, etaMeta, nowMs).map((t) => [t.id, t.estSeconds])
  );
  const items = rawItems.map((t) => ({
    ...t,
    estSeconds: etaById.has(t.id) ? etaById.get(t.id) : null
  }));

  return {
    items,
    pageInfo: {
      limit: safeLimit,
      maxLimit: MAX_PAGE_SIZE,
      hasMore,
      nextCursor: hasMore && rawItems.length > 0 ? encodeCursor(rawItems[rawItems.length - 1]) : ''
    }
  };
}

export async function getDeletedHistoryReport(options = {}) {
  const limit = clampPageSize(options?.limit, DEFAULT_PAGE_SIZE);
  const cursor = String(options?.cursor || '').trim();
  if (!isDbConnected()) {
    let list = memoryState.deletedHistory;
    const parsed = parseCursor(cursor);
    if (parsed) {
      const idx = list.findIndex((h) => String(h._id || h.id) === parsed.id);
      if (idx >= 0) list = list.slice(idx + 1);
    }
    const hasMore = list.length > limit;
    const deletedHistory = hasMore ? list.slice(0, limit) : list;
    return {
      collegeName: memoryState.counter.collegeName || 'Enter College Name',
      counter: memoryState.counter,
      deletedHistory,
      items: deletedHistory,
      pageInfo: {
        limit,
        maxLimit: MAX_PAGE_SIZE,
        hasMore,
        nextCursor: hasMore && deletedHistory.length > 0 ? encodeCursor(deletedHistory[deletedHistory.length - 1]) : ''
      }
    };
  }
  await ensureSeeded();
  const cursorCond = buildMongoCursorCondition(cursor);
  const [counter, docs] = await Promise.all([
    Counter.findOne({ key: 'default' }).lean(),
    DeletedHistory.find(cursorCond || {}).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean()
  ]);
  const hasMore = docs.length > limit;
  const deletedHistory = hasMore ? docs.slice(0, limit) : docs;
  return {
    collegeName: counter?.collegeName || 'Enter College Name',
    counter,
    deletedHistory,
    items: deletedHistory,
    pageInfo: {
      limit,
      maxLimit: MAX_PAGE_SIZE,
      hasMore,
      nextCursor: hasMore && deletedHistory.length > 0 ? encodeCursor(deletedHistory[deletedHistory.length - 1]) : ''
    }
  };
}

function buildDeletedRecord(tok, reason, deletedTime, statusOverride) {
  const validStatuses = ['waiting', 'serving', 'completed', 'cancelled'];
  const rawStatus = statusOverride !== undefined ? statusOverride : tok?.status;
  const statusAtDeletion = validStatuses.includes(rawStatus) ? rawStatus : 'unknown';
  return {
    id: tok.id,
    name: tok.name,
    mobile: tok.mobile || '',
    enrollment: tok.enrollment || '',
    dept: tok.dept || '',
    year: tok.year || '',
    purpose: tok.purpose || '',
    generatedTime: tok.time || '',
    generatedAt: tok.generatedAt || tok.createdAt || null,
    deletedAt: new Date(),
    statusAtDeletion,
    reason,
    time: deletedTime
  };
}

export async function createToken(payload) {
  const cleanName = String(payload?.name || '').trim();
  const cleanEnrollment = String(payload?.enrollment || '').trim().toUpperCase();
  const cleanPurpose = String(payload?.purpose || '').trim();
  if (!cleanName || !cleanEnrollment || !cleanPurpose) {
    throw Object.assign(new Error('Student name, enrollment number, and purpose are required.'), { status: 400 });
  }

  const now = new Date();
  const t = nowTime();
  await maybeScheduledOpen(now.getTime());
  if (!isDbConnected()) {
    const c = memoryState.counter;
    if (c.status !== 'active' && !isPreOpenTokenAllowed(c, now.getTime())) {
      throw Object.assign(
        new Error(c.adminClosed ? 'Counter is administratively closed' : 'Counter is not active'),
        { status: 400 }
      );
    }
    const existingIds = new Set(memoryState.tokens.map((x) => x.id));
    let seq = memoryState.counter.nextNum;
    while (existingIds.has('F-' + String(seq).padStart(3, '0'))) {
      seq += 1;
    }
    memoryState.counter.nextNum = seq + 1;
    const id = 'F-' + String(seq).padStart(3, '0');
    const shouldServeNow =
      c.status === 'active' &&
      !memoryState.tokens.some((x) => x.status === 'serving' || x.status === 'waiting');
    const token = {
      tokenUid: crypto.randomUUID(),
      id,
      name: cleanName,
      enrollment: cleanEnrollment,
      mobile: String(payload.mobile || '').trim(),
      dept: payload.dept || 'Walk-in',
      year: payload.year || 'First Year',
      purpose: cleanPurpose,
      status: shouldServeNow ? 'serving' : 'waiting',
      time: t,
      generatedAt: now.toISOString(),
      ...(shouldServeNow
        ? { servingStartedAt: now.toISOString(), completedAt: null, activeDurationMs: 0, processingSeconds: null }
        : {})
    };
    memoryState.tokens.push(token);
    if (shouldServeNow) {
      c.servingStartedAt = now.getTime();
      c.pausedElapsedMs = 0;
      c.transitionEpoch = Number(c.transitionEpoch || 0) + 1;
    }
    saveFallbackState();
    return token;
  }

  await ensureSeeded();
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const counterBefore = await Counter.findOneAndUpdate(
      {
        key: 'default',
        $or: [
          { status: 'active' },
          { status: 'closed', adminClosed: { $ne: true }, preOpenBooking: { $ne: false }, openTime: /^\d{2}:\d{2}$/ }
        ]
      },
      { $inc: { nextNum: 1 } },
      { new: false }
    ).lean();

    if (!counterBefore) {
      throw Object.assign(new Error('Counter is not active'), { status: 400 });
    }
    if (counterBefore.status !== 'active' && !isPreOpenTokenAllowed(counterBefore, now.getTime())) {
      throw Object.assign(new Error('Counter is closed'), { status: 400 });
    }

    const seq = Math.max(1, Number(counterBefore.nextNum || 1));
    const id = 'F-' + String(seq).padStart(3, '0');
    try {
      const tokenDoc = await Token.create({
        tokenUid: crypto.randomUUID(),
        id,
        name: cleanName,
        enrollment: cleanEnrollment,
        mobile: String(payload.mobile || '').trim(),
        dept: payload.dept || 'Walk-in',
        year: payload.year || 'First Year',
        purpose: cleanPurpose,
        status: 'waiting',
        time: t,
        generatedAt: now
      });
      let resultToken = tokenDoc.toObject();
      if (counterBefore.status === 'active') {
        while (advancingQueue) {
          await new Promise((r) => setTimeout(r, 15));
        }
        advancingQueue = true;
        try {
          const [freshCounter, hasAhead] = await Promise.all([
            Counter.findOne({ key: 'default' }).lean(),
            Token.exists({ _id: { $ne: tokenDoc._id }, status: { $in: ['serving', 'waiting'] } })
          ]);
          if (freshCounter?.status === 'active' && !hasAhead) {
            const promoted = await Token.findOneAndUpdate(
              { _id: tokenDoc._id, status: 'waiting' },
              {
                status: 'serving',
                servingStartedAt: now,
                completedAt: null,
                activeDurationMs: 0,
                processingSeconds: null
              },
              { new: true }
            ).lean();
            if (promoted) {
              resultToken = promoted;
              await Counter.findOneAndUpdate(
                { key: 'default', status: 'active' },
                { servingStartedAt: now.getTime(), pausedElapsedMs: 0, $inc: { transitionEpoch: 1 } }
              );
            }
          }
        } finally {
          advancingQueue = false;
        }
      }
      return resultToken;
    } catch (err) {
      if (err?.code === 11000) {
        const msg = String(err.message || '');
        if (err?.keyPattern?.tokenId || msg.includes('tokenId_1')) {
          legacyIndexesChecked = false;
          await dropLegacyTokenIndexes();
          continue;
        }
        const isIdConflict =
          !err?.keyPattern ||
          Boolean(err.keyPattern.id) ||
          msg.includes('id_1');
        if (!isIdConflict) {
          throw err;
        }
        const existingIds = await Token.find({}, { id: 1, _id: 0 }).lean();
        let maxSeq = seq;
        for (const doc of existingIds) {
          const m = /^F-(\d+)$/i.exec(String(doc?.id || ''));
          if (m) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
          }
        }
        const targetNext = maxSeq + 1;
        await Counter.findOneAndUpdate(
          { key: 'default', nextNum: { $lt: targetNext } },
          { $set: { nextNum: targetNext } }
        );
        continue;
      }
      throw err;
    }
  }
  throw Object.assign(new Error('Unable to allocate unique token number. Please try again.'), { status: 409 });
}

export async function updateToken(id, updates) {
  const now = new Date();
  if (!isDbConnected()) {
    const tok = memoryState.tokens.find((x) => x.id === id);
    if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
    const prevStatus = tok.status;
    Object.assign(tok, updates);
    if (updates.enrollment) tok.enrollment = tok.enrollment.toUpperCase();
    if (updates.status === 'serving' && prevStatus !== 'serving') {
      tok.servingStartedAt = now.toISOString();
      tok.completedAt = null;
      tok.activeDurationMs = 0;
      tok.processingSeconds = null;
      memoryState.counter.servingStartedAt = Date.now();
      memoryState.counter.pausedElapsedMs = 0;
    } else if (updates.status === 'completed' && prevStatus === 'serving') {
      const c = memoryState.counter;
      const elapsedMs =
        c.status === 'active'
          ? (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()))
          : (c.pausedElapsedMs || tok.activeDurationMs || 0);
      tok.completedAt = now.toISOString();
      tok.activeDurationMs = elapsedMs;
      tok.processingSeconds = Math.max(1, Math.round(elapsedMs / 1000));
    }
    saveFallbackState();
    return tok;
  }
  if (updates.enrollment) updates.enrollment = updates.enrollment.toUpperCase();
  const existing = await Token.findOne({ id }).lean();
  if (!existing) throw Object.assign(new Error('Token not found'), { status: 404 });
  const patch = { ...updates };
  if (updates.status === 'serving' && existing.status !== 'serving') {
    patch.servingStartedAt = now;
    patch.completedAt = null;
    patch.activeDurationMs = 0;
    patch.processingSeconds = null;
    await Counter.findOneAndUpdate({ key: 'default' }, { servingStartedAt: Date.now(), pausedElapsedMs: 0 });
  } else if (updates.status === 'completed' && existing.status === 'serving') {
    const c = await Counter.findOne({ key: 'default' }).lean();
    const elapsedMs =
      c?.status === 'active'
        ? (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()))
        : (c?.pausedElapsedMs || existing.activeDurationMs || 0);
    patch.completedAt = now;
    patch.activeDurationMs = elapsedMs;
    patch.processingSeconds = Math.max(1, Math.round(elapsedMs / 1000));
  }
  const tok = await Token.findOneAndUpdate({ id }, patch, { new: true }).lean();
  return tok;
}

export async function cancelToken(id) {
  const t = nowTime();
  if (!isDbConnected()) {
    const tok = memoryState.tokens.find((x) => x.id === id);
    if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
    const prevStatus = tok.status;
    tok.status = 'cancelled';
    memoryState.deletedHistory.unshift(buildDeletedRecord(tok, 'Cancelled by student', t, prevStatus));
    saveFallbackState();
    return tok;
  }
  const prev = await Token.findOneAndUpdate({ id }, { status: 'cancelled' }).lean();
  if (!prev) throw Object.assign(new Error('Token not found'), { status: 404 });
  await DeletedHistory.create(buildDeletedRecord(prev, 'Cancelled by student', t, prev.status));
  return { ...prev, status: 'cancelled' };
}

export async function deleteToken(id) {
  const t = nowTime();
  if (!isDbConnected()) {
    const idx = memoryState.tokens.findIndex((x) => x.id === id);
    if (idx < 0) throw Object.assign(new Error('Token not found'), { status: 404 });
    const [removed] = memoryState.tokens.splice(idx, 1);
    memoryState.deletedHistory.unshift(buildDeletedRecord(removed, 'Deleted by admin', t));
    saveFallbackState();
    return removed;
  }
  const removed = await Token.findOneAndDelete({ id }).lean();
  if (!removed) throw Object.assign(new Error('Token not found'), { status: 404 });
  await DeletedHistory.create(buildDeletedRecord(removed, 'Deleted by admin', t));
  return removed;
}

let advancingQueue = false;

export async function callNextToken({ source = 'manual', expectedEpoch = null } = {}) {
  if (advancingQueue) {
    return getFullState();
  }
  advancingQueue = true;
  try {
    const now = new Date();
    const nowMs = now.getTime();
    if (!isDbConnected()) {
      const c = memoryState.counter;
      if (expectedEpoch !== null && Number(c.transitionEpoch || 0) !== expectedEpoch) {
        return getFullState();
      }
      const prevTimingState = {
        servingStartedAt: c.servingStartedAt || 0,
        pausedElapsedMs: c.pausedElapsedMs || 0,
        transitionEpoch: c.transitionEpoch || 0
      };
      const current = memoryState.tokens.find((t) => t.status === 'serving');
      let completedAtMs = 0;
      if (current) {
        const elapsedMs =
          c.status === 'active'
            ? (c.pausedElapsedMs || 0) + Math.max(0, nowMs - (c.servingStartedAt || nowMs))
            : (c.pausedElapsedMs || current.activeDurationMs || 0);
        current.status = 'completed';
        current.completedAt = now.toISOString();
        current.activeDurationMs = elapsedMs;
        current.processingSeconds = Math.max(1, Math.round(elapsedMs / 1000));
        completedAtMs = nowMs;
      }
      const nextWait = memoryState.tokens.find((t) => t.status === 'waiting');
      if (nextWait) {
        nextWait.status = 'serving';
        nextWait.servingStartedAt = now.toISOString();
        nextWait.completedAt = null;
        nextWait.activeDurationMs = 0;
        nextWait.processingSeconds = null;
      }
      c.servingStartedAt = nowMs;
      c.pausedElapsedMs = 0;
      c.lastNextActionAt = nowMs;
      c.transitionEpoch = Number(c.transitionEpoch || 0) + 1;
      c.previewDelaySteps = 0;
      c.previewTokenId = '';
      c.delayAdjustments = [];

      const activeOrder = memoryState.tokens
        .filter((t) => t.status === 'serving' || t.status === 'waiting')
        .map((t) => t.id);
      if (!Array.isArray(memoryState.transitionHistory)) memoryState.transitionHistory = [];
      memoryState.transitionHistory.unshift({
        action: source === 'auto' ? 'next_auto' : 'next_manual',
        previousServingTokenId: current?.id || '',
        newServingTokenId: nextWait?.id || '',
        previousTokenStatus: current ? 'completed' : '',
        newTokenStatus: nextWait ? 'serving' : '',
        queueOrder: activeOrder,
        calledAt: nextWait ? nowMs : 0,
        actionAt: nowMs,
        completedAt: completedAtMs,
        previousTimingState: prevTimingState,
        restoredTimingState: { servingStartedAt: nowMs, pausedElapsedMs: 0, transitionEpoch: c.transitionEpoch },
        remainingServiceMs: Math.max(0, Number(c.avgServiceSeconds || 0) * 1000),
        completionReversed: false
      });
      if (memoryState.transitionHistory.length > 100) memoryState.transitionHistory.length = 100;

      saveFallbackState();
      emitRealtimeUpdate('queue:next', { tokenUid: nextWait?.tokenUid || current?.tokenUid });
      return getFullState();
    }

    const [c, current] = await Promise.all([
      Counter.findOne({ key: 'default' }).lean(),
      Token.findOne({ status: 'serving' })
    ]);
    if (expectedEpoch !== null && Number(c?.transitionEpoch || 0) !== expectedEpoch) {
      return getFullState();
    }
    const prevTimingState = {
      servingStartedAt: c?.servingStartedAt || 0,
      pausedElapsedMs: c?.pausedElapsedMs || 0,
      transitionEpoch: c?.transitionEpoch || 0
    };
    let completedAtMs = 0;
    if (current) {
      const elapsedMs =
        c?.status === 'active'
          ? (c.pausedElapsedMs || 0) + Math.max(0, nowMs - (c.servingStartedAt || nowMs))
          : (c?.pausedElapsedMs || current.activeDurationMs || 0);
      current.status = 'completed';
      current.completedAt = now;
      current.activeDurationMs = elapsedMs;
      current.processingSeconds = Math.max(1, Math.round(elapsedMs / 1000));
      completedAtMs = nowMs;
      await current.save();
    }
    const nextWait = await Token.findOneAndUpdate(
      { status: 'waiting' },
      {
        status: 'serving',
        servingStartedAt: now,
        completedAt: null,
        activeDurationMs: 0,
        processingSeconds: null
      },
      { sort: { createdAt: 1, id: 1 }, new: true }
    ).lean();
    const nextEpoch = Number(c?.transitionEpoch || 0) + 1;
    const [, activeTokens] = await Promise.all([
      Counter.findOneAndUpdate(
        { key: 'default' },
        {
          servingStartedAt: nowMs,
          pausedElapsedMs: 0,
          lastNextActionAt: nowMs,
          transitionEpoch: nextEpoch,
          previewDelaySteps: 0,
          previewTokenId: '',
          delayAdjustments: []
        }
      ),
      Token.find({ status: { $in: ['serving', 'waiting'] } }, { id: 1, tokenUid: 1 }).sort({ createdAt: 1, id: 1 }).lean()
    ]);
    await QueueTransition.create({
      action: source === 'auto' ? 'next_auto' : 'next_manual',
      previousServingTokenId: current?.id || '',
      newServingTokenId: nextWait?.id || '',
      previousTokenStatus: current ? 'completed' : '',
      newTokenStatus: nextWait ? 'serving' : '',
      queueOrder: activeTokens.map((t) => t.id),
      calledAt: nextWait ? nowMs : 0,
      actionAt: nowMs,
      completedAt: completedAtMs,
      previousTimingState: prevTimingState,
      restoredTimingState: { servingStartedAt: nowMs, pausedElapsedMs: 0, transitionEpoch: nextEpoch },
      remainingServiceMs: Math.max(0, Number(c?.avgServiceSeconds || 0) * 1000),
      completionReversed: false
    });
    emitRealtimeUpdate('queue:next', { tokenUid: nextWait?.tokenUid || current?.tokenUid });
    return getFullState();
  } finally {
    advancingQueue = false;
  }
}

export async function prevToken() {
  if (advancingQueue) {
    return getFullState();
  }
  advancingQueue = true;
  try {
    const now = new Date();
    const nowMs = now.getTime();
    if (!isDbConnected()) {
      const c = memoryState.counter;
      const completedTokens = memoryState.tokens.filter((t) => t.status === 'completed');
      const prevCompleted = completedTokens[completedTokens.length - 1];
      if (!prevCompleted) {
        return getFullState();
      }

      const prevTimingState = {
        servingStartedAt: c.servingStartedAt || 0,
        pausedElapsedMs: c.pausedElapsedMs || 0,
        transitionEpoch: c.transitionEpoch || 0
      };
      const current = memoryState.tokens.find((t) => t.status === 'serving');
      if (current) {
        current.status = 'waiting';
        current.completedAt = null;
        current.servingStartedAt = null;
        current.activeDurationMs = 0;
        current.processingSeconds = null;
      }

      const avgMs = Math.max(0, Number(c.avgServiceSeconds || 0)) * 1000;
      const priorElapsedMs = Math.max(0, Number(prevCompleted.activeDurationMs || 0));
      const rawRemMs = avgMs > 0 ? Math.max(0, avgMs - priorElapsedMs) : 0;
      const restoredPausedMs = priorElapsedMs > 0 && rawRemMs >= 15000 ? priorElapsedMs : 0;
      const remainingServiceMs = avgMs > 0 ? Math.max(0, avgMs - restoredPausedMs) : 0;

      prevCompleted.status = 'serving';
      prevCompleted.completedAt = null;
      prevCompleted.servingStartedAt = now.toISOString();
      prevCompleted.activeDurationMs = restoredPausedMs;
      prevCompleted.processingSeconds = null;

      c.servingStartedAt = nowMs;
      c.pausedElapsedMs = restoredPausedMs;
      c.transitionEpoch = Number(c.transitionEpoch || 0) + 1;
      c.previewDelaySteps = 0;
      c.previewTokenId = prevCompleted.id;
      c.delayAdjustments = [];

      const activeOrder = memoryState.tokens
        .filter((t) => t.status === 'serving' || t.status === 'waiting')
        .map((t) => t.id);
      if (!Array.isArray(memoryState.transitionHistory)) memoryState.transitionHistory = [];
      memoryState.transitionHistory.unshift({
        action: 'prev_manual',
        previousServingTokenId: current?.id || '',
        newServingTokenId: prevCompleted.id,
        previousTokenStatus: current ? 'waiting' : '',
        newTokenStatus: 'serving',
        queueOrder: activeOrder,
        calledAt: nowMs,
        actionAt: nowMs,
        completedAt: 0,
        previousTimingState: prevTimingState,
        restoredTimingState: { servingStartedAt: nowMs, pausedElapsedMs: restoredPausedMs, transitionEpoch: c.transitionEpoch },
        remainingServiceMs,
        completionReversed: true
      });
      if (memoryState.transitionHistory.length > 100) memoryState.transitionHistory.length = 100;

      saveFallbackState();
      emitRealtimeUpdate('queue:prev', { tokenUid: prevCompleted.tokenUid });
      return getFullState();
    }

    const [c, tokens] = await Promise.all([
      Counter.findOne({ key: 'default' }).lean(),
      Token.find().sort({ createdAt: 1, id: 1 })
    ]);
    const completedTokens = tokens.filter((t) => t.status === 'completed');
    const prevCompleted = completedTokens[completedTokens.length - 1];
    if (!prevCompleted) {
      return getFullState();
    }

    const prevTimingState = {
      servingStartedAt: c?.servingStartedAt || 0,
      pausedElapsedMs: c?.pausedElapsedMs || 0,
      transitionEpoch: c?.transitionEpoch || 0
    };
    const current = tokens.find((t) => t.status === 'serving');
    if (current) {
      current.status = 'waiting';
      current.completedAt = null;
      current.servingStartedAt = null;
      current.activeDurationMs = 0;
      current.processingSeconds = null;
      await current.save();
    }

    const avgMs = Math.max(0, Number(c?.avgServiceSeconds || 0)) * 1000;
    const priorElapsedMs = Math.max(0, Number(prevCompleted.activeDurationMs || 0));
    const rawRemMs = avgMs > 0 ? Math.max(0, avgMs - priorElapsedMs) : 0;
    const restoredPausedMs = priorElapsedMs > 0 && rawRemMs >= 15000 ? priorElapsedMs : 0;
    const remainingServiceMs = avgMs > 0 ? Math.max(0, avgMs - restoredPausedMs) : 0;

    prevCompleted.status = 'serving';
    prevCompleted.completedAt = null;
    prevCompleted.servingStartedAt = now;
    prevCompleted.activeDurationMs = restoredPausedMs;
    prevCompleted.processingSeconds = null;
    await prevCompleted.save();

    const nextEpoch = Number(c?.transitionEpoch || 0) + 1;
    await Counter.findOneAndUpdate(
      { key: 'default' },
      {
        servingStartedAt: nowMs,
        pausedElapsedMs: restoredPausedMs,
        transitionEpoch: nextEpoch,
        previewDelaySteps: 0,
        previewTokenId: prevCompleted.id,
        delayAdjustments: []
      }
    );

    const activeTokens = await Token.find({ status: { $in: ['serving', 'waiting'] } }).sort({ createdAt: 1, id: 1 }).lean();
    await QueueTransition.create({
      action: 'prev_manual',
      previousServingTokenId: current?.id || '',
      newServingTokenId: prevCompleted.id,
      previousTokenStatus: current ? 'waiting' : '',
      newTokenStatus: 'serving',
      queueOrder: activeTokens.map((t) => t.id),
      calledAt: nowMs,
      actionAt: nowMs,
      completedAt: 0,
      previousTimingState: prevTimingState,
      restoredTimingState: { servingStartedAt: nowMs, pausedElapsedMs: restoredPausedMs, transitionEpoch: nextEpoch },
      remainingServiceMs,
      completionReversed: true
    });

    emitRealtimeUpdate('queue:prev', { tokenUid: prevCompleted.tokenUid });
    return getFullState();
  } finally {
    advancingQueue = false;
  }
}

export async function previewForwardToken() {
  if (!isDbConnected()) {
    const c = memoryState.counter;
    if (Array.isArray(c.delayAdjustments) && c.delayAdjustments.length > 0) {
      c.delayAdjustments.pop();
      c.previewDelaySteps = c.delayAdjustments.length;
    } else if (Number(c.previewDelaySteps || 0) > 0) {
      c.previewDelaySteps = Math.max(0, Number(c.previewDelaySteps || 0) - 1);
    }
    saveFallbackState();
    emitRealtimeUpdate('queue:delay', { counter: c });
    return getFullState();
  }
  const c = await Counter.findOne({ key: 'default' }).lean();
  const existing = Array.isArray(c?.delayAdjustments) ? [...c.delayAdjustments] : [];
  let nextSteps = Math.max(0, Number(c?.previewDelaySteps || 0));
  if (existing.length > 0) {
    existing.pop();
    nextSteps = existing.length;
  } else if (nextSteps > 0) {
    nextSteps -= 1;
  }
  const updated = await Counter.findOneAndUpdate(
    { key: 'default' },
    { delayAdjustments: existing, previewDelaySteps: nextSteps },
    { new: true }
  ).lean();
  emitRealtimeUpdate('queue:delay', { counter: updated });
  return getFullState();
}

export async function resetQueue() {
  const t = nowTime();
  if (!isDbConnected()) {
    const entries = memoryState.tokens.map((tok) => buildDeletedRecord(tok, 'Queue reset by admin', t));
    memoryState.deletedHistory.unshift(...entries.reverse());
    memoryState.tokens = [];
    memoryState.counter.nextNum = 1;
    memoryState.counter.servingStartedAt = Date.now();
    memoryState.counter.pausedElapsedMs = 0;
    memoryState.counter.previewDelaySteps = 0;
    memoryState.counter.previewTokenId = '';
    memoryState.counter.delayAdjustments = [];
    saveFallbackState();
    return getFullState();
  }
  const existing = await Token.find().sort({ createdAt: 1, id: 1 }).lean();
  if (existing.length > 0) {
    await DeletedHistory.insertMany(existing.map((tok) => buildDeletedRecord(tok, 'Queue reset by admin', t)));
  }
  await Token.deleteMany({});
  await Counter.findOneAndUpdate(
    { key: 'default' },
    { nextNum: 1, servingStartedAt: Date.now(), pausedElapsedMs: 0, previewDelaySteps: 0, previewTokenId: '' }
  );
  return getFullState();
}

function buildCounterTimingPatch(existing, updates) {
  const prevStatus = existing?.status || 'active';
  const nextStatus = updates.status || prevStatus;
  const prevAuto = existing?.autoAdvance !== false;
  const nextAuto = updates.autoAdvance !== undefined ? updates.autoAdvance !== false : prevAuto;
  const timingPatch = {};

  if (prevStatus === 'active' && nextStatus !== 'active') {
    timingPatch.pausedElapsedMs =
      (existing?.pausedElapsedMs || 0) +
      Math.max(0, Date.now() - (existing?.servingStartedAt || Date.now()));
  } else if (prevStatus !== 'active' && nextStatus === 'active') {
    const nowMs = Date.now();
    timingPatch.servingStartedAt = nowMs;
    timingPatch.adminClosed = false;
    if (prevStatus === 'closed') {
      timingPatch.actualStartAt = nowMs;
      const schedMs = getScheduledTimeMsToday(existing?.openTime, nowMs);
      timingPatch.scheduleOffsetMs = schedMs ? nowMs - schedMs : 0;
    }
  }
  if (nextStatus === 'closed' && updates.adminClosed === undefined) {
    timingPatch.adminClosed = true;
  }

  if (!prevAuto && nextAuto) {
    timingPatch.servingStartedAt = Date.now();
    timingPatch.pausedElapsedMs = 0;
  }
  return timingPatch;
}

export async function updateCounter(updates) {
  if (!isDbConnected()) {
    const existing = memoryState.counter;
    const wasClosed = existing?.status === 'closed';
    if (existing?.autoStart === true) {
      const isManualClose = updates.status === 'closed';
      const isManualOpen = updates.status === 'active' && existing.status === 'closed';
      if (isManualClose || isManualOpen) {
        throw Object.assign(
          new Error('Manual Counter Open/Close is disabled while Automatic Start is ON.'),
          { status: 400 }
        );
      }
    }
    const timingPatch = buildCounterTimingPatch(existing, updates);
    Object.assign(memoryState.counter, updates, timingPatch);
    if (timingPatch.pausedElapsedMs !== undefined) {
      const serving = memoryState.tokens.find((t) => t.status === 'serving');
      if (serving) serving.activeDurationMs = timingPatch.pausedElapsedMs;
    }
    saveFallbackState();
    if (
      wasClosed &&
      updates.status === 'active' &&
      !memoryState.tokens.some((t) => t.status === 'serving') &&
      memoryState.tokens.some((t) => t.status === 'waiting')
    ) {
      await callNextToken({ source: 'manual' });
    }
    return memoryState.counter;
  }
  const existing = await Counter.findOne({ key: 'default' }).lean();
  if (existing?.autoStart === true) {
    const isManualClose = updates.status === 'closed';
    const isManualOpen = updates.status === 'active' && existing.status === 'closed';
    if (isManualClose || isManualOpen) {
      throw Object.assign(
        new Error('Manual Counter Open/Close is disabled while Automatic Start is ON.'),
        { status: 400 }
      );
    }
  }
  const timingPatch = buildCounterTimingPatch(existing, updates);
  const updated = await Counter.findOneAndUpdate({ key: 'default' }, { ...updates, ...timingPatch }, { new: true }).lean();
  if (timingPatch.pausedElapsedMs !== undefined) {
    await Token.findOneAndUpdate({ status: 'serving' }, { activeDurationMs: timingPatch.pausedElapsedMs });
  }
  if (existing?.status === 'closed' && updates.status === 'active') {
    const activeStatuses = await Token.find(
      { status: { $in: ['serving', 'waiting'] } },
      { status: 1, _id: 0 }
    ).lean();
    const hasServing = activeStatuses.some((t) => t.status === 'serving');
    const hasWaiting = activeStatuses.some((t) => t.status === 'waiting');
    if (!hasServing && hasWaiting) {
      await callNextToken({ source: 'manual' });
    }
  }
  return updated;
}

export async function adminLogin({ email, password, department, name, isRegister, rememberMe = true }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanPwd = String(password || '');

  if (isRegister) {
    if (cleanName.length < 2) {
      throw Object.assign(new Error('Full name is required to register.'), { status: 400 });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw Object.assign(new Error('Valid email address is required to register.'), { status: 400 });
    }
    if (cleanPwd.length < 6) {
      throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
    }

    const passwordHash = await hashPassword(cleanPwd);

    if (!isDbConnected()) {
      const exists = memoryState.admins.some((a) => a.email === cleanEmail);
      if (exists) {
        throw Object.assign(new Error('An admin account with this email already exists.'), { status: 409 });
      }
      const assignedRole = memoryState.admins.length === 0 ? 'Counter Administrator' : 'none';
      const created = {
        _id: crypto.randomUUID(),
        key: crypto.randomUUID(),
        name: cleanName,
        email: cleanEmail,
        phone: '',
        department: department ? String(department).trim() : '',
        role: assignedRole,
        avatar: '',
        password: passwordHash,
        resetCodeHash: '',
        resetCodeExpiresAt: 0,
        createdAt: new Date().toISOString()
      };
      memoryState.admins.push(created);
      if (department) memoryState.counter.department = department;
      saveFallbackState();
      const safeAdmin = sanitizeAdmin(created);
      const sess = await issueAdminSession(safeAdmin, rememberMe);
      return { ...safeAdmin, ...sess };
    }

    await ensureSeeded();
    const existing = await Admin.findOne({ email: cleanEmail }).lean();
    if (existing) {
      throw Object.assign(new Error('An admin account with this email already exists.'), { status: 409 });
    }

    const existingCount = await Admin.countDocuments();
    const assignedRole = existingCount === 0 ? 'Counter Administrator' : 'none';
    const createdDoc = await Admin.create({
      key: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      phone: '',
      department: department ? String(department).trim() : '',
      role: assignedRole,
      avatar: '',
      password: passwordHash
    });
    if (department) {
      await Counter.findOneAndUpdate({ key: 'default' }, { department: String(department).trim() }, { upsert: true });
    }
    const safeAdmin = sanitizeAdmin(createdDoc.toObject());
    const sess = await issueAdminSession(safeAdmin, rememberMe);
    return { ...safeAdmin, ...sess };
  }

  // Sign In: verify email & password strictly against saved database record
  if (!cleanEmail || !cleanPwd) {
    throw Object.assign(new Error('Invalid email or password'), { status: 401 });
  }

  if (!isDbConnected()) {
    const admin = memoryState.admins.find((a) => a.email === cleanEmail);
    if (!admin || !(await verifyPassword(cleanPwd, admin.password))) {
      throw Object.assign(new Error('Invalid email or password'), { status: 401 });
    }
    if (!String(admin.password).startsWith('$argon2id$')) {
      admin.password = await hashPassword(cleanPwd);
      saveFallbackState();
    }
    const safeAdmin = sanitizeAdmin(admin);
    const sess = await issueAdminSession(safeAdmin, rememberMe);
    return { ...safeAdmin, ...sess };
  }

  await ensureSeeded();
  const admin = await Admin.findOne({ email: cleanEmail }).lean();
  if (!admin || !(await verifyPassword(cleanPwd, admin.password))) {
    throw Object.assign(new Error('Invalid email or password'), { status: 401 });
  }
  if (!String(admin.password).startsWith('$argon2id$')) {
    await Admin.findByIdAndUpdate(admin._id, { password: await hashPassword(cleanPwd) });
  }
  const safeAdmin = sanitizeAdmin(admin);
  const sess = await issueAdminSession(safeAdmin, rememberMe);
  return { ...safeAdmin, ...sess };
}

async function loadAdminByEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  if (!isDbConnected()) {
    return memoryState.admins.find((a) => a.email === cleanEmail) || null;
  }
  await ensureSeeded();
  return Admin.findOne({ email: cleanEmail }).lean();
}

export async function requestPasswordReset({ email }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw Object.assign(new Error('Please enter a valid email address.'), { status: 400 });
  }
  const existing = await loadAdminByEmail(cleanEmail);
  if (!existing) {
    throw Object.assign(new Error('No registered admin account matches that email address.'), { status: 404 });
  }

  const code = String(crypto.randomInt(100000, 999999));
  const resetCodeHash = hashResetCode(code);
  const resetCodeExpiresAt = Date.now() + 10 * 60 * 1000;

  if (!isDbConnected()) {
    existing.resetCodeHash = resetCodeHash;
    existing.resetCodeExpiresAt = resetCodeExpiresAt;
    saveFallbackState();
  } else {
    await Admin.findByIdAndUpdate(existing._id, { resetCodeHash, resetCodeExpiresAt });
  }

  const [userPart, domainPart] = cleanEmail.split('@');
  const maskedEmail = `${userPart.slice(0, 2)}${'*'.repeat(Math.max(2, userPart.length - 2))}@${domainPart}`;
  return { ok: true, maskedEmail, verificationCode: code };
}

export async function confirmPasswordReset({ email, code, newPassword }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  const cleanNewPwd = String(newPassword || '');
  if (!cleanEmail) throw Object.assign(new Error('Email address is required.'), { status: 400 });
  if (cleanCode.length !== 6) throw Object.assign(new Error('Please enter the 6-digit verification code.'), { status: 400 });
  if (cleanNewPwd.length < 6) throw Object.assign(new Error('New password must be at least 6 characters.'), { status: 400 });

  const existing = await loadAdminByEmail(cleanEmail);
  if (!existing) {
    throw Object.assign(new Error('Invalid email address.'), { status: 400 });
  }
  if (!existing.resetCodeHash || !existing.resetCodeExpiresAt || Date.now() > existing.resetCodeExpiresAt) {
    throw Object.assign(new Error('Verification code expired or not requested. Please request a new code.'), { status: 400 });
  }
  if (hashResetCode(cleanCode) !== existing.resetCodeHash) {
    throw Object.assign(new Error('Incorrect verification code.'), { status: 400 });
  }

  const nextHash = await hashPassword(cleanNewPwd);
  if (!isDbConnected()) {
    existing.password = nextHash;
    existing.resetCodeHash = '';
    existing.resetCodeExpiresAt = 0;
    saveFallbackState();
  } else {
    await Admin.findByIdAndUpdate(existing._id, { password: nextHash, resetCodeHash: '', resetCodeExpiresAt: 0 });
  }
  const sess = await issueAdminSession(existing, true);
  return { ok: true, ...sess };
}

export async function updateAdminProfile({ admin, counter, authToken, authPassword }) {
  const auth = await authenticateAdminToken(authToken);
  if (!auth?.adminDoc) {
    throw Object.assign(new Error('Unauthorized. Please sign in as an admin.'), { status: 401 });
  }
  const existingAdmin = auth.adminDoc;

  if (authPassword !== undefined && String(authPassword).length > 0 && !(await verifyPassword(authPassword, existingAdmin.password))) {
    throw Object.assign(new Error('Admin password is incorrect.'), { status: 401 });
  }

  const adminPatch = {};
  if (admin) {
    if (admin.name !== undefined) {
      const cleanName = String(admin.name).trim();
      if (cleanName.length < 2) throw Object.assign(new Error('Full name must be at least 2 characters.'), { status: 400 });
      adminPatch.name = cleanName;
    }
    if (admin.email !== undefined) {
      const cleanEmail = String(admin.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw Object.assign(new Error('Please enter a valid email address.'), { status: 400 });
      }
      if (cleanEmail !== existingAdmin.email) {
        const duplicate = await loadAdminByEmail(cleanEmail);
        if (duplicate && String(duplicate._id || duplicate.id) !== String(existingAdmin._id || existingAdmin.id)) {
          throw Object.assign(new Error('Another admin account already uses this email.'), { status: 409 });
        }
      }
      adminPatch.email = cleanEmail;
    }
    if (admin.phone !== undefined) adminPatch.phone = String(admin.phone).trim();
    if (admin.department !== undefined) adminPatch.department = String(admin.department).trim();
    if (admin.avatar !== undefined) adminPatch.avatar = String(admin.avatar || '');
    if (admin.avatarVariants !== undefined) {
      const av = admin.avatarVariants || {};
      adminPatch.avatarVariants = {
        small: String(av.small || ''),
        medium: String(av.medium || ''),
        large: String(av.large || '')
      };
    } else if (admin.avatar === '') {
      adminPatch.avatarVariants = { small: '', medium: '', large: '' };
    }

    if (admin.newPassword !== undefined && String(admin.newPassword).length > 0) {
      const curPwd = String(admin.currentPassword || '');
      const nextPwd = String(admin.newPassword || '');
      if (!(await verifyPassword(curPwd, existingAdmin.password))) {
        throw Object.assign(new Error('Current password is incorrect.'), { status: 401 });
      }
      if (nextPwd.length < 6) {
        throw Object.assign(new Error('New password must be at least 6 characters.'), { status: 400 });
      }
      adminPatch.password = await hashPassword(nextPwd);
    }
  }

  const counterPatch = {};
  if (counter) {
    if (counter.collegeName !== undefined) {
      const v = String(counter.collegeName).trim();
      if (v.length < 2) throw Object.assign(new Error('College Name is required.'), { status: 400 });
      counterPatch.collegeName = v;
    }
    if (counter.location !== undefined) {
      const v = String(counter.location).trim();
      if (v.length < 2) throw Object.assign(new Error('Counter Location is required.'), { status: 400 });
      counterPatch.location = v;
    }
    if (counter.department !== undefined) {
      const v = String(counter.department).trim();
      if (v.length < 2) throw Object.assign(new Error('Department is required.'), { status: 400 });
      counterPatch.department = v;
    }
    if (counter.name !== undefined) {
      const v = String(counter.name).trim();
      if (v.length < 2) throw Object.assign(new Error('Counter Name is required.'), { status: 400 });
      counterPatch.name = v;
    }
    if (counter.number !== undefined) {
      const v = String(counter.number).trim();
      if (v.length < 1) throw Object.assign(new Error('Counter Number is required.'), { status: 400 });
      counterPatch.number = v;
    }
    if (counter.openTime !== undefined || counter.closeTime !== undefined) {
      const openTime = String(counter.openTime ?? '').trim();
      const closeTime = String(counter.closeTime ?? '').trim();
      if (!openTime && !closeTime) {
        counterPatch.openTime = '';
        counterPatch.closeTime = '';
        counterPatch.hours = 'Not Configured';
      } else {
        if (!/^\d{2}:\d{2}$/.test(openTime) || !/^\d{2}:\d{2}$/.test(closeTime)) {
          throw Object.assign(new Error('Opening and closing times must be in valid HH:MM format.'), { status: 400 });
        }
        if (closeTime <= openTime) {
          throw Object.assign(new Error('Closing time must be later than opening time.'), { status: 400 });
        }
        counterPatch.openTime = openTime;
        counterPatch.closeTime = closeTime;
        counterPatch.hours = `Mon–Sat • ${formatTime12h(openTime)} – ${formatTime12h(closeTime)}`;
      }
      counterPatch.lastAutoOpenedDate = '';
      counterPatch.lastAutoClosedDate = '';
    } else if (counter.hours !== undefined) {
      counterPatch.hours = String(counter.hours).trim();
    }
    if (counter.autoStart !== undefined) {
      counterPatch.autoStart = Boolean(counter.autoStart);
      counterPatch.lastAutoOpenedDate = '';
    }
    if (counter.preOpenBooking !== undefined) {
      counterPatch.preOpenBooking = Boolean(counter.preOpenBooking);
    }
    if (counter.adminClosed !== undefined) {
      counterPatch.adminClosed = Boolean(counter.adminClosed);
    }
    if (counter.avgServiceSeconds !== undefined) {
      const sec = Number(counter.avgServiceSeconds);
      if (!Number.isFinite(sec) || sec <= 0) {
        throw Object.assign(new Error('Average Service Time Per Student must be greater than zero.'), { status: 400 });
      }
      counterPatch.avgServiceSeconds = Math.round(sec);
    }

    // Re-evaluate counter status immediately when schedule times or autoStart change
    if (counter.openTime !== undefined || counter.closeTime !== undefined || counter.autoStart !== undefined) {
      const nowMs = Date.now();
      const curCounter = isDbConnected()
        ? await Counter.findOne({ key: 'default' }).lean()
        : memoryState.counter;
      const effAutoStart =
        counterPatch.autoStart !== undefined ? counterPatch.autoStart : Boolean(curCounter?.autoStart);
      if (effAutoStart) {
        const effOpen = counterPatch.openTime !== undefined ? counterPatch.openTime : curCounter?.openTime;
        const effClose = counterPatch.closeTime !== undefined ? counterPatch.closeTime : curCounter?.closeTime;
        const effOpenMs = getScheduledTimeMsToday(effOpen, nowMs);
        const effCloseMs = getScheduledTimeMsToday(effClose, nowMs);

        if (effCloseMs && nowMs >= effCloseMs) {
          counterPatch.status = 'closed';
          counterPatch.adminClosed = false;
          counterPatch.pauseReason = '';
        } else if (effOpenMs && nowMs < effOpenMs) {
          const hasServing = isDbConnected()
            ? await Token.exists({ status: 'serving' })
            : memoryState.tokens.some((x) => x.status === 'serving');
          if (!hasServing) {
            counterPatch.status = 'closed';
            counterPatch.adminClosed = false;
            counterPatch.pauseReason = '';
          }
        } else if (effOpenMs && nowMs >= effOpenMs && (!effCloseMs || nowMs < effCloseMs)) {
          if (counterPatch.adminClosed === undefined) {
            counterPatch.adminClosed = false;
          }
        }
      }
    }
  }

  if (!isDbConnected()) {
    if (Object.keys(adminPatch).length) Object.assign(existingAdmin, adminPatch);
    if (Object.keys(counterPatch).length) Object.assign(memoryState.counter, counterPatch);
    saveFallbackState();
    const nextToken = createAdminToken(existingAdmin);
    const full = await getFullState(nextToken);
    return { ...full, token: nextToken };
  }
  let updatedAdminDoc = existingAdmin;
  if (Object.keys(adminPatch).length) {
    updatedAdminDoc = await Admin.findByIdAndUpdate(existingAdmin._id, adminPatch, { new: true }).lean();
  }
  if (Object.keys(counterPatch).length) {
    await Counter.findOneAndUpdate({ key: 'default' }, counterPatch, { upsert: true });
  }
  const nextToken = createAdminToken(updatedAdminDoc);
  const full = await getFullState(nextToken);
  return { ...full, token: nextToken };
}
