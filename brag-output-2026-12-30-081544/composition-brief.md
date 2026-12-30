# Hyperframes Composition Brief: SmartCampus SQMS (60s Real Product Demo)

## Objective
Assemble an exact 60-second narrated product demonstration using real Playwright screen recordings of the running SmartCampus application (`StudentJoinQueue`, `StudentDigitalToken`, `AdminLogin`, `AdminDashboard`).

## Output
- Composition directory: `brag-output-2026-12-30-081544/composition/`
- Rendered video: `brag-output-2026-12-30-081544/brag.mp4`
- Format: landscape — 1920x1080 (30fps)
- Duration: 60s

## Source Media
- `assets/video/student-flow.mp4` (430×900 mobile capture of `/` and `/token`)
- `assets/video/admin-flow.mp4` (1920×1080 desktop capture of `/admin/login` and `/admin/dashboard`)
- `assets/vo-1.wav` .. `assets/vo-6.wav` (Kokoro `af_heart` narration)
- `assets/music/happy-beats-business-moves-vol-1-by-ende-dot-app.mp3` (ducked at `0.12` volume)

## Timeline
1. **00:00–00:05 (5s):** Real `StudentJoinQueue` mobile capture + clean title overlay.
2. **00:05–00:17 (12s):** Real `StudentJoinQueue` form entry (`Aarav Mehta`, `EN24CS042`, `Semester Tuition Fee`, `Get Token`).
3. **00:17–00:31 (14s):** Real `StudentDigitalToken` (`/token`) with live 1-second countdown and Socket.IO `queue:updated` explanation.
4. **00:31–00:38 (7s):** Real `AdminLogin` (`/admin/login`) entering credentials (password masked) and signing in.
5. **00:38–00:55 (17s):** Real `AdminDashboard` (`/admin/dashboard`) showing `Live Counter Status`, `Next in ...` timer, `Previous Token`, and `Call Next` live actions.
6. **00:55–01:00 (5s):** Real `AdminDashboard` closing shot with subtle lower-third: "SmartCampus Queue Management System — Smarter Queues. Better Campus Experience."
