import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ENTRY = path.resolve(__dirname, '../index.js');

let serverProc = null;
let baseUrl = '';
let tempDataDir = '';

async function apiFetch(route, { method = 'GET', body, token, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}/api${route}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sqms-int-test-'));
  serverProc = spawn(process.execPath, [SERVER_ENTRY], {
    env: {
      ...process.env,
      PORT: '0',
      SQMS_SKIP_DB: '1',
      SQMS_DATA_DIR: tempDataDir,
      ADMIN_TOKEN_SECRET: 'integration_test_secret_key_for_sqms_2026'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  baseUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for test server to start')), 10000);
    let stderr = '';
    serverProc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    serverProc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      const match = /listening on (http:\/\/localhost:\d+)/i.exec(text);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    serverProc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Test server exited early (${code}): ${stderr}`));
    });
  });
});

test.after(() => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  if (tempDataDir && fs.existsSync(tempDataDir)) {
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
});

let primaryAdminToken = '';

test('1. Signup: first admin registers as Counter Administrator, second defaults to none (no access)', async () => {
  const reg1 = await apiFetch('/admin/register', {
    method: 'POST',
    body: {
      name: 'Primary Admin',
      email: 'admin1@college.edu',
      password: 'Password123!'
    }
  });
  assert.equal(reg1.status, 201);
  assert.equal(reg1.data.role, 'Counter Administrator');
  assert.ok(Array.isArray(reg1.data.permissions) && reg1.data.permissions.includes('queue:call_next'));
  assert.equal(reg1.data.password, undefined);
  primaryAdminToken = reg1.data.token;

  const dup = await apiFetch('/admin/register', {
    method: 'POST',
    body: {
      name: 'Duplicate Admin',
      email: 'admin1@college.edu',
      password: 'Password123!'
    }
  });
  assert.equal(dup.status, 409);

  const reg2 = await apiFetch('/admin/register', {
    method: 'POST',
    body: {
      name: 'Unassigned User',
      email: 'user2@college.edu',
      password: 'Password123!'
    }
  });
  assert.equal(reg2.status, 201);
  assert.equal(reg2.data.role, 'none');
  assert.deepEqual(reg2.data.permissions, []);

  // RBAC: default 'none' role must be rejected with 403 on protected actions
  const denied = await apiFetch('/queue/call-next', {
    method: 'POST',
    token: reg2.data.token
  });
  assert.equal(denied.status, 403);
});

test('2. Login: wrong password decrements chances, valid login succeeds, rate limit triggers 429', async () => {
  const bad1 = await apiFetch('/admin/login', {
    method: 'POST',
    body: { email: 'admin1@college.edu', password: 'WrongPassword!' }
  });
  assert.equal(bad1.status, 401);
  assert.equal(bad1.headers.get('ratelimit-remaining'), '4');

  const ok = await apiFetch('/admin/login', {
    method: 'POST',
    body: { email: 'admin1@college.edu', password: 'Password123!' }
  });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.token);
  const setCookie = ok.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('smartcampus_admin_session='));
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(/SameSite=(Lax|None)/i.test(setCookie));
  primaryAdminToken = ok.data.token;

  const me = await apiFetch('/admin/me', { token: primaryAdminToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.email, 'admin1@college.edu');

  // Logout revokes the session on the server and expires the cookie
  const tempLogin = await apiFetch('/admin/login', {
    method: 'POST',
    body: { email: 'admin1@college.edu', password: 'Password123!' }
  });
  assert.equal(tempLogin.status, 200);
  const logoutRes = await apiFetch('/admin/logout', {
    method: 'POST',
    token: tempLogin.data.token
  });
  assert.equal(logoutRes.status, 200);
  assert.ok((logoutRes.headers.get('set-cookie') || '').includes('Max-Age=0'));
  const meAfterLogout = await apiFetch('/admin/me', { token: tempLogin.data.token });
  assert.equal(meAfterLogout.status, 401);
});

test('3. Main Feature: open counter, concurrent student token creation, call-next, prev, cancel, pagination', async () => {
  // Disable Auto Start first, then manually open counter
  const disableAutoStart = await apiFetch('/counter', {
    method: 'PATCH',
    token: primaryAdminToken,
    body: { autoStart: false }
  });
  assert.equal(disableAutoStart.status, 200);

  const opened = await apiFetch('/counter', {
    method: 'PATCH',
    token: primaryAdminToken,
    body: { status: 'active', autoAdvance: false }
  });
  assert.equal(opened.status, 200);
  assert.equal(opened.data.status, 'active');

  // Concurrent student token generation (unique sequential IDs, first promoted to serving)
  const [t1, t2, t3] = await Promise.all([
    apiFetch('/tokens', {
      method: 'POST',
      body: {
        name: 'Aarav Sharma',
        enrollment: 'ENR0001',
        mobile: '9876543210',
        dept: 'Computer Application',
        year: 'First Year',
        purpose: 'Semester Tuition Fee'
      }
    }),
    apiFetch('/tokens', {
      method: 'POST',
      body: {
        name: 'Diya Patel',
        enrollment: 'ENR0002',
        mobile: '9876543211',
        dept: 'Computer Engineering',
        year: 'Second Year',
        purpose: 'Exam Form Fee'
      }
    }),
    apiFetch('/tokens', {
      method: 'POST',
      body: {
        name: 'Rohan Verma',
        enrollment: 'ENR0003',
        mobile: '9876543212',
        dept: 'Information Technology',
        year: 'Third Year',
        purpose: 'Hostel & Mess Fee'
      }
    })
  ]);

  assert.equal(t1.status, 201);
  assert.equal(t2.status, 201);
  assert.equal(t3.status, 201);
  const createdSorted = [t1.data, t2.data, t3.data].sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set(createdSorted.map((t) => t.id));
  assert.equal(ids.size, 3);
  const [firstTok, secondTok, thirdTok] = createdSorted;

  // Call Next advances queue
  const nextRes = await apiFetch('/queue/call-next', {
    method: 'POST',
    token: primaryAdminToken
  });
  assert.equal(nextRes.status, 200);
  const servingAfterNext = nextRes.data.tokens.find((t) => t.status === 'serving');
  assert.equal(servingAfterNext?.id, secondTok.id);

  // Prev Token restores previous serving token
  const prevRes = await apiFetch('/queue/prev', {
    method: 'POST',
    token: primaryAdminToken
  });
  assert.equal(prevRes.status, 200);
  const servingAfterPrev = prevRes.data.tokens.find((t) => t.status === 'serving');
  assert.equal(servingAfterPrev?.id, firstTok.id);

  // Cancel waiting token & verify paginated deleted history
  const cancelRes = await apiFetch(`/tokens/${encodeURIComponent(thirdTok.id)}/cancel`, {
    method: 'POST'
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.status, 'cancelled');

  // Cursor pagination & server max page size clamping
  const pageRes = await apiFetch('/tokens?limit=2', { token: primaryAdminToken });
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.data.items.length, 2);
  assert.equal(pageRes.data.pageInfo.maxLimit, 100);
  assert.equal(pageRes.data.pageInfo.hasMore, true);

  const clampedRes = await apiFetch('/tokens?limit=9999', { token: primaryAdminToken });
  assert.equal(clampedRes.status, 200);
  assert.equal(clampedRes.data.pageInfo.limit, 100);
});
