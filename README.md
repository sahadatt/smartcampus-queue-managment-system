# SmartCampus Queue Management System (SQMS)

A full-stack MERN (MongoDB, Express, React, Node.js) queue management and live digital token system built for college administration counters, featuring real-time Socket.IO synchronization, scheduled counter opening/closing in `Asia/Kolkata`, dynamic ETA calculation, and split Vercel + Render deployment support.

---

## Project Architecture

```text
Smartcampus - queue management system/
├── client/                  # React 18 + Vite + Tailwind CSS frontend (Vercel)
│   ├── src/
│   │   ├── api.js           # REST client (supports VITE_API_URL for split deploy)
│   │   ├── socket.js        # Scoped Socket.IO client subscription
│   │   ├── components/
│   │   │   ├── AdminAccountModals.jsx
│   │   │   ├── AnimatedModal.jsx
│   │   │   ├── QrGeneratorPage.jsx
│   │   │   └── TokenPassCard.jsx
│   │   ├── utils/
│   │   │   ├── deletedHistoryPdf.js
│   │   │   └── qrCode.js
│   │   └── pages/
│   │       ├── StudentJoinQueue.jsx
│   │       ├── StudentDigitalToken.jsx
│   │       ├── AdminLogin.jsx
│   │       ├── AdminDashboard.jsx
│   │       └── AdminProfile.jsx
│   └── vercel.json          # SPA rewrite rules for Vercel
├── server/                  # Express + Mongoose + Socket.IO backend (Render)
│   ├── index.js             # HTTP + Socket.IO server, CORS, 1s scheduler tick
│   ├── realtime.js          # Scoped Socket.IO rooms (public_queue, admin_room, token:<uid>)
│   ├── store.js             # Authoritative queue, scheduling, ETA & auth logic
│   ├── models/
│   │   ├── Admin.js
│   │   ├── Counter.js
│   │   ├── DeletedHistory.js
│   │   ├── QueueTransition.js
│   │   └── Token.js
│   └── routes/
│       └── queueRoutes.js
└── render.yaml              # Render Web Service blueprint for server/
```

---

## Key Features

### Student Portal (`/`, `/join`, `/token`)
- **Non-Scrollable Mobile-First Queue Form:** Validates Student Name, Enrollment Number, 10-digit Mobile Number, Department, Academic Year (1st–5th Year), and Purpose of Visit.
- **Digital Token Pass (`/token`):** Live Socket.IO updates, `serverOffset`-synchronized countdowns, pre-opening scheduled status (`COUNTER SCHEDULED`), manual-start delay notices (`WAITING FOR ADMIN START` / `COUNTER DELAYED BY X MINUTES`), active turn alerts (`It's Your Turn!`), and token cancellation.
- **Automatic First-Token Serving:** If the counter is already `active` with an empty queue, the first newly generated token is atomically promoted to `serving` on the backend.

### Admin Dashboard (`/admin/login`, `/admin/dashboard`, `/admin/profile`)
- **Authentication & Profile:** Scrypt password hashing, HMAC-signed JWT admin tokens, cross-device persistence, profile photo upload, password change, and 6-digit password reset flow.
- **Counter Controls:** Automatic Start (`autoStart` ON/OFF), Auto Calling (`autoAdvance` ON/OFF), Pause with reason, Resume, Open/Close Counter (disabled when `autoStart` is ON), and Reset Queue.
- **Queue Transitions (`Next` / `Previous`):**
  - `callNextToken()` advances the queue atomically under a mutex (`advancingQueue`) and `transitionEpoch` lock, anchoring future ETAs to the actual action timestamp.
  - `prevToken()` restores the immediately preceding completed token to `serving` and returns the current serving token to `waiting`, recording `completionReversed` in `QueueTransition`.
- **Deleted History & PDF Export:** Records `statusAtDeletion` and exports an A4 Portrait PDF report via `jspdf` + `jspdf-autotable`.
- **QR Code Generator:** Accessible from the bottom of the Admin Sidebar; generates standards-compliant PNG (`1024x1024`) and SVG QR codes pointing directly to `/join`, with link copying and a single-page A4 print-ready standee poster displaying the dynamic **College Name**, **Counter Number**, and **Building Name** (validates `VITE_PUBLIC_APP_URL` / non-localhost origin).
- **Light & Dark Mode + Typography:** Built with **Manrope** for headings and **Inter** (with `tabular-nums`) for body copy, labels, and dashboard statistics.

---

## Scheduling & ETA Rules (`Asia/Kolkata`)

- **Before Scheduled Opening (`nowMs < scheduledOpenMs`):**
  `ETA = Remaining Time Until Opening + (Students Ahead × Average Service Time Per Student)`
- **Manual Start Delay (`autoStart === false` and `nowMs >= scheduledOpenMs`):**
  `ETA = Delay Since Scheduled Opening + (Students Ahead × Average Service Time Per Student)`
- **Active Queue:**
  `ETA = Remaining Time of Currently Serving Token + (Waiting Tokens Ahead × Average Service Time Per Student)`
- **Scheduled Auto-Open & Auto-Close (`autoStart === true`):** Backend scheduler evaluates `openTime` and `closeTime` every second independently of any open admin dashboard.

---

## Environment Variables

### Backend (`server/.env.example`)
```env
PORT=5000
NODE_ENV=production
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/smartcampus_sqms
ADMIN_TOKEN_SECRET=replace-with-strong-random-secret
CLIENT_ORIGIN=https://your-app.vercel.app
```

### Frontend (`client/.env.example`)
```env
VITE_API_URL=https://smartcampus-sqms-backend.onrender.com
VITE_PUBLIC_APP_URL=https://your-app.vercel.app
```

---

## Local Development

```bash
# Install dependencies
npm run install:all

# Start Express + Vite dev servers (ports 5000 & 5173)
npm run dev

# Build production frontend bundle
npm --prefix client run build
```

---

## Deployment (Vercel + Render)

1. **Backend on Render:** Deploy `server/` using `render.yaml` (`npm --prefix server install` / `npm --prefix server start`, health check `/api/health`) and set `MONGO_URI`, `ADMIN_TOKEN_SECRET`, and `CLIENT_ORIGIN`.
2. **Frontend on Vercel:** Import the repository with Root Directory `client`, Framework `Vite`, and set `VITE_API_URL` (Render backend URL) and `VITE_PUBLIC_APP_URL` (deployed frontend URL for scannable QR codes). SPA rewrites are configured in `client/vercel.json`.

---

## Changelog & Engineering Log

- **2026-12-30 — Optimistic UI & Rollback for All Remaining Actions:** Extended instant optimistic UI updates with automatic rollback and user-facing error notifications to `handleIssueSubmit`, `handleEditSubmit`, `handleConfirmDelete`, and `handleResetQueue` in `AdminDashboard.jsx`, plus `handleConfirmCancel` in `StudentDigitalToken.jsx`.
- **2026-12-30 — Responsive WebP Avatar Variants (`small` / `medium` / `large`):** Upgraded uploaded profile image processing in `AdminAccountModals.jsx` to generate `64×64` (`small`), `192×192` (`medium`), and `512×512` (`large`) WebP variants (`image/webp`), persisted in `Admin.js` (`avatarVariants`) via `server/store.js`, and served with `srcSet` + `sizes` in `AdminAvatar` and `AdminProfile.jsx`.
- **2026-12-30 — Image Dimensions & Lazy Loading:** Added explicit `width`, `height`, and `decoding="async"` attributes to all `<img>` elements in `AdminAccountModals.jsx` (`AdminAvatar`) and `AdminProfile.jsx`, with `loading="lazy"` on below-the-fold/modal avatars to prevent layout shift.
- **2026-12-30 — Smooth Page Transitions & Reduced-Motion Support:** Added a 200ms `page-transition-enter` route transition in `client/src/App.jsx` and `client/src/index.css` with `@media (prefers-reduced-motion: reduce)` disabling page, shake, ping, and pulse animations when reduced motion is enabled.
- **2026-12-30 — HttpOnly/Secure/SameSite Session Cookies & Session Expiry:** Added `server/models/Session.js` with a MongoDB TTL index (`expiresAt`) and 5-session-per-admin cap in `server/store.js`. `POST /api/admin/login`, `/register`, and `/reset-password` now issue `HttpOnly` + `SameSite` (`None; Secure` on HTTPS, `Lax` on local HTTP) session cookies, `POST /api/admin/logout` revokes sessions and clears the cookie, and `client/src/api.js` / `socket.js` send `credentials: 'include'` / `withCredentials: true` without storing JWTs in `localStorage`.
- **2026-12-30 — Structured JSON Logging & Request IDs:** Added `server/logger.js` (`logger` + `requestIdMiddleware`) attaching `X-Request-Id` to every request/response and emitting structured JSON logs (`timestamp`, `level`, `event`, `requestId`, `method`, `path`, `status`, `durationMs`) with recursive redaction of passwords, tokens, DB URIs, and student/admin PII.
- **2026-12-30 — Post-Deploy Health Checks & Automatic Rollback:** Added rolling 5-minute 5xx error-rate monitoring and `503` unhealthy signaling to `GET /api/health` in `server/index.js`, created `server/scripts/post-deploy-healthcheck.mjs` to monitor backend/frontend health after deploy and automatically roll back Render/Vercel on consecutive failures or `>= 10%` 5xx error rate, and added `.github/workflows/deploy-verify-rollback.yml`.
- **2026-12-30 — Integration Test Suite & Pre-Deploy Gate:** Added `server/tests/integration.test.js` (`node --test`) covering admin signup + RBAC deny-by-default (`403`), login + Argon2id + rate-limit headers, and the full Fees Queue lifecycle (concurrent token generation, `call-next`, `prev`, cancellation, and cursor pagination with `MAX_PAGE_SIZE` clamping). Wired `npm test` into `package.json` (`test`, `predeploy`, `build`), `server/package.json`, and `render.yaml` (`buildCommand`) so tests run before every deploy.
- **2026-12-30 — Batched Query & Full-Scan Elimination:** Audited `server/store.js` for N+1 and redundant queries: replaced `Token.find().sort(...)` full-collection scan in `callNextToken()` with indexed `Token.findOne({ status: 'serving' })`, parallelized `Counter.findOneAndUpdate` + active queue projection with `Promise.all`, and batched dual `Token.exists()` calls in `maybeScheduledOpen()` and `updateCounter()` into single projected `Token.find({ status: { $in: ['serving', 'waiting'] } })` queries.
- **2026-12-30 — Cursor-Based Pagination & Server Max Page Size:** Added `DEFAULT_PAGE_SIZE = 50` and `MAX_PAGE_SIZE = 100` across all list APIs in `server/store.js` and `server/routes/queueRoutes.js`. Added `GET /api/tokens` and upgraded `GET /api/deleted-history` and `GET /api/state` to return deterministic `{ createdAt, _id }` cursor pagination (`pageInfo: { limit, maxLimit, hasMore, nextCursor }`), backed by `{ createdAt: -1, _id: -1 }` indexes in `Token.js` and `DeletedHistory.js`, with `Load Older Tokens` / `Load More History` controls in `AdminDashboard.jsx`.
- **2026-12-30 — Per-User & Per-IP Rate Limiting (`429`):** Added `server/rateLimit.js` with `trust proxy` and `exposedHeaders` support in `server/index.js`, enforcing per-IP and per-user limits across `/api` (`generalApiLimiter`: 120/min IP, 180/min user), token writes (`tokenWriteLimiter`: 10/min IP, 5/min enrollment/token), strict login/register (`authLoginLimiter`: 5/15min IP & email, resetting on valid login), strict OTP/password reset (`otpLimiter`: 3/15min IP & email), and a strict `aiLimiter` preset (10/min IP & user). `AdminLogin.jsx` displays remaining login chances (`4..0` out of `5`) on wrong password and a live 1-second `429` retry countdown.
- **2026-12-30 — Argon2id Password Hashing:** Replaced `scrypt` with `argon2` (`argon2id`, 64 MiB memory, 3 iterations, parallelism 1) in `server/package.json` and `server/store.js`, removed legacy plaintext comparison fallback, and enabled automatic transparent re-hashing of legacy `scrypt$` hashes to `$argon2id$` on sign-in.
- **2026-12-30 — Server-Side Role-Based Access Control (RBAC):** Added deny-by-default RBAC in `server/rbac.js` (`none` = `[]`, `Viewer`, `Operator`, `Counter Administrator`), changed `Admin.js` default `role` to `'none'`, enforced `requirePermission(...)` (`403 Forbidden`) on every protected API endpoint in `server/routes/queueRoutes.js`, gated `admin_room` Socket.IO joins on `queue:read`, scoped `getFullState()` by `queue:read`/`history:read`, and added an Access Denied state in `AdminDashboard.jsx`.
- **2026-12-30 — Secret Key Hardening:** Removed the hardcoded `ADMIN_TOKEN_SECRET` fallback string from `server/store.js`; now reads `process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET` and falls back to an ephemeral `crypto.randomBytes(32)` secret with a startup warning if unset. Verified `client/` contains no secret keys (`VITE_API_URL` and `VITE_PUBLIC_APP_URL` are public URLs).
- **2026-12-30 — Extreme Low-Latency Sync & Optimistic UI:**
  - **Eliminated CORS Preflight & Refresh Flash:** Updated `client/src/api.js` so `GET` requests no longer send `Content-Type: application/json` (removing the `OPTIONS` preflight round-trip on `/join` and `/token`), added a `1.5s` mutation-invalidated `cachedPublicState` fast path in `server/store.js`, and hydrated non-status header metadata from `sessionStorage` in `StudentJoinQueue.jsx` so page refreshes do not flash placeholder defaults while fetching.
  - **Zero-Round-Trip Socket.IO Push Snapshots:** Added `getPublicSnapshot()` in `server/store.js` and `snapshotProvider` in `server/realtime.js` so `queue:updated` events carry `{ serverTime, collegeName, counter, etaMeta, tokens }` directly over the open WebSocket. `StudentJoinQueue.jsx` and `StudentDigitalToken.jsx` apply live state directly from the WebSocket frame without firing a follow-up `GET /api/state` request (fetching only when a student's own token transitions to a terminal `completed`/`cancelled` state).
  - **Optimistic Admin UI with Rollback:** Updated `handleOpenCounter`, `handleCloseCounter`, `handlePauseToggle`, `handleConfirmPause`, `handleCallNext`, `handlePrevToken`, and `handleToggleAutoAdvance` in `client/src/pages/AdminDashboard.jsx` for immediate local state feedback with automatic rollback and error toast if the server rejects an action.
  - **Hosting & Network Notes:** Render Free Web Services sleep after 15 minutes of inactivity (causing multi-second cold starts on the first wake-up request); for consistent sub-200ms API/WebSocket latency, host the Render Web Service and MongoDB Atlas cluster in the same geographic region (e.g., Mumbai/Singapore) on an always-on instance tier.
- **2026-12-30 — Complete Performance & Real-Time Synchronization Optimization:**
  - **MongoDB Indexes & Pooling:** Added compound indexes `{ status: 1, createdAt: 1, id: 1 }` and `{ createdAt: 1, id: 1 }` in `server/models/Token.js`, `{ createdAt: -1 }` in `DeletedHistory.js` and `QueueTransition.js`, and configured `maxPoolSize: 20` / `minPoolSize: 2` / `serverSelectionTimeoutMS: 5000` in `server/index.js`.
  - **Backend Query & API Scoping:** Cached `seededConfirmed` in `ensureSeeded()` (eliminating 3 `countDocuments()` queries per request), throttled redundant scheduler runs inside `getFullState()`, added `?scope=public|token|admin` and `historyLimit` / `/api/deleted-history?limit=` pagination so `/join` and `/token` never download `deletedHistory` or unrelated historical tokens.
  - **Socket.IO Real-Time Sync:** Separated `admin_room` and `public_queue` in `server/realtime.js` to eliminate duplicate `queue:updated` broadcasts per action, added `pingInterval: 25000` / `pingTimeout: 20000`, added automatic reconnect resynchronization + dynamic `auth` callback in `client/src/socket.js`, and relaxed fallback polling to `15–20s` when WebSocket is connected (`4–5s` when disconnected).
  - **Frontend Bundle & Render Optimization:** Added in-flight `GET /api/state` request coalescing in `client/src/api.js`, route-level `React.lazy` + `Suspense` in `client/src/App.jsx`, lazy-loaded `QrGeneratorPage` and dynamic `import('../utils/deletedHistoryPdf.js')` (keeping `jspdf` out of initial load), and `useMemo` for queue filtering and metrics.
- **2026-12-30 — QR Format Info & URL Fallback Fix:** Fixed MSB-first 15-bit format-info bit placement and dark-module preservation in `client/src/utils/qrCode.js` so generated QR codes decode reliably on all mobile cameras, and ignored placeholder hostnames in `client/src/components/QrGeneratorPage.jsx` so live Vercel deployments automatically use `window.location.origin`.
- **2026-12-30 — Token Sequence Auto-Sync & Legacy Index Cleanup:** Updated `ensureSeeded()` and `createToken()` in `server/store.js` to automatically drop any stale `tokenId_1` unique index on `tokens` and sync `Counter.nextNum` past the highest existing `F-XXX` token number on `11000` duplicate `id` errors.
- **2026-12-30 — Premium A4 QR Standee & Poster Design:** Upgraded `client/src/components/QrGeneratorPage.jsx` and `@media print` rules in `client/src/index.css` with a framed institutional QR preview and single-page A4 print layout displaying the dynamic **College Name**, **Counter Number**, and **Building Name** (`counter.location`).
- **2026-12-30 — QA Studio Removed:** Removed `dev:qa` script from `package.json` and retired QA Studio references from documentation.
- **2026-12-30 — Admin Sidebar QR Generator:** Added `QR Generator` to the bottom of the Admin Sidebar (`QrGeneratorPage.jsx` + pure-ESM ISO/IEC 18004 encoder `qrCode.js`), supporting high-res PNG/SVG downloads, copyable `/join` link, A4 print-ready poster (`@media print`), and `VITE_PUBLIC_APP_URL` / non-localhost validation.
- **2026-12-30 — Project Folder Renamed:** Renamed root project directory from `sqmsnew` to `Smartcampus - queue management system`.
- **2026-12-30 — Vercel & Render Deployment Setup:** Added `VITE_API_URL` support in `client/src/api.js` and `client/src/socket.js`, SPA rewrites in `client/vercel.json`, `CLIENT_ORIGIN` CORS configuration and `/` health fallback in `server/index.js`, backend-focused `render.yaml`, and `.env.example` templates.
- **2026-12-29 — Typography Upgrade:** Upgraded UI typography to `Manrope` (headings) and `Inter` with `tabular-nums` (body text, labels, and KPI statistics) in `client/index.html`, `client/tailwind.config.js`, and `client/src/index.css`.
- **2026-12-29 — Sidebar Cleanup:** Removed the temporary in-dashboard System Testing panel and `/api/qa` routes while keeping the standalone `qa-studio/` and `testing/` suite intact.
- **2026-12-29 — Queue Timing, Previous/Next, Socket.IO & Manual Start:**
  - Implemented `QueueTransition` audit history and `transitionEpoch` concurrency guard in `server/store.js`.
  - Fixed `prevToken()` to restore the previous completed token to `serving` without dropping countdowns to zero.
  - Added automatic first-token promotion to `serving` when generated on an empty active queue.
  - Added dynamic late-start delay (`WAITING FOR ADMIN START` / `COUNTER DELAYED BY X MINUTES`) and `scheduleOffsetMs` tracking for early/late manual starts.
  - Integrated scoped `socket.io` + `socket.io-client` real-time synchronization across admin and student views.
  - Replaced Automatic/Manual rolling-average ETA mode with the single **Average Service Time Per Student** setting (`avgServiceSeconds`).
  - Redesigned `/join` (`StudentJoinQueue.jsx`) with a compact non-scrollable mobile card and dynamic `COUNTER SCHEDULED TO OPEN` notice.
- **2026-12-28 — Scheduling & Automatic Open/Close:** Fixed `Asia/Kolkata` schedule enforcement (`maybeScheduledOpen` + `lastAutoClosedDate`), `autoStart` defaults, and `adminClosed` handling across `paused` → `closed` transitions.
