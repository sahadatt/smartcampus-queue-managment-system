import mongoose from 'mongoose';
import Counter from './models/Counter.js';
import Token from './models/Token.js';
import DeletedHistory from './models/DeletedHistory.js';
import Admin from './models/Admin.js';

const SEED_COUNTER = {
  key: 'default',
  number: 'Counter 02',
  name: 'Tuition & Exam Fees',
  collegeName: "St. Xavier's Institute of Technology",
  department: 'Accounts & Student Finance',
  location: 'Admin Block, Ground Floor, Wing B',
  hours: 'Mon–Sat • 09:30 AM – 04:30 PM',
  status: 'active',
  pauseReason: '',
  nextNum: 13,
  avgWaitSeconds: 240,
  servingStartedAt: Date.now(),
  pausedElapsedMs: 0
};

const SEED_ADMIN = {
  key: 'default',
  name: 'Rajeshwari Deshmukh',
  email: 'r.deshmukh@smartcampus.edu',
  phone: '+91 98204 51290',
  department: 'Accounts & Student Finance',
  role: 'Senior Fee Counter Officer',
  password: 'SmartCampus@2026'
};

const SEED_TOKENS = [
  { id: 'F-001', name: 'Rohan Kulkarni', enrollment: '2023MCA0412', mobile: '9876501122', dept: 'MCA', year: 'Second Year', purpose: 'Semester Tuition Fee', status: 'completed', time: '09:35 AM' },
  { id: 'F-002', name: 'Sneha Nair', enrollment: '2023BBA1088', mobile: '9822103344', dept: 'BBA', year: 'First Year', purpose: 'Exam Form Fee', status: 'completed', time: '09:42 AM' },
  { id: 'F-003', name: 'Kabir Verma', enrollment: '2024BCA0219', mobile: '9765409988', dept: 'BCA', year: 'First Year', purpose: 'Hostel & Mess Fee', status: 'completed', time: '09:50 AM' },
  { id: 'F-004', name: 'Ananya Patel', enrollment: '2022BTECH0914', mobile: '9811223344', dept: 'B.Tech CSE', year: 'Third Year', purpose: 'Semester Tuition Fee', status: 'serving', time: '09:58 AM' },
  { id: 'F-005', name: 'Siddharth Joshi', enrollment: '2023MCA0821', mobile: '9922334455', dept: 'MCA', year: 'Second Year', purpose: 'Exam Form Fee', status: 'waiting', time: '10:05 AM' },
  { id: 'F-006', name: 'Priya Deshpande', enrollment: '2023MCA1111', mobile: '9890112233', dept: 'MCA', year: 'Second Year', purpose: 'Semester Tuition Fee', status: 'waiting', time: '10:12 AM' },
  { id: 'F-007', name: 'Vikramaditya Rao', enrollment: '2024MBA0305', mobile: '9766554433', dept: 'MBA', year: 'First Year', purpose: 'Library / Lab Fee', status: 'waiting', time: '10:16 AM' },
  { id: 'F-008', name: 'Meera Krishnan', enrollment: '2022BCOM0542', mobile: '9845012345', dept: 'B.Com', year: 'Third Year', purpose: 'Bonafide / Certificate Fee', status: 'waiting', time: '10:20 AM' },
  { id: 'F-009', name: 'Aarav Sharma', enrollment: '2023BTECH0418', mobile: '9819283746', dept: 'B.Tech CSE', year: 'Second Year', purpose: 'Semester Tuition Fee', status: 'waiting', time: '10:24 AM' },
  { id: 'F-010', name: 'Neha Deshmukh', enrollment: '2024MCA0209', mobile: '9765123490', dept: 'MCA', year: 'First Year', purpose: 'Hostel & Mess Fee', status: 'waiting', time: '10:28 AM' },
  { id: 'F-011', name: 'Karan Malhotra', enrollment: '2022BBA0731', mobile: '9820192837', dept: 'BBA', year: 'Third Year', purpose: 'Scholarship / Fee Receipt', status: 'waiting', time: '10:31 AM' },
  { id: 'F-012', name: 'Ishita Banerjee', enrollment: '2023BCA0654', mobile: '9833445566', dept: 'BCA', year: 'Second Year', purpose: 'Exam Form Fee', status: 'cancelled', time: '10:34 AM' }
];

const SEED_HISTORY = [
  { id: 'F-000', name: 'Arjun Mehta', enrollment: '2023BCA0091', purpose: 'Exam Form Fee', reason: 'Cancelled by student', time: '09:25 AM' }
];

const memoryState = {
  counter: { ...SEED_COUNTER },
  admin: { ...SEED_ADMIN },
  tokens: SEED_TOKENS.map((t) => ({ ...t })),
  deletedHistory: SEED_HISTORY.map((h) => ({ ...h }))
};

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function ensureSeeded() {
  if (!isDbConnected()) return;
  const counterCount = await Counter.countDocuments();
  if (counterCount === 0) {
    await Counter.create(SEED_COUNTER);
  }
  const adminCount = await Admin.countDocuments();
  if (adminCount === 0) {
    await Admin.create(SEED_ADMIN);
  }
  const tokenCount = await Token.countDocuments();
  if (tokenCount === 0) {
    await Token.insertMany(SEED_TOKENS);
  }
  const histCount = await DeletedHistory.countDocuments();
  if (histCount === 0) {
    await DeletedHistory.insertMany(SEED_HISTORY);
  }
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

let autoAdvancing = false;

export async function maybeAutoAdvance() {
  if (autoAdvancing) return;
  autoAdvancing = true;
  try {
    if (!isDbConnected()) {
      const c = memoryState.counter;
      if (c.status !== 'active') return;
      const hasServing = memoryState.tokens.some((t) => t.status === 'serving');
      if (!hasServing) return;
      const avgMs = Math.max(10, Number(c.avgWaitSeconds || 240)) * 1000;
      const elapsed = (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()));
      if (elapsed >= avgMs) {
        await callNextToken();
      }
      return;
    }

    await ensureSeeded();
    const c = await Counter.findOne({ key: 'default' }).lean();
    if (!c || c.status !== 'active') return;
    const hasServing = await Token.exists({ status: 'serving' });
    if (!hasServing) return;
    const avgMs = Math.max(10, Number(c.avgWaitSeconds || 240)) * 1000;
    const elapsed = (c.pausedElapsedMs || 0) + Math.max(0, Date.now() - (c.servingStartedAt || Date.now()));
    if (elapsed >= avgMs) {
      await callNextToken();
    }
  } finally {
    autoAdvancing = false;
  }
}

export async function getFullState() {
  await maybeAutoAdvance();
  if (!isDbConnected()) {
    const { password, ...safeAdmin } = memoryState.admin;
    return {
      dbConnected: false,
      serverTime: Date.now(),
      collegeName: memoryState.counter.collegeName || "St. Xavier's Institute of Technology",
      counter: memoryState.counter,
      admin: safeAdmin,
      tokens: memoryState.tokens,
      deletedHistory: memoryState.deletedHistory
    };
  }
  await ensureSeeded();
  const [counter, admin, tokens, deletedHistory] = await Promise.all([
    Counter.findOne({ key: 'default' }).lean(),
    Admin.findOne({ key: 'default' }).select('-password').lean(),
    Token.find().sort({ createdAt: 1, id: 1 }).lean(),
    DeletedHistory.find().sort({ createdAt: -1 }).lean()
  ]);
  return {
    dbConnected: true,
    serverTime: Date.now(),
    collegeName: counter?.collegeName || "St. Xavier's Institute of Technology",
    counter,
    admin,
    tokens,
    deletedHistory
  };
}

export async function createToken(payload) {
  const t = nowTime();
  if (!isDbConnected()) {
    if (memoryState.counter.status !== 'active') {
      throw Object.assign(new Error('Counter is not active'), { status: 400 });
    }
    const id = 'F-' + String(memoryState.counter.nextNum).padStart(3, '0');
    memoryState.counter.nextNum += 1;
    const token = {
      id,
      name: payload.name,
      enrollment: String(payload.enrollment || '').toUpperCase(),
      mobile: payload.mobile || '',
      dept: payload.dept || 'Walk-in',
      year: payload.year || 'First Year',
      purpose: payload.purpose,
      status: 'waiting',
      time: t
    };
    memoryState.tokens.push(token);
    return token;
  }

  const counter = await Counter.findOne({ key: 'default' });
  if (!counter || counter.status !== 'active') {
    throw Object.assign(new Error('Counter is not active'), { status: 400 });
  }
  const id = 'F-' + String(counter.nextNum).padStart(3, '0');
  counter.nextNum += 1;
  await counter.save();

  const token = await Token.create({
    id,
    name: payload.name,
    enrollment: String(payload.enrollment || '').toUpperCase(),
    mobile: payload.mobile || '',
    dept: payload.dept || 'Walk-in',
    year: payload.year || 'First Year',
    purpose: payload.purpose,
    status: 'waiting',
    time: t
  });
  return token.toObject();
}

export async function updateToken(id, updates) {
  if (!isDbConnected()) {
    const tok = memoryState.tokens.find((x) => x.id === id);
    if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
    Object.assign(tok, updates);
    if (updates.enrollment) tok.enrollment = tok.enrollment.toUpperCase();
    return tok;
  }
  if (updates.enrollment) updates.enrollment = updates.enrollment.toUpperCase();
  const tok = await Token.findOneAndUpdate({ id }, updates, { new: true }).lean();
  if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
  return tok;
}

export async function cancelToken(id) {
  const t = nowTime();
  if (!isDbConnected()) {
    const tok = memoryState.tokens.find((x) => x.id === id);
    if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
    tok.status = 'cancelled';
    memoryState.deletedHistory.unshift({
      id: tok.id,
      name: tok.name,
      enrollment: tok.enrollment,
      purpose: tok.purpose,
      reason: 'Cancelled by student',
      time: t
    });
    return tok;
  }
  const tok = await Token.findOneAndUpdate({ id }, { status: 'cancelled' }, { new: true }).lean();
  if (!tok) throw Object.assign(new Error('Token not found'), { status: 404 });
  await DeletedHistory.create({
    id: tok.id,
    name: tok.name,
    enrollment: tok.enrollment,
    purpose: tok.purpose,
    reason: 'Cancelled by student',
    time: t
  });
  return tok;
}

export async function deleteToken(id) {
  const t = nowTime();
  if (!isDbConnected()) {
    const idx = memoryState.tokens.findIndex((x) => x.id === id);
    if (idx < 0) throw Object.assign(new Error('Token not found'), { status: 404 });
    const [removed] = memoryState.tokens.splice(idx, 1);
    memoryState.deletedHistory.unshift({
      id: removed.id,
      name: removed.name,
      enrollment: removed.enrollment,
      purpose: removed.purpose,
      reason: 'Deleted by admin',
      time: t
    });
    return removed;
  }
  const removed = await Token.findOneAndDelete({ id }).lean();
  if (!removed) throw Object.assign(new Error('Token not found'), { status: 404 });
  await DeletedHistory.create({
    id: removed.id,
    name: removed.name,
    enrollment: removed.enrollment,
    purpose: removed.purpose,
    reason: 'Deleted by admin',
    time: t
  });
  return removed;
}

export async function callNextToken() {
  if (!isDbConnected()) {
    const current = memoryState.tokens.find((t) => t.status === 'serving');
    if (current) current.status = 'completed';
    const nextWait = memoryState.tokens.find((t) => t.status === 'waiting');
    if (nextWait) nextWait.status = 'serving';
    memoryState.counter.servingStartedAt = Date.now();
    memoryState.counter.pausedElapsedMs = 0;
    return getFullState();
  }
  const tokens = await Token.find().sort({ createdAt: 1, id: 1 });
  const current = tokens.find((t) => t.status === 'serving');
  if (current) {
    current.status = 'completed';
    await current.save();
  }
  const nextWait = tokens.find((t) => t.status === 'waiting');
  if (nextWait) {
    nextWait.status = 'serving';
    await nextWait.save();
  }
  await Counter.findOneAndUpdate(
    { key: 'default' },
    { servingStartedAt: Date.now(), pausedElapsedMs: 0 }
  );
  return getFullState();
}

export async function prevToken() {
  if (!isDbConnected()) {
    const current = memoryState.tokens.find((t) => t.status === 'serving');
    if (current) current.status = 'waiting';
    for (let i = memoryState.tokens.length - 1; i >= 0; i--) {
      if (memoryState.tokens[i].status === 'completed') {
        memoryState.tokens[i].status = 'serving';
        break;
      }
    }
    memoryState.counter.servingStartedAt = Date.now();
    memoryState.counter.pausedElapsedMs = 0;
    return getFullState();
  }
  const tokens = await Token.find().sort({ createdAt: 1, id: 1 });
  const current = tokens.find((t) => t.status === 'serving');
  if (current) {
    current.status = 'waiting';
    await current.save();
  }
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (tokens[i].status === 'completed') {
      tokens[i].status = 'serving';
      await tokens[i].save();
      break;
    }
  }
  await Counter.findOneAndUpdate(
    { key: 'default' },
    { servingStartedAt: Date.now(), pausedElapsedMs: 0 }
  );
  return getFullState();
}

export async function resetQueue() {
  const t = nowTime();
  if (!isDbConnected()) {
    const entries = memoryState.tokens.map((tok) => ({
      id: tok.id,
      name: tok.name,
      enrollment: tok.enrollment,
      purpose: tok.purpose,
      reason: 'Queue reset by admin',
      time: t
    }));
    memoryState.deletedHistory.unshift(...entries.reverse());
    memoryState.tokens = [];
    memoryState.counter.nextNum = 1;
    memoryState.counter.servingStartedAt = Date.now();
    memoryState.counter.pausedElapsedMs = 0;
    return getFullState();
  }
  const existing = await Token.find().sort({ createdAt: 1, id: 1 }).lean();
  if (existing.length > 0) {
    await DeletedHistory.insertMany(
      existing.map((tok) => ({
        id: tok.id,
        name: tok.name,
        enrollment: tok.enrollment,
        purpose: tok.purpose,
        reason: 'Queue reset by admin',
        time: t
      }))
    );
  }
  await Token.deleteMany({});
  await Counter.findOneAndUpdate(
    { key: 'default' },
    { nextNum: 1, servingStartedAt: Date.now(), pausedElapsedMs: 0 }
  );
  return getFullState();
}

export async function updateCounter(updates) {
  if (!isDbConnected()) {
    const prevStatus = memoryState.counter.status;
    const nextStatus = updates.status || prevStatus;
    const timingPatch = {};
    if (prevStatus === 'active' && nextStatus !== 'active') {
      timingPatch.pausedElapsedMs =
        (memoryState.counter.pausedElapsedMs || 0) +
        Math.max(0, Date.now() - (memoryState.counter.servingStartedAt || Date.now()));
    } else if (prevStatus !== 'active' && nextStatus === 'active') {
      timingPatch.servingStartedAt = Date.now();
    }
    Object.assign(memoryState.counter, updates, timingPatch);
    return memoryState.counter;
  }
  const existing = await Counter.findOne({ key: 'default' }).lean();
  const prevStatus = existing?.status || 'active';
  const nextStatus = updates.status || prevStatus;
  const timingPatch = {};
  if (prevStatus === 'active' && nextStatus !== 'active') {
    timingPatch.pausedElapsedMs =
      (existing?.pausedElapsedMs || 0) +
      Math.max(0, Date.now() - (existing?.servingStartedAt || Date.now()));
  } else if (prevStatus !== 'active' && nextStatus === 'active') {
    timingPatch.servingStartedAt = Date.now();
  }
  return Counter.findOneAndUpdate({ key: 'default' }, { ...updates, ...timingPatch }, { new: true }).lean();
}

export async function adminLogin({ email, password, department, name, isRegister }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanPwd = String(password || '');

  if (isRegister) {
    if (cleanName.length < 2) {
      throw Object.assign(new Error('Full name is required to register.'), { status: 400 });
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw Object.assign(new Error('Valid email is required to register.'), { status: 400 });
    }
    if (cleanPwd.length < 6) {
      throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
    }
    if (!isDbConnected()) {
      memoryState.admin.name = cleanName;
      memoryState.admin.email = cleanEmail;
      memoryState.admin.password = cleanPwd;
      if (department) {
        memoryState.admin.department = department;
        memoryState.counter.department = department;
      }
      const { password: _, ...safeAdmin } = memoryState.admin;
      return safeAdmin;
    }
    const updates = {
      name: cleanName,
      email: cleanEmail,
      password: cleanPwd
    };
    if (department) {
      updates.department = department;
      await Counter.findOneAndUpdate({ key: 'default' }, { department }, { upsert: true });
    }
    return Admin.findOneAndUpdate({ key: 'default' }, updates, { new: true, upsert: true })
      .select('-password')
      .lean();
  }

  // Sign In: verify email & password against registered admin
  if (!isDbConnected()) {
    const storedEmail = String(memoryState.admin.email || '').trim().toLowerCase();
    if (storedEmail !== cleanEmail || memoryState.admin.password !== cleanPwd) {
      throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
    }
    const { password: _, ...safeAdmin } = memoryState.admin;
    return safeAdmin;
  }

  await ensureSeeded();
  const admin = await Admin.findOne({ key: 'default' }).lean();
  if (!admin || String(admin.email || '').trim().toLowerCase() !== cleanEmail || admin.password !== cleanPwd) {
    throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
  }
  const { password: _, ...safeAdmin } = admin;
  return safeAdmin;
}

export async function updateAdminProfile({ admin, counter }) {
  if (!isDbConnected()) {
    if (admin) Object.assign(memoryState.admin, admin);
    if (counter) Object.assign(memoryState.counter, counter);
    return getFullState();
  }
  if (admin) {
    await Admin.findOneAndUpdate({ key: 'default' }, admin, { upsert: true });
  }
  if (counter) {
    await Counter.findOneAndUpdate({ key: 'default' }, counter, { upsert: true });
  }
  return getFullState();
}
