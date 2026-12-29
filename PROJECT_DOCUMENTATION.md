# SmartCampus Queue Management System (SQMS) — Project Documentation

## 1. Project Overview

**SmartCampus Queue Management System (SQMS)** is a full-stack MERN (`MongoDB`, `Express`, `React`, `Node.js`) web application designed to digitize and streamline campus student service and fee counter queues.

- **Student Portal (`/`, `/join`, `/token`)**: Mobile-first interface where students join the live queue, receive a sequential digital token (`F-001`, `F-002`, ...), monitor real-time queue progress (`Now Serving`, `Ahead`, `Est. Wait`), and cancel their token if needed.
- **Admin Console (`/admin/login`, `/admin/dashboard`, `/admin/profile`)**: Desktop-friendly SaaS dashboard with real-time queue controls (`Previous Token`, `Call Next`, `Issue Walk-in Token`, `Pause/Resume Session`, `Auto Calling` toggle, `Open/Close Counter` toggle, `Reset Queue`), token search & status filtering, inline token editing/deletion, A4 Portrait PDF export of deleted history, dark/light mode, and persistent college/counter/admin settings.

---

## 2. Technology Stack

### Root Monorepo
| Tool | Version | Purpose |
| --- | --- | --- |
| Node.js | ESM (`"type": "module"`) | Runtime for backend & build tooling |
| `concurrently` | `^9.1.0` | Runs backend and frontend dev servers together |

### Backend (`server/`)
| Package | Version | Purpose |
| --- | --- | --- |
| `express` | `^4.21.2` | HTTP API server & static production SPA serving |
| `mongoose` | `^8.9.5` | MongoDB ODM, schemas, and persistence |
| `cors` | `^2.8.5` | Cross-origin resource sharing |
| `dotenv` | `^16.4.7` | Loads environment variables from `../.env` |
| `crypto` (built-in) | Node built-in | HMAC-SHA256 admin session tokens & SHA-256 reset codes |

### Frontend (`client/`)
| Package | Version | Purpose |
| --- | --- | --- |
| `react` / `react-dom` | `^18.3.1` | Component UI library |
| `react-router-dom` | `^6.30.0` | Client-side routing |
| `tailwindcss` | `^3.4.17` | Utility-first styling (`darkMode: 'class'`) |
| `@tailwindcss/forms` | `^0.5.9` | Form element styling |
| `vite` / `@vitejs/plugin-react` | `^6.0.7` / `^4.3.4` | Dev server (port `5173`, `/api` proxy) & production bundler |
| `jspdf` | `^4.2.1` | Client-side PDF generation |
| `jspdf-autotable` | `^5.0.9` | Structured table rendering in Deleted History PDFs |

---

## 3. Complete Project Structure

```text
sqmsnew/
├── .env                          # Local environment variables (ignored by git)
├── .env.example                  # Sample environment variable template
├── .gitignore
├── package.json                  # Root orchestration scripts (dev, build, start)
├── render.yaml                   # Render Web Service deployment configuration
├── PROJECT_DOCUMENTATION.md      # Project documentation
├── client/
│   ├── index.html                # HTML shell (Material Symbols & fonts)
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js        # Custom color tokens, typography, and dark mode
│   ├── vite.config.js            # Vite config + /api -> http://localhost:5000 proxy
│   ├── public/
│   │   └── admin-avatar.png
│   └── src/
│       ├── App.jsx               # Route definitions
│       ├── api.js                # Fetch wrapper, auth storage, BroadcastChannel sync
│       ├── index.css             # Tailwind base, custom animations, dot background
│       ├── main.jsx              # React root mount
│       ├── theme.js              # Theme & Light/Dark mode localStorage helpers
│       ├── components/
│       │   ├── AdminAccountModals.jsx  # Edit Profile, Settings, Logout Confirm modals
│       │   ├── AnimatedModal.jsx       # Reusable open/close animated modal wrapper
│       │   └── TokenPassCard.jsx       # Student digital pass & wait-time helpers
│       ├── pages/
│       │   ├── AdminDashboard.jsx      # Main admin console & queue controls
│       │   ├── AdminLogin.jsx          # Admin sign-in & registration page
│       │   ├── AdminProfile.jsx        # Standalone admin & counter settings page
│       │   ├── PortalHub.jsx           # Legacy portal hub component (unrouted)
│       │   ├── StudentDigitalToken.jsx # Student live token pass view
│       │   └── StudentJoinQueue.jsx    # Student queue registration form
│       └── utils/
│           └── deletedHistoryPdf.js    # A4 Portrait PDF report generator
└── server/
    ├── index.js                  # Express app, MongoDB connection, static SPA, auto-advance loop
    ├── package.json
    ├── store.js                  # Data access layer (MongoDB + in-memory fallback) & business logic
    ├── models/
    │   ├── Admin.js              # Mongoose schema for admin credentials & profile
    │   ├── Counter.js            # Mongoose schema for counter & college configuration
    │   ├── DeletedHistory.js     # Mongoose schema for deleted/cancelled token audit trail
    │   └── Token.js              # Mongoose schema for queue tokens
    └── routes/
        └── queueRoutes.js        # Express REST API router mounted at /api
```

---

## 4. Database Schemas (`server/models/`)

The system uses four Mongoose models. When MongoDB is unreachable at startup, `server/store.js` automatically falls back to an in-memory store with identical structure.

### 4.1 `Counter` (`server/models/Counter.js`)
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `key` | `String` | `'default'` (unique) | Singleton counter record identifier |
| `number` | `String` | `'01'` | Counter number |
| `name` | `String` | `'Main Counter'` | Counter display name |
| `collegeName` | `String` | `'Enter College Name'` | Institution name |
| `department` | `String` | `''` | Counter department |
| `location` | `String` | `'Main Building'` | Building/block location |
| `hours` | `String` | `'Not Configured'` | Formatted operating hours string |
| `openTime` | `String` | `''` | 24h opening time (`HH:MM`) |
| `closeTime` | `String` | `''` | 24h closing time (`HH:MM`) |
| `status` | `String` | `'closed'` | Enum: `'active'`, `'paused'`, `'closed'` |
| `pauseReason` | `String` | `''` | Reason shown while paused |
| `nextNum` | `Number` | `1` | Next sequential token integer |
| `avgWaitSeconds` | `Number` | `0` | Estimated service time per token in seconds (`0` = Not Configured) |
| `autoAdvance` | `Boolean` | `true` | Auto-Calling timer toggle |
| `servingStartedAt` | `Number` | `0` | Timestamp (ms) when current token began serving |
| `pausedElapsedMs` | `Number` | `0` | Accumulated elapsed ms preserved across pauses |
| `timestamps` | `Date` | Auto | `createdAt`, `updatedAt` |

### 4.2 `Token` (`server/models/Token.js`)
| Field | Type | Default / Rules | Description |
| --- | --- | --- | --- |
| `id` | `String` | Required, unique | Sequential ID (`F-001`, `F-002`, ...) |
| `name` | `String` | Required | Student full name |
| `enrollment` | `String` | Required | Uppercase enrollment number |
| `mobile` | `String` | `''` | 10-digit mobile number |
| `dept` | `String` | `'MCA'` (runtime default `'Walk-in'` if omitted) | Student department |
| `year` | `String` | `'First Year'` | Academic year (`First Year` – `Fifth Year`) |
| `purpose` | `String` | Required | Purpose of visit |
| `status` | `String` | `'waiting'` | Enum: `'waiting'`, `'serving'`, `'completed'`, `'cancelled'` |
| `time` | `String` | Required | Formatted generation time |
| `generatedAt` | `Date` | `Date.now` | Exact creation timestamp |
| `timestamps` | `Date` | Auto | `createdAt`, `updatedAt` |

### 4.3 `DeletedHistory` (`server/models/DeletedHistory.js`)
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `String` | Required | Original token ID |
| `name` | `String` | Required | Student name |
| `mobile` | `String` | `''` | Student mobile number |
| `enrollment` | `String` | `''` | Enrollment number |
| `dept` | `String` | `''` | Department |
| `year` | `String` | `''` | Academic year |
| `purpose` | `String` | `''` | Purpose of visit |
| `generatedTime` | `String` | `''` | Original token generation time label |
| `generatedAt` | `Date` | `null` | Original `generatedAt` timestamp |
| `deletedAt` | `Date` | `Date.now` | Deletion/cancellation timestamp |
| `statusAtDeletion` | `String` | `'unknown'` | Enum: `'waiting'`, `'serving'`, `'completed'`, `'cancelled'`, `'unknown'` |
| `reason` | `String` | `'Deleted by admin'` | `'Cancelled by student'`, `'Deleted by admin'`, or `'Queue reset by admin'` |
| `time` | `String` | Required | Formatted deletion/cancellation time |
| `timestamps` | `Date` | Auto | `createdAt`, `updatedAt` |

### 4.4 `Admin` (`server/models/Admin.js`)
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `key` | `String` | `'default'` (unique) | Admin account key |
| `name` | `String` | `'Administrator'` | Full name |
| `email` | `String` | `'admin@smartcampus.edu'` | Registered email (lowercase) |
| `phone` | `String` | `''` | Phone number |
| `department` | `String` | `''` | Assigned department |
| `role` | `String` | `'Counter Administrator'` | Role title |
| `avatar` | `String` | `''` | Base64 data URL or image path |
| `password` | `String` | `'SmartCampus@2026'` | Admin password |
| `resetCodeHash` | `String` | `''` | SHA-256 hash of 6-digit password reset code |
| `resetCodeExpiresAt` | `Number` | `0` | Reset code expiration timestamp (10 minutes TTL) |
| `timestamps` | `Date` | Auto | `createdAt`, `updatedAt` |

---

## 5. REST API Endpoints (`server/routes/queueRoutes.js` & `server/index.js`)

All queue and admin routes are mounted under `/api`.

| Method | Endpoint | Purpose | Request Body / Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Health & DB status check | — |
| `GET` | `/api/state` | Returns `dbConnected`, `serverTime`, `collegeName`, `counter`, sanitized `admin`, `tokens`, and `deletedHistory` | — |
| `GET` | `/api/deleted-history` | Returns `collegeName`, `counter`, and `deletedHistory` for PDF export | — |
| `POST` | `/api/tokens` | Issues a new token (`F-XXX`) if counter is `active` | `{ name, enrollment, mobile?, dept?, year?, purpose }` |
| `PATCH` | `/api/tokens/:id` | Updates an existing token's fields/status | `{ name?, enrollment?, mobile?, dept?, year?, purpose?, status? }` |
| `POST` | `/api/tokens/:id/cancel` | Marks token `cancelled` and archives snapshot (including `statusAtDeletion`) into `DeletedHistory` | — |
| `DELETE` | `/api/tokens/:id` | Deletes token from `Token` and archives snapshot into `DeletedHistory` | — |
| `POST` | `/api/queue/call-next` | Marks current `serving` token `completed`, promotes first `waiting` token to `serving`, resets serving timer | — |
| `POST` | `/api/queue/prev` | Reverts current `serving` token to `waiting` and restores last `completed` token to `serving` | — |
| `POST` | `/api/queue/reset` | Archives all active tokens to `DeletedHistory`, clears `Token`, resets `nextNum` to `1` | — |
| `PATCH` | `/api/counter` | Updates counter `status`, `pauseReason`, `autoAdvance`, or other counter fields with elapsed-time tracking | `{ status?, pauseReason?, autoAdvance?, ... }` |
| `POST` | `/api/admin/login` | Signs in or registers/updates the admin account; returns admin object + HMAC session `token` | `{ email, password, isRegister?, name?, department? }` |
| `PATCH` | `/api/admin/profile` | Updates admin profile, password, avatar, and/or counter settings | `Authorization: Bearer <token>` or `authPassword`; `{ admin?, counter?, authPassword? }` |
| `POST` | `/api/admin/forgot-password` | Generates a 10-minute 6-digit reset code for the registered admin email | `{ email }` |
| `POST` | `/api/admin/reset-password` | Verifies the 6-digit code and updates password; returns fresh session token | `{ email, code, newPassword }` |

---

## 6. Authentication & Security

- **Session Tokens (`server/store.js`)**: Signed with HMAC-SHA256 (`ADMIN_TOKEN_SECRET` env var, defaulting to `'smartcampus_sqms_admin_secret_2026'`) over base64url JSON `{ email, exp }` with a **7-day TTL** (`7 * 24 * 60 * 60 * 1000` ms).
- **Client Token Storage (`client/src/api.js`)**: Stored in `localStorage` under `smartcampus_admin_token` and attached automatically as `Authorization: Bearer <token>`.
- **Route Guarding (`AdminDashboard.jsx`)**: Checks `getAdminToken()` on mount; redirects unauthenticated visitors to `/admin/login`.
- **Sensitive Updates (`updateAdminProfile`)**: Requires either a valid Bearer token matching the stored admin email or the current `authPassword`. Changing the password inside Edit Profile verifies `currentPassword` first.
- **Password Reset**: Generates a 6-digit code via `crypto.randomInt(100000, 999999)`, stores its SHA-256 hash (`resetCodeHash`) with a 10-minute expiry (`resetCodeExpiresAt`), and returns a masked email and verification code for confirmation.

---

## 7. Frontend Routes, Pages & Components

### 7.1 Routes (`client/src/App.jsx`)
| Path | Component | Purpose |
| --- | --- | --- |
| `/` | `StudentJoinQueue` | Direct entry link for students/users to join the queue |
| `/join` | `StudentJoinQueue` | Alias for the student queue registration form |
| `/token` | `StudentDigitalToken` | Live student digital token pass |
| `/admin/login` | `AdminLogin` | Direct entry link for admin sign-in and registration |
| `/admin/dashboard` | `AdminDashboard` | Live counter & queue management console |
| `/admin/profile` | `AdminProfile` | Standalone admin profile & counter settings page |
| `*` | `Navigate to "/"` | Catch-all redirect to `/` |

### 7.2 Pages
- **`StudentJoinQueue.jsx`**:
  - Displays college name (`College details not configured` when unset), counter operating hours (`Operating hours not set` when unset), and live counter status badge (`Counter Active`, `Paused`, or `Counter Closed`).
  - Disables submission when counter status is not `'active'`.
  - Validates Name (`^[A-Za-z\s]{3,}$`), Enrollment (`^[A-Za-z0-9]{4,20}$`), Mobile (`^[0-9]{10}$`), Department (`Computer Application`, `Computer Engineering`, `Information Technology`, `Mechanical Engineering`, `Civil Engineering`, `Electrical Engineering`, `Management & Commerce`), Academic Year (`First Year` – `Fifth Year`), and Purpose of Visit.
- **`StudentDigitalToken.jsx`**:
  - Reads the student's token ID from `localStorage` (`smartcampus_my_token_id`) or falls back to the latest token.
  - Renders `TokenPassCard` and a `Cancel Token` button (for `waiting` tokens) backed by an `AnimatedModal` confirmation dialog.
- **`AdminLogin.jsx`**:
  - Supports **Sign In** and **Register Counter Admin** modes, password visibility toggle, and forgot-password notice.
  - Starts with empty `email` (`placeholder="Enter your email"`) and `password` (`placeholder="Enter your password"`) fields.
- **`AdminDashboard.jsx`**:
  - **Expandable Left Sidebar**: Collapses to icon-only (`68px`) and smoothly expands on hover (`232px`) while shifting main content (`lg:pl-[68px] lg:peer-hover/sidebar:pl-[232px]`). Contains:
    - `Queue Console` (active view)
    - `New Token` (opens Issue Walk-in Token modal)
    - `Deleted History` (red accent; filters table to deleted/cancelled records)
    - `Pause Session` / `Resume Session` (dynamic amber/green button)
    - `Auto Calling` toggle switch
    - `Counter` toggle switch (`OPEN` green / `CLOSED` red; closing opens confirmation dialog)
    - `Reset Queue` (bottom-pinned red action with confirmation dialog)
  - **Header**: Displays `Counter <number> — <name>`, `department • location • hours`, blinking green `Active Counter` (or `Paused` / `Closed Counter`) pill, Light/Dark mode toggle icon, and `AdminProfileMenu` avatar dropdown (`Edit Profile`, `Settings`, `Sign Out`).
  - **KPI Strip (`KpiOverviewStrip`)**: 4 clickable filter cells (`Total Tokens`, `Completed Tokens`, `In Progress`, `Waiting`) with animated top-edge highlight bar.
  - **Live Counter Status**: `Previous Token` and `Call Next` buttons (disabled with subtle shake + warning note when counter is paused/closed; keyboard shortcuts `ArrowRight`/`Enter` and `ArrowLeft`), SVG circular progress ring, active student name, and 6 detail plates (`Enrollment`, `Mobile`, `Department`, `Academic Year`, `Purpose`, `Time`).
  - **Queue Management Table**: Real-time search (`Ctrl+K` shortcut), status filter dropdown (`All Statuses`, `In Progress`, `Waiting`, `Serving`, `Completed`, `Cancelled`, `Deleted History`), `Generated At` time-only column, single `⋮` `TokenRowActionsMenu` (`Preview`, `Edit`, `Delete`), and single header **PDF Download** icon (with `"Download PDF"` tooltip) when viewing `Deleted History`.
- **`AdminProfile.jsx`**:
  - Dedicated settings page for editing admin account details, avatar upload/removal, college/counter configuration, and wait-time settings.

### 7.3 Reusable Components & Utilities
- **`AnimatedModal.jsx`**: Reusable dialog wrapper implementing `300ms ease-out` fade-in + `scale-95 -> scale-100` + `translate-y-2 -> translate-y-0` on open, `240ms ease-in` reverse animation on close with `250ms` delayed DOM unmount, backdrop click close, `Escape` key close, and `document.body.style.overflow = 'hidden'` scroll lock.
- **`AdminAccountModals.jsx`**: Houses `AdminAvatar`, `AdminEditProfileModal` (profile photo upload/remove, name, email, change password, inline forgot/reset password flow), `CounterSettingsModal` (college name, counter location, department, name, number, opening/closing times, minutes/seconds wait time), and `LogoutConfirmModal`.
- **`TokenPassCard.jsx`**: Shared mobile pass card used by both `StudentDigitalToken` and Admin `Preview Token`. Includes `computeQueueMetrics`, `computeEstSeconds`, `formatEstWait`, and `formatGeneratedAt`.
- **`deletedHistoryPdf.js`**: Uses `jsPDF` + `jspdf-autotable` to open an **A4 Portrait** (`fit page`) PDF report titled **SmartCampus – Deleted History Report** containing all deleted records, color-coded `Status at Deletion` badges, and page numbers (`Page X of Y`).

---

## 8. Real-Time Updates & Queue Business Logic

- **Multi-Tab & Live Polling**:
  - `AdminDashboard`, `StudentJoinQueue`, and `StudentDigitalToken` poll `/api/state` every `3000ms` (`3s`), listen on `BroadcastChannel('smartcampus_queue_v1')` for immediate cross-tab updates after mutations, and sync `serverOffset = data.serverTime - Date.now()` for accurate countdowns.
  - When `StudentDigitalToken` or `AdminDashboard` has an active serving countdown (`autoAdvance === true` and `avgWaitSeconds > 0`), a `1000ms` local interval ticks the countdown display smoothly.
- **Auto-Calling (`maybeAutoAdvance` in `server/store.js`)**:
  - Runs on a `1000ms` server interval (and before `getFullState()`).
  - Advances automatically via `callNextToken()` when `counter.status === 'active'`, `counter.autoAdvance !== false`, `counter.avgWaitSeconds > 0`, a token is currently `'serving'`, and `pausedElapsedMs + (Date.now() - servingStartedAt) >= avgWaitSeconds * 1000`.
- **Pause / Resume Elapsed Time (`buildCounterTimingPatch`)**:
  - Pausing or closing accumulates elapsed milliseconds into `pausedElapsedMs`.
  - Resuming/reopening sets `servingStartedAt = Date.now()` so the countdown continues from where it paused.
- **Clean Initial State & Persistence**:
  - Fresh installs initialize with `Counter 01 — Main Counter`, `Enter College Name`, `Main Building`, `hours: 'Not Configured'`, `avgWaitSeconds: 0`, `status: 'closed'`, and empty `tokens` / `deletedHistory` arrays.
  - Once configured by an admin, settings persist in MongoDB across refreshes; deleted sample records are never recreated.

---

## 9. Environment Variables & Configuration

Configured in `.env` at the repository root (see `.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `5000` | Express server listening port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/smartcampus_sqms` | MongoDB connection string |
| `ADMIN_TOKEN_SECRET` | `smartcampus_sqms_admin_secret_2026` | HMAC secret for admin Bearer tokens (set a strong secret in production) |
| `NODE_ENV` | `development` | Set to `production` in deployment (`render.yaml`) |

---

## 10. Installation & Running Locally

### Prerequisites
- **Node.js** (v18+ recommended; verified with Node v26) and **npm**
- **MongoDB** (local instance or MongoDB Atlas URI; optional for quick testing since the server falls back to in-memory mode if MongoDB is unreachable)

### Steps
1. **Clone / open the repository** and create `.env` in the root directory:
   ```env
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/smartcampus_sqms
   ```
2. **Install all dependencies** (root, server, and client):
   ```bash
   npm run install:all
   ```
3. **Run in development mode** (starts Express backend on port `5000` with `--watch` and Vite frontend on port `5173`):
   ```bash
   npm run dev
   ```
   - Student / User Queue: `http://localhost:5173/`
   - Admin Login: `http://localhost:5173/admin/login`
4. **Build and run in production mode**:
   ```bash
   npm run build
   npm start
   ```
   Express serves the built `client/dist` SPA and `/api` routes on `http://localhost:5000`.

---

## 11. User Workflows

### 11.1 Student / User Workflow
1. Open `http://localhost:5173/` (or `/join`).
2. Check the live counter badge (`Counter Active`, `Paused`, or `Counter Closed`).
3. Fill in Full Name, Enrollment Number, 10-digit Mobile Number, Department, Academic Year, and Purpose of Visit, then click **Get Token**.
4. Redirects automatically to `/token`, displaying token ID (`F-001`, ...), `Now Serving`, `Ahead` count, `Est. Wait`, `Token Generated At`, and `Counter Location`.
5. If waiting, the student can click **Cancel Token** and confirm in the modal; the token is marked `cancelled` and recorded in `DeletedHistory`.

### 11.2 Admin Workflow
1. Open `http://localhost:5173/admin/login` and sign in (or switch to **Register account** to create/update counter admin credentials).
2. On `/admin/dashboard`:
   - Open **Profile → Settings** to configure College Name, Counter Name/Number/Location, Operating Hours, and Estimated Wait Time per Token.
   - Toggle **Counter** to **OPEN** in the left sidebar.
   - Issue walk-in tokens via **New Token**, or manage online student tokens as they arrive.
   - Use **Call Next** (or `ArrowRight` / `Enter`) and **Previous Token** (or `ArrowLeft`) to control the active token, or enable **Auto Calling**.
   - Use **Pause Session** to temporarily pause with a reason (`Lunch Break`, `Staff Meeting`, `Counter Busy`), or **Reset Queue** to archive active tokens and reset numbering to `F-001`.
   - Filter to **Deleted History** and click the header **PDF** icon to open/download the A4 Portrait **Deleted History Report**.

---

## 12. Troubleshooting

- **`vite: not found` during build**: Ensure client devDependencies are installed using `npm run install:all` (which runs `npm --prefix client install --include=dev`).
- **`MongoDB not reachable, using in-memory fallback store` warning**: Verify MongoDB is running or check `MONGO_URI` in `.env`. In-memory mode works for testing, but data resets when the server restarts.
- **Next / Previous buttons disabled on Dashboard**: The counter is `CLOSED` or `PAUSED`. Toggle **Counter** to `OPEN` or click **Resume Session** in the sidebar.
- **Settings save prompts for password (`401`)**: Your Bearer session may be missing or expired; enter your admin password in the authorization prompt or sign in again at `/admin/login`.
- **PDF report doesn't open**: Allow popups for the site in your browser, as `downloadDeletedHistoryPdf` opens the generated PDF blob in a new tab.

---

## 13. Future Improvement Possibilities

- **Multi-Counter Support**: Extend `Counter` from a single `'default'` key to multiple independent counters/departments with per-counter admin assignments.
- **Password Hashing**: Hash stored admin passwords using `bcrypt` or `scrypt` instead of plaintext comparison.
- **WebSockets / Server-Sent Events (SSE)**: Replace `3s` HTTP polling with push-based updates for instant queue state delivery at higher concurrency.
- **Email / SMS Notifications**: Integrate SMTP or SMS gateways to deliver password reset codes and "Your turn is next" alerts to students.
- **Analytics & Audit Logs**: Add daily/weekly wait-time and throughput charts using historical token completion timestamps.
