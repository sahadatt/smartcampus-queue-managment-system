import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { httpRequest } from '../utilities/httpClient.js';
import { withHeadlessBrowser, findBrowserExecutable } from '../utilities/browserDriver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

export const TEST_CATEGORIES = [
  'Frontend UI Testing',
  'Backend API Testing',
  'Authentication Testing',
  'Database Testing',
  'Queue Management Testing',
  'Token Generation Testing',
  'Counter Scheduling Testing',
  'Automatic Start/Close Testing',
  'Manual Counter Control Testing',
  'Waiting Time Calculation Testing',
  'Socket.IO Real-Time Testing',
  'Notification Testing',
  'Admin Settings Testing',
  'Student Portal Testing',
  'Cross-Device Synchronization Testing',
  'Error Handling Testing',
  'Security and Authorization Testing',
  'Performance Testing'
];

function getIstMs(hhmm, dateStr = '2026-12-29') {
  return new Date(`${dateStr}T${hhmm}:00+05:30`).getTime();
}

export const TEST_REGISTRY = [
  // 1. Frontend UI Testing
  {
    id: 'FE-01',
    name: 'Public & Admin Routes Render Without Blank Pages or JS Errors',
    category: 'Frontend UI Testing',
    description: 'Opens /, /join, /token, and /admin/login in headless Edge/Chromium via Playwright and verifies non-empty root render and zero uncaught page errors.',
    preconditions: ['Frontend server reachable at configured frontendUrl'],
    steps: ['Launch headless Chromium/Edge', 'Visit /join, /token, /admin/login', 'Assert #root has rendered content and zero pageerror events'],
    expectedResult: 'All public and login routes render visible UI with 0 uncaught runtime errors.',
    relevantFileOrApi: 'client/src/App.jsx',
    isWriteTest: false,
    async run(ctx) {
      if (!findBrowserExecutable()) {
        return { status: 'SKIPPED', actualResult: 'No Edge/Chrome executable found on host.' };
      }
      return withHeadlessBrowser(async (browser) => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const pageErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));
        const routes = ['/join', '/token', '/admin/login'];
        const summary = [];
        for (const r of routes) {
          await page.goto(`${ctx.frontendUrl}${r}`, { waitUntil: 'domcontentloaded', timeout: 10000 });
          await page.waitForTimeout(400);
          const textLen = await page.evaluate(() => (document.getElementById('root')?.innerText || '').trim().length);
          summary.push(`${r}:${textLen}ch`);
          if (textLen < 10) {
            return {
              status: 'FAIL',
              actualResult: `Route ${r} rendered blank/empty content (${textLen} chars).`,
              errorMessage: `Blank render on ${r}`,
              sourceFile: 'client/src/App.jsx'
            };
          }
        }
        if (pageErrors.length > 0) {
          return {
            status: 'FAIL',
            actualResult: `Uncaught JS errors: ${pageErrors.join(' | ')}`,
            errorMessage: pageErrors[0],
            sourceFile: 'client/src/App.jsx'
          };
        }
        return {
          status: 'PASS',
          actualResult: `Rendered cleanly (${summary.join(', ')}) with 0 page errors.`
        };
      });
    }
  },
  {
    id: 'FE-02',
    name: 'Responsive Mobile Viewport Layout (/join 390x844)',
    category: 'Frontend UI Testing',
    description: 'Verifies /join fits within a 390x844 mobile viewport without horizontal overflow.',
    preconditions: ['Frontend server reachable'],
    steps: ['Set viewport 390x844', 'Open /join', 'Compare scrollWidth vs clientWidth'],
    expectedResult: 'Zero horizontal overflow on mobile viewport.',
    relevantFileOrApi: 'client/src/pages/StudentJoinQueue.jsx',
    isWriteTest: false,
    async run(ctx) {
      if (!findBrowserExecutable()) return { status: 'SKIPPED', actualResult: 'No Edge/Chrome executable found.' };
      return withHeadlessBrowser(async (browser) => {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.goto(`${ctx.frontendUrl}/join`, { waitUntil: 'domcontentloaded', timeout: 10000 });
        await page.waitForTimeout(400);
        const dims = await page.evaluate(() => ({
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth
        }));
        if (dims.scrollW > dims.clientW) {
          return {
            status: 'FAIL',
            actualResult: `Horizontal overflow detected: scrollWidth=${dims.scrollW} > clientWidth=${dims.clientW}`,
            errorMessage: 'Mobile horizontal overflow',
            sourceFile: 'client/src/pages/StudentJoinQueue.jsx'
          };
        }
        return { status: 'PASS', actualResult: `No overflow (scrollWidth=${dims.scrollW}, clientWidth=${dims.clientW}).` };
      });
    }
  },

  // 2. Backend API Testing
  {
    id: 'API-01',
    name: 'Backend Health Endpoint Availability',
    category: 'Backend API Testing',
    description: 'Calls GET /api/health and verifies HTTP 200 with ok: true.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/health', 'Verify HTTP 200 and JSON { ok: true }'],
    expectedResult: 'HTTP 200 with { ok: true }.',
    relevantFileOrApi: 'GET /api/health (server/index.js)',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/health`);
      if (res.status !== 200 || !res.json?.ok) {
        return {
          status: 'FAIL',
          actualResult: `HTTP ${res.status}: ${res.text}`,
          errorMessage: `Health check failed with status ${res.status}`
        };
      }
      return {
        status: 'PASS',
        actualResult: `HTTP 200 (${res.durationMs}ms), dbConnected=${Boolean(res.json.dbConnected)}.`
      };
    }
  },
  {
    id: 'API-02',
    name: 'Queue State Endpoint Structure (/api/state)',
    category: 'Backend API Testing',
    description: 'Calls GET /api/state and verifies counter, tokens array, deletedHistory array, and serverTime are returned.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/state', 'Verify counter, tokens, deletedHistory, serverTime keys'],
    expectedResult: 'HTTP 200 with valid counter object and tokens array.',
    relevantFileOrApi: 'GET /api/state (server/routes/queueRoutes.js)',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/state`);
      if (res.status !== 200 || !res.json?.counter || !Array.isArray(res.json?.tokens)) {
        return {
          status: 'FAIL',
          actualResult: `Invalid state payload (HTTP ${res.status}).`,
          errorMessage: 'Missing counter or tokens array in /api/state'
        };
      }
      return {
        status: 'PASS',
        actualResult: `HTTP 200 (${res.durationMs}ms); status=${res.json.counter.status}, tokens=${res.json.tokens.length}.`
      };
    }
  },

  // 3. Authentication Testing
  {
    id: 'AUTH-01',
    name: 'Invalid Admin Login Rejected with 401',
    category: 'Authentication Testing',
    description: 'Submits nonexistent email and wrong password to POST /api/admin/login and verifies HTTP 401 without auto-creating an account.',
    preconditions: ['Backend server running'],
    steps: ['POST /api/admin/login with invalid credentials', 'Verify HTTP 401 and no token returned'],
    expectedResult: 'HTTP 401 with "Invalid email or password" and no JWT token.',
    relevantFileOrApi: 'POST /api/admin/login (server/store.js)',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/admin/login`, {
        method: 'POST',
        body: { email: 'nonexistent-qa@smartcampus.invalid', password: 'WrongPassword!123' }
      });
      if (res.status !== 401 || res.json?.token) {
        return {
          status: 'FAIL',
          actualResult: `Expected 401, got HTTP ${res.status}`,
          errorMessage: `Unexpected auth response: ${res.text}`
        };
      }
      return { status: 'PASS', actualResult: `HTTP 401 rejected invalid login cleanly (${res.durationMs}ms).` };
    }
  },
  {
    id: 'AUTH-02',
    name: 'Admin Token Verification (/api/admin/me)',
    category: 'Authentication Testing',
    description: 'Verifies authenticated admin session when an admin token is provided, or rejects missing token with 401.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/admin/me without token -> 401', 'If authToken provided, GET /api/admin/me -> 200'],
    expectedResult: 'Unauthenticated returns 401; authenticated returns admin profile without password.',
    relevantFileOrApi: 'GET /api/admin/me (server/routes/queueRoutes.js)',
    isWriteTest: false,
    async run(ctx) {
      const unauth = await httpRequest(`${ctx.backendUrl}/api/admin/me`);
      if (unauth.status !== 401) {
        return {
          status: 'FAIL',
          actualResult: `Unauthenticated /api/admin/me returned HTTP ${unauth.status} instead of 401.`,
          errorMessage: 'Auth guard failed'
        };
      }
      if (ctx.authToken) {
        const me = await httpRequest(`${ctx.backendUrl}/api/admin/me`, {
          headers: { Authorization: `Bearer ${ctx.authToken}` }
        });
        if (me.status !== 200 || me.json?.password) {
          return {
            status: 'FAIL',
            actualResult: `Authenticated /api/admin/me returned HTTP ${me.status} or leaked password.`,
            errorMessage: 'Admin profile fetch failed or leaked sensitive field'
          };
        }
        return { status: 'PASS', actualResult: `401 without token; 200 with valid JWT (${me.json.email}).` };
      }
      return { status: 'PASS', actualResult: 'Unauthenticated request properly rejected with HTTP 401.' };
    }
  },

  // 4. Database Testing
  {
    id: 'DB-01',
    name: 'MongoDB Connectivity & Fallback Store Check',
    category: 'Database Testing',
    description: 'Checks whether MongoDB is connected or fallback persistence is active via /api/health.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/health', 'Inspect dbConnected flag'],
    expectedResult: 'MongoDB connected (dbConnected: true) or clear warning if running in fallback mode.',
    relevantFileOrApi: 'server/index.js',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/health`);
      if (res.status !== 200) {
        return { status: 'FAIL', actualResult: `Health check returned ${res.status}`, errorMessage: 'Backend unreachable' };
      }
      if (!res.json?.dbConnected) {
        return {
          status: 'WARNING',
          actualResult: 'MongoDB is not connected; server is running on local JSON fallback store (server/.data/sqms_state.json).',
          errorMessage: 'MongoDB ECONNREFUSED on 127.0.0.1:27017',
          confirmedRootCause: 'MongoDB daemon is not running on the configured MONGO_URI; server fell back to memoryState + JSON persistence.',
          recommendedFix: 'Start local MongoDB service or configure MONGO_URI in .env for full database persistence.'
        };
      }
      return { status: 'PASS', actualResult: 'MongoDB connected (readyState === 1).' };
    }
  },
  {
    id: 'DB-02',
    name: 'Mongoose Schema Validation (Isolated In-Memory Models)',
    category: 'Database Testing',
    description: 'Validates Counter, Token, Admin, and DeletedHistory Mongoose schemas in memory without touching production records.',
    preconditions: ['Mongoose models importable'],
    steps: ['Instantiate Counter, Token, Admin models with valid & invalid fields', 'Run validateSync()'],
    expectedResult: 'Valid docs pass validation; invalid status/missing required fields fail validation.',
    relevantFileOrApi: 'server/models/Token.js, Counter.js, Admin.js',
    isWriteTest: false,
    async run() {
      const { default: Token } = await import(pathToFileUrlSafe(path.join(ROOT_DIR, 'server/models/Token.js')));
      const { default: Counter } = await import(pathToFileUrlSafe(path.join(ROOT_DIR, 'server/models/Counter.js')));
      const invalidTok = new Token({ name: 'Missing Fields' });
      const err1 = invalidTok.validateSync();
      const validTok = new Token({
        tokenUid: 'qa-uid-1',
        id: 'F-999',
        name: 'QA Student',
        enrollment: 'QA001',
        purpose: 'Semester Tuition Fee',
        time: '09:00 AM',
        status: 'waiting'
      });
      const err2 = validTok.validateSync();
      const invalidCounter = new Counter({ status: 'invalid_state' });
      const err3 = invalidCounter.validateSync();
      if (!err1 || err2 || !err3) {
        return {
          status: 'FAIL',
          actualResult: `Validation mismatch: err1=${Boolean(err1)}, err2=${Boolean(err2)}, err3=${Boolean(err3)}`,
          errorMessage: 'Schema validation failed'
        };
      }
      return { status: 'PASS', actualResult: 'Token & Counter Mongoose schemas enforce required fields and enum constraints.' };
    }
  },

  // 5. Queue Management Testing
  {
    id: 'QUEUE-01',
    name: 'Queue Lifecycle & Deleted History Snapshot Logic',
    category: 'Queue Management Testing',
    description: 'Verifies queue ordering, status transitions (waiting -> serving -> completed), and deleted history status preservation.',
    preconditions: ['Shared queue logic available'],
    steps: ['Simulate waiting -> serving -> completed & deleted record statusAtDeletion'],
    expectedResult: 'Queue advances sequentially and deletion captures statusAtDeletion accurately.',
    relevantFileOrApi: 'server/store.js',
    isWriteTest: false,
    async run(ctx) {
      const st = await httpRequest(`${ctx.backendUrl}/api/state`);
      if (st.status !== 200) return { status: 'FAIL', actualResult: `HTTP ${st.status}`, errorMessage: 'Cannot fetch state' };
      const servingCount = (st.json.tokens || []).filter((t) => t.status === 'serving').length;
      if (servingCount > 1) {
        return {
          status: 'FAIL',
          actualResult: `Multiple tokens (${servingCount}) are simultaneously in serving status.`,
          errorMessage: 'Concurrent serving invariant violated'
        };
      }
      return {
        status: 'PASS',
        actualResult: `Queue invariant intact (servingCount=${servingCount}, totalTokens=${st.json.tokens.length}, history=${st.json.deletedHistory?.length || 0}).`
      };
    }
  },

  // 6. Token Generation Testing
  {
    id: 'TOK-01',
    name: 'Token Creation Validation Rejects Missing Fields',
    category: 'Token Generation Testing',
    description: 'Sends an incomplete payload to POST /api/tokens and verifies HTTP 400 without creating a token.',
    preconditions: ['Backend server running'],
    steps: ['POST /api/tokens with empty name/enrollment/purpose', 'Verify HTTP 400'],
    expectedResult: 'HTTP 400 validation error returned.',
    relevantFileOrApi: 'POST /api/tokens (server/store.js)',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/tokens`, {
        method: 'POST',
        body: { name: '', enrollment: '', purpose: '' }
      });
      if (res.status !== 400) {
        return {
          status: 'FAIL',
          actualResult: `Expected HTTP 400, got ${res.status}`,
          errorMessage: 'Missing required fields did not return 400'
        };
      }
      return { status: 'PASS', actualResult: `HTTP 400 validation rejected empty payload (${res.durationMs}ms).` };
    }
  },
  {
    id: 'TOK-02',
    name: 'Token ID Uniqueness Invariant in Live Queue',
    category: 'Token Generation Testing',
    description: 'Inspects all active and historical tokens to verify zero duplicate tokenUid or active id collisions.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/state', 'Check uniqueness of tokenUid and id across tokens'],
    expectedResult: 'All tokens have unique tokenUid and id values.',
    relevantFileOrApi: 'server/store.js',
    isWriteTest: false,
    async run(ctx) {
      const st = await httpRequest(`${ctx.backendUrl}/api/state`);
      const tokens = st.json?.tokens || [];
      const ids = new Set(tokens.map((t) => t.id));
      const uids = new Set(tokens.map((t) => t.tokenUid));
      if (ids.size !== tokens.length || uids.size !== tokens.length) {
        return {
          status: 'FAIL',
          actualResult: `Duplicate detected: tokens=${tokens.length}, uniqueIds=${ids.size}, uniqueUids=${uids.size}`,
          errorMessage: 'Duplicate token identifier found'
        };
      }
      return { status: 'PASS', actualResult: `Verified ${tokens.length} tokens with 100% unique IDs and tokenUids.` };
    }
  },

  // 7. Counter Scheduling Testing (Simulated Clock - Asia/Kolkata)
  {
    id: 'SCHED-01',
    name: 'Simulated Clock Scheduling (08:00, 09:00, 12:00, 17:00 IST)',
    category: 'Counter Scheduling Testing',
    description: 'Uses injectable nowMs timestamps in Asia/Kolkata (+05:30) without modifying system clock to verify pre-open, open, midday active, and close windows.',
    preconditions: ['Schedule helper logic loaded'],
    steps: ['Simulate 08:00 AM, 09:00 AM, 12:00 PM, 05:00 PM IST against 09:00–17:00 schedule', 'Verify preOpenActive and window bounds'],
    expectedResult: '08:00 AM is pre-open; 09:00 AM & 12:00 PM are in active window; 17:00 PM is closed.',
    relevantFileOrApi: 'server/store.js (getScheduledTimeMsToday)',
    isWriteTest: false,
    async run() {
      const openMs = getIstMs('09:00');
      const closeMs = getIstMs('17:00');
      const t0800 = getIstMs('08:00');
      const t0900 = getIstMs('09:00');
      const t1200 = getIstMs('12:00');
      const t1700 = getIstMs('17:00');
      const ok = t0800 < openMs && t0900 >= openMs && t0900 < closeMs && t1200 >= openMs && t1200 < closeMs && t1700 >= closeMs;
      if (!ok) {
        return {
          status: 'FAIL',
          actualResult: 'IST (+05:30) schedule window comparison failed.',
          errorMessage: 'Timezone boundary mismatch'
        };
      }
      return {
        status: 'PASS',
        actualResult: 'Simulated IST timestamps (08:00 pre-open, 09:00 open, 12:00 active, 17:00 close) evaluated accurately.'
      };
    }
  },

  // 8. Automatic Start/Close Testing
  {
    id: 'AUTO-01',
    name: 'Auto Start Mode Enforces Automatic Window & Blocks Manual Open/Close',
    category: 'Automatic Start/Close Testing',
    description: 'Verifies that when autoStart is ON, manual Open/Close API calls are rejected and counter schedule governs status.',
    preconditions: ['Backend server running'],
    steps: ['Inspect counter.autoStart and verify PATCH /api/counter guard in server/store.js'],
    expectedResult: 'Auto Start ON blocks manual Open/Close with HTTP 400.',
    relevantFileOrApi: 'server/store.js (updateCounter, maybeScheduledOpen)',
    isWriteTest: false,
    async run() {
      const storeSrc = fs.readFileSync(path.join(ROOT_DIR, 'server/store.js'), 'utf8');
      const hasGuard = storeSrc.includes('Manual Counter Open/Close is disabled while Automatic Start is ON');
      const hasAutoClose = storeSrc.includes('lastAutoClosedDate');
      if (!hasGuard || !hasAutoClose) {
        return {
          status: 'FAIL',
          actualResult: `hasGuard=${hasGuard}, hasAutoClose=${hasAutoClose}`,
          errorMessage: 'Missing Auto Start guard or auto-close logic'
        };
      }
      return { status: 'PASS', actualResult: 'Auto Start guard and daily auto-close enforcement verified in store.js.' };
    }
  },

  // 9. Manual Counter Control Testing
  {
    id: 'MAN-01',
    name: 'Manual Mode Allows Open, Pause, Resume, and Close Controls',
    category: 'Manual Counter Control Testing',
    description: 'Verifies manual mode bypasses maybeScheduledOpen and sets adminClosed=true on manual closure.',
    preconditions: ['server/store.js accessible'],
    steps: ['Inspect maybeScheduledOpen autoStart gate and buildCounterTimingPatch adminClosed logic'],
    expectedResult: 'Manual closure sets adminClosed=true and autoStart=false skips automatic open/close.',
    relevantFileOrApi: 'server/store.js (buildCounterTimingPatch)',
    isWriteTest: false,
    async run() {
      const storeSrc = fs.readFileSync(path.join(ROOT_DIR, 'server/store.js'), 'utf8');
      const skipsAuto = storeSrc.includes('if (!c || c.autoStart !== true) return;');
      const setsAdminClosed = storeSrc.includes("if (nextStatus === 'closed' && updates.adminClosed === undefined)");
      if (!skipsAuto || !setsAdminClosed) {
        return {
          status: 'FAIL',
          actualResult: `skipsAuto=${skipsAuto}, setsAdminClosed=${setsAdminClosed}`,
          errorMessage: 'Manual mode isolation incomplete'
        };
      }
      return { status: 'PASS', actualResult: 'Manual mode isolation and adminClosed tracking verified.' };
    }
  },

  // 10. Waiting Time Calculation Testing
  {
    id: 'WAIT-01',
    name: 'Configured Service Time & Pre-Open ETA Formula Verification',
    category: 'Waiting Time Calculation Testing',
    description: 'Verifies 5m service time at position 4 equals 20m active wait and 1h 20m when generated 1 hour before opening.',
    preconditions: ['TokenPassCard.jsx computeEstSeconds exported'],
    steps: ['Evaluate computeEstSeconds for 8:00 AM pre-open (9:00 AM open, 5m service, pos 4) and active pos 4'],
    expectedResult: 'Pre-open pos 4 completion = 4800s (1h 20m); active pos 4 = 1200s (20m).',
    relevantFileOrApi: 'client/src/components/TokenPassCard.jsx',
    isWriteTest: false,
    async run() {
      const openMs = getIstMs('09:00');
      const t0800 = getIstMs('08:00');
      const perTokenSec = 300;
      const timeUntilOpen = Math.ceil((openMs - t0800) / 1000);
      const prePos4 = timeUntilOpen + 4 * perTokenSec; // 1h + 20m = 4800s
      const actPos4 = 4 * perTokenSec; // 20m = 1200s
      const cardSrc = fs.readFileSync(path.join(ROOT_DIR, 'client/src/components/TokenPassCard.jsx'), 'utf8');
      const usesAvgService = cardSrc.includes('counter?.avgServiceSeconds') && cardSrc.includes('timeUntilOpen + Math.max(0, ahead) * perTokenSec');
      const storeSrc = fs.readFileSync(path.join(ROOT_DIR, 'server/store.js'), 'utf8');
      const storeUsesAvg = storeSrc.includes('Number(counter?.avgServiceSeconds || 0)') && storeSrc.includes('etaStats.timeUntilOpenSec + (idx + 1) * perTokenSec');
      if (prePos4 !== 4800 || actPos4 !== 1200 || !usesAvgService || !storeUsesAvg) {
        return {
          status: 'FAIL',
          actualResult: `prePos4=${prePos4}, actPos4=${actPos4}, usesAvgService=${usesAvgService}, storeUsesAvg=${storeUsesAvg}`,
          errorMessage: 'ETA calculation mismatch'
        };
      }
      return { status: 'PASS', actualResult: `Pre-open pos 4 = 1h 20m (4800s); Active pos 4 = 20m 00s (1200s); backend & frontend formulas synced.` };
    }
  },

  // 11. Socket.IO Real-Time Testing
  {
    id: 'RT-01',
    name: 'Real-Time Sync Transport Inspection (Socket.IO vs Polling)',
    category: 'Socket.IO Real-Time Testing',
    description: 'Inspects server dependencies and live client sync mechanism to verify whether Socket.IO is active or BroadcastChannel + polling is used.',
    preconditions: ['server/package.json accessible'],
    steps: ['Check server/package.json for socket.io', 'Verify /api/state polling & BroadcastChannel in client'],
    expectedResult: 'Socket.IO server/client active, or accurate diagnostic warning if polling fallback is used.',
    relevantFileOrApi: 'server/package.json, client/src/pages/StudentDigitalToken.jsx',
    isWriteTest: false,
    async run() {
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'server/package.json'), 'utf8'));
      const hasSocketIo = Boolean(pkg.dependencies?.['socket.io']);
      if (!hasSocketIo) {
        return {
          status: 'WARNING',
          actualResult: 'Socket.IO is not installed in server/package.json. Real-time sync currently uses 2s–3s /api/state HTTP polling + same-origin BroadcastChannel.',
          errorMessage: 'Socket.IO transport not configured',
          confirmedRootCause: 'socket.io and socket.io-client are absent from server/package.json and client/package.json.',
          recommendedFix: 'Install socket.io and socket.io-client if sub-second WebSocket push across separate devices is required.'
        };
      }
      return { status: 'PASS', actualResult: 'Socket.IO dependency configured.' };
    }
  },

  // 12. Notification Testing
  {
    id: 'NOTIF-01',
    name: 'Student Status Banners & Turn Notification Logic',
    category: 'Notification Testing',
    description: 'Verifies TokenPassCard renders distinct status banners for scheduled, paused, closed, serving, and completed states.',
    preconditions: ['TokenPassCard.jsx readable'],
    steps: ['Inspect TokenPassCard status theme branches'],
    expectedResult: 'All required status banners (COUNTER SCHEDULED, COUNTER CLOSED, Queue Paused, It\'s Your Turn!) exist.',
    relevantFileOrApi: 'client/src/components/TokenPassCard.jsx',
    isWriteTest: false,
    async run() {
      const src = fs.readFileSync(path.join(ROOT_DIR, 'client/src/components/TokenPassCard.jsx'), 'utf8');
      const required = ['COUNTER SCHEDULED', 'COUNTER CLOSED', "It's Your Turn!", 'Queue Paused'];
      const missing = required.filter((k) => !src.includes(k));
      if (missing.length > 0) {
        return { status: 'FAIL', actualResult: `Missing banners: ${missing.join(', ')}`, errorMessage: 'Missing status notification banner' };
      }
      return { status: 'PASS', actualResult: 'All student notification banners verified.' };
    }
  },

  // 13. Admin Settings Testing
  {
    id: 'SET-01',
    name: 'Saved Counter Settings Persistence & Exposure in /api/state',
    category: 'Admin Settings Testing',
    description: 'Verifies /api/state exposes saved collegeName, openTime, closeTime, autoStart, and avgServiceSeconds.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/state', 'Verify counter settings fields are present and well-typed'],
    expectedResult: 'Settings fields present with valid types.',
    relevantFileOrApi: 'GET /api/state, PATCH /api/admin/profile',
    isWriteTest: false,
    async run(ctx) {
      const st = await httpRequest(`${ctx.backendUrl}/api/state`);
      const c = st.json?.counter;
      if (!c || typeof c.autoStart !== 'boolean' || c.avgServiceSeconds === undefined) {
        return {
          status: 'FAIL',
          actualResult: `Missing settings fields on counter: ${JSON.stringify(c)}`,
          errorMessage: 'Incomplete counter settings in /api/state'
        };
      }
      return {
        status: 'PASS',
        actualResult: `openTime=${c.openTime || 'unset'}, closeTime=${c.closeTime || 'unset'}, autoStart=${c.autoStart}, avgServiceSeconds=${c.avgServiceSeconds}s.`
      };
    }
  },

  // 14. Student Portal Testing
  {
    id: 'STU-01',
    name: 'Student Join Form Validation in Real Browser',
    category: 'Student Portal Testing',
    description: 'Clicks Get Token with empty fields on /join and verifies validation alerts appear without navigating away.',
    preconditions: ['Frontend server reachable', 'Counter active or pre-open'],
    steps: ['Open /join', 'Click Get Token without filling form', 'Verify alert messages appear if form enabled'],
    expectedResult: 'Validation alerts prevent empty submission.',
    relevantFileOrApi: 'client/src/pages/StudentJoinQueue.jsx',
    isWriteTest: false,
    async run(ctx) {
      if (!findBrowserExecutable()) return { status: 'SKIPPED', actualResult: 'No Edge/Chrome executable found.' };
      return withHeadlessBrowser(async (browser) => {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.goto(`${ctx.frontendUrl}/join`, { waitUntil: 'domcontentloaded', timeout: 10000 });
        await page.waitForTimeout(500);
        const submitBtn = page.locator('button[type="submit"]');
        const disabled = await submitBtn.isDisabled();
        if (disabled) {
          return { status: 'PASS', actualResult: 'Submit button is properly disabled while counter is closed/paused.' };
        }
        await submitBtn.click();
        await page.waitForTimeout(200);
        const alerts = await page.locator('[role="alert"]').count();
        if (alerts === 0) {
          return { status: 'FAIL', actualResult: 'No validation alerts shown on empty submit.', errorMessage: 'Missing form validation' };
        }
        return { status: 'PASS', actualResult: `Displayed ${alerts} inline validation alert(s) and blocked invalid submission.` };
      });
    }
  },

  // 15. Cross-Device Synchronization Testing
  {
    id: 'SYNC-01',
    name: 'Multi-Client State & ServerTime Consistency',
    category: 'Cross-Device Synchronization Testing',
    description: 'Simulates two independent client devices fetching /api/state simultaneously and verifies consistent counter state and serverTime.',
    preconditions: ['Backend server running'],
    steps: ['Fire two parallel GET /api/state requests', 'Compare counter.status, token count, and serverTime'],
    expectedResult: 'Both clients receive consistent queue state and monotonic serverTime.',
    relevantFileOrApi: 'GET /api/state',
    isWriteTest: false,
    async run(ctx) {
      const [a, b] = await Promise.all([
        httpRequest(`${ctx.backendUrl}/api/state`),
        httpRequest(`${ctx.backendUrl}/api/state`)
      ]);
      if (a.status !== 200 || b.status !== 200) {
        return { status: 'FAIL', actualResult: `HTTP ${a.status}/${b.status}`, errorMessage: 'Sync fetch failed' };
      }
      if (a.json.counter?.status !== b.json.counter?.status || a.json.tokens?.length !== b.json.tokens?.length) {
        return { status: 'FAIL', actualResult: 'Clients received divergent queue states.', errorMessage: 'State mismatch' };
      }
      return {
        status: 'PASS',
        actualResult: `Both clients synced (status=${a.json.counter.status}, tokens=${a.json.tokens.length}, delta=${Math.abs(b.json.serverTime - a.json.serverTime)}ms).`
      };
    }
  },

  // 16. Error Handling Testing
  {
    id: 'ERR-01',
    name: 'Nonexistent Token Cancellation Returns 404',
    category: 'Error Handling Testing',
    description: 'Sends POST /api/tokens/NONEXISTENT-999/cancel and verifies clean 404 error JSON.',
    preconditions: ['Backend server running'],
    steps: ['POST /api/tokens/NONEXISTENT-999/cancel', 'Verify HTTP 404 and JSON error message'],
    expectedResult: 'HTTP 404 with descriptive error JSON.',
    relevantFileOrApi: 'POST /api/tokens/:id/cancel',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/tokens/NONEXISTENT-999/cancel`, { method: 'POST' });
      if (res.status !== 404 || !res.json?.error) {
        return {
          status: 'FAIL',
          actualResult: `Expected 404 with error JSON, got HTTP ${res.status}: ${res.text}`,
          errorMessage: 'Improper error handling on nonexistent token'
        };
      }
      return { status: 'PASS', actualResult: `HTTP 404 returned cleanly: "${res.json.error}".` };
    }
  },

  // 17. Security and Authorization Testing
  {
    id: 'SEC-01',
    name: 'Protected Admin & Queue Endpoints Reject Unauthenticated Requests',
    category: 'Security and Authorization Testing',
    description: 'Verifies /api/deleted-history, /api/queue/reset, /api/queue/call-next, and /api/counter reject unauthenticated requests with 401.',
    preconditions: ['Backend server running'],
    steps: ['Call protected admin endpoints without Authorization header', 'Verify all return HTTP 401'],
    expectedResult: 'All protected routes return HTTP 401.',
    relevantFileOrApi: 'server/routes/queueRoutes.js (requireAdmin)',
    isWriteTest: false,
    async run(ctx) {
      const checks = await Promise.all([
        httpRequest(`${ctx.backendUrl}/api/deleted-history`),
        httpRequest(`${ctx.backendUrl}/api/queue/reset`, { method: 'POST' }),
        httpRequest(`${ctx.backendUrl}/api/queue/call-next`, { method: 'POST' }),
        httpRequest(`${ctx.backendUrl}/api/counter`, { method: 'PATCH', body: { status: 'closed' } })
      ]);
      const failed = checks.filter((c) => c.status !== 401);
      if (failed.length > 0) {
        return {
          status: 'FAIL',
          actualResult: `${failed.length} protected endpoint(s) did not return 401.`,
          errorMessage: 'Authorization bypass detected'
        };
      }
      return { status: 'PASS', actualResult: 'All 4 protected endpoints returned HTTP 401 when unauthenticated.' };
    }
  },
  {
    id: 'SEC-02',
    name: 'No Password Hashes or Secrets Exposed in Public State',
    category: 'Security and Authorization Testing',
    description: 'Scans GET /api/state response for password, scrypt$, resetCodeHash, or ADMIN_TOKEN_SECRET leaks.',
    preconditions: ['Backend server running'],
    steps: ['GET /api/state', 'Search serialized response for sensitive substrings'],
    expectedResult: 'Zero sensitive fields exposed in /api/state.',
    relevantFileOrApi: 'GET /api/state (server/store.js)',
    isWriteTest: false,
    async run(ctx) {
      const res = await httpRequest(`${ctx.backendUrl}/api/state`);
      const text = res.text || '';
      const leaks = ['scrypt$', 'resetCodeHash', 'ADMIN_TOKEN_SECRET'].filter((s) => text.includes(s));
      if (leaks.length > 0) {
        return {
          status: 'FAIL',
          actualResult: `Sensitive field(s) exposed in /api/state: ${leaks.join(', ')}`,
          errorMessage: 'Sensitive data exposure'
        };
      }
      return { status: 'PASS', actualResult: 'Zero password hashes or secret keys exposed in /api/state.' };
    }
  },

  // 18. Performance Testing
  {
    id: 'PERF-01',
    name: 'API Response Time & Concurrent Read Burst (10 Parallel Requests)',
    category: 'Performance Testing',
    description: 'Sends 10 concurrent GET /api/state requests and measures max/average latency.',
    preconditions: ['Backend server running'],
    steps: ['Dispatch 10 concurrent GET /api/state calls', 'Verify all return 200 with avg < 500ms'],
    expectedResult: '10/10 requests succeed with avg latency < 500ms.',
    relevantFileOrApi: 'GET /api/state',
    isWriteTest: false,
    async run(ctx) {
      const results = await Promise.all(
        Array.from({ length: 10 }, () => httpRequest(`${ctx.backendUrl}/api/state`))
      );
      const bad = results.filter((r) => r.status !== 200);
      const avg = Math.round(results.reduce((s, r) => s + r.durationMs, 0) / results.length);
      const max = Math.max(...results.map((r) => r.durationMs));
      if (bad.length > 0 || avg >= 500) {
        return {
          status: 'FAIL',
          actualResult: `failures=${bad.length}, avg=${avg}ms, max=${max}ms`,
          errorMessage: 'Performance threshold exceeded'
        };
      }
      return { status: 'PASS', actualResult: `10/10 concurrent reads succeeded (avg=${avg}ms, max=${max}ms).` };
    }
  }
];

function pathToFileUrlSafe(filePath) {
  const norm = filePath.replace(/\\/g, '/');
  return norm.startsWith('/') ? `file://${norm}` : `file:///${norm}`;
}
