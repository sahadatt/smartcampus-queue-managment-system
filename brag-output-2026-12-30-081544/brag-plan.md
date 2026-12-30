# Brag Plan: SmartCampus Queue Management System (60s Real Product Demo)

## What is this app?
SmartCampus Queue Management System (SQMS) is a full-stack MERN queue management and live digital token platform for college service counters, built with React, Node.js, Express, Socket.IO, and MongoDB.

## Extracted Implementation Details (Verified from Source)
- **Routes (`client/src/App.jsx`):** `/`, `/join` (`StudentJoinQueue`), `/token` (`StudentDigitalToken`), `/admin/login` (`AdminLogin`), `/admin/dashboard` (`AdminDashboard`), `/admin/profile` (`AdminProfile`).
- **Student Form (`StudentJoinQueue.jsx`):** Heading `Join Fees Queue`; fields `Student Name`, `Enrollment Number`, `Mobile Number`, `Department`, `Academic Year`, `Purpose of Visit`; submit button `Get Token`.
- **Digital Token (`StudentDigitalToken.jsx` + `TokenPassCard.jsx`):** Displays token number, status (`Token in Queue` / `It's Your Turn!`), `Now Serving`, `Ahead`, `Est. Wait` (updated every `1000ms` via `setInterval` using `computeEstSeconds` and `serverOffset`).
- **Admin Login (`AdminLogin.jsx`):** Heading `Admin Sign In`; fields `Email or Username`, `Password`; button `Sign In`.
- **Admin Dashboard (`AdminDashboard.jsx`):** `Live Counter Status` section with `Next in ...` timer, `Previous Token`, `Call Next`, `Pause Counter` / `Resume`, `Open Counter` / `Close Counter`, `Reset Queue`, and `Queue Management` table.
- **Socket.IO (`client/src/socket.js` & `server/realtime.js`):** Clients connect to `public_queue`, `admin_room`, or `token:<tokenUid>`. Server emits `queue:updated` with `{ event, serverTime, snapshot }` so student and admin views update without manual refreshing.

## Format & Duration
- Landscape: `1920x1080` @ `30fps`
- Duration: `60.0s`
- Real screen captures: `assets/video/student-flow.mp4` (`430x900` mobile viewport) and `assets/video/admin-flow.mp4` (`1920x1080` desktop viewport).

## Voiceover Script (`af_heart` via Kokoro)
1. **00:00–00:05 (`vo-1.wav`, 4.85s):** "Meet SmartCampus Queue Management System, a digital queue experience for campus service counters."
2. **00:05–00:17 (`vo-2.wav`, 10.37s):** "Students begin on the Join Queue page, enter their required details, choose their service, and submit the form. SmartCampus then creates their digital queue token."
3. **00:17–00:31 (`vo-3.wav`, 13.27s):** "The Digital Token screen displays the student's token, queue position, and estimated waiting time. Its countdown updates every second, while Socket.IO delivers verified queue updates to connected screens."
4. **00:31–00:38 (`vo-4.wav`, 5.87s):** "Administrators securely access the operational dashboard through the dedicated Admin Login page."
5. **00:38–00:55 (`vo-5.wav`, 16.29s):** "From Admin Dashboard, administrators monitor Live Counter Status and manage the queue using Previous Token, Call Next, and counter controls. Confirmed actions emit a queue updated event over Socket.IO, updating affected student screens without manual refreshing."
6. **00:55–01:00 (`vo-6.wav`, 4.90s):** "SmartCampus connects students and administrators through one coordinated queue management experience."

## Audio Direction
- Voiceover at `1.0` volume across tracks 3–8.
- Background music (`happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`) on track 10 at `0.12` volume with `0.8s` fade-in and `1.5s` fade-out.
