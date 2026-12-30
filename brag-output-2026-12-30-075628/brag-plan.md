# Brag Plan: SmartCampus Queue Management System (SQMS) — 60s Narrated Walkthrough

## What is this app?
A full-stack MERN queue management and live digital token system for college fee counters, featuring QR check-in, real-time Socket.IO synchronization, and an Admin Live Counter Status dashboard with dynamic countdown timers.

## The angle
A crisp, energetic 60-second narrated product walkthrough that takes viewers from the campus fee-line problem straight through the student QR check-in, live `F-003` digital token pass, the Admin Live Counter Status dashboard (`Next in 3m 59s`, `Previous Token`, `Call Next`), and the full-stack architecture.

## Hook (first 2-3 seconds)
Title reveal: **"Tired of standing in long college fee lines?"** contrasted with scanning a QR code on a smartphone.

## Key moments (the middle)
- **Student Join & Live Digital Token (0:10–0:25):** `StudentJoinQueue` form (`Aarav Mehta`, `EN24CS042`) → instant token `F-003` on `StudentDigitalToken` updating live over Socket.IO.
- **Admin Live Counter Status & Timer (0:25–0:45):** `/admin` Live Counter Status panel spotlighting the live countdown timer (`Next in 3m 59s`), student details, and one-click `Previous Token` and `Call Next` controls.
- **Tech Stack (0:45–0:55):** Animated stack badges for `React`, `Node.js`, `Express`, `Socket.io`, and `MongoDB`.

## Outro / punchline
SmartCampus logo lockup and end card: **"SmartCampus — Skip the line, keep your time."**

## User flow worth showing
1. **Entry:** Student scans the counter QR code and submits `StudentJoinQueue` (`/join`).
2. **Result 1:** Student receives live digital token `F-003` on `StudentDigitalToken` (`/token`).
3. **Key Action & Result 2:** Staff manage the queue from `/admin` Live Counter Status (`Next in 3m 59s`, `Previous Token`, `Call Next`), syncing the student's token in real time.

## Tone
- Preset: `app-store`
- Creative direction: crisp, energetic 60-second narrated product walkthrough with friendly AI voiceover and subtle upbeat background music ducked under narration.
- Interpretation: Clean institutional `#F8F9FF` and `#0F295C` palette, `Manrope` + `Inter` (`tabular-nums`), clear UI spotlights synced to each narration segment.

## Format: landscape — 1920x1080 (30fps)
## Duration: 60s

## Visual identity (from the project)
- Background: `#F8F9FF` (`light-surface`) and `#0F295C` (`navy`)
- Accent: `#1D4ED8` (`royal`), `#1769E8` (Token in Queue), `#16A34A` (It's Your Turn! / Active)
- Text: `#0B1C30` primary, `#434655` secondary
- Display font: `Manrope`
- Body font: `Inter` (`tabular-nums`)
- Strongest visual element: Side-by-side `StudentJoinQueue` → `StudentDigitalToken` (`F-003`) and `/admin` Live Counter Status (`Next in 3m 59s`, `Previous Token` / `Call Next`).

## Share copy (draft)
SmartCampus replaces crowded college fee lines with QR check-in, live Socket.IO digital tokens, and an admin Live Counter Status console — skip the line, keep your time.

## Voiceover script
- **0:00–0:10 (`vo-1.wav`):** "Tired of standing in long college fee lines? Meet SmartCampus — a smart queue management system that lets students join the fee counter straight from their phone."
- **0:10–0:25 (`vo-2.wav`):** "Students simply scan, enter their details, and instantly get a live digital token like F-003. Powered by Socket.io, token status syncs in real time right on their phone — no bulky waiting room screens needed."
- **0:25–0:45 (`vo-3.wav`):** "On the admin side, staff get a clean Live Counter Status panel. Track the live countdown timer, view student details, and manage the flow effortlessly with one-click Previous Token and Call Next controls."
- **0:45–0:55 (`vo-4.wav`):** "Built as a full-stack web app with React, Node.js, Express, Socket.io, and MongoDB, SmartCampus keeps queues fast, transparent, and paperless."
- **0:55–1:00 (`vo-5.wav`):** "SmartCampus — Skip the line, keep your time."

## Audio direction
- Role: clear, friendly AI voiceover (`af_heart` via Kokoro) over a subtle, low-volume upbeat music bed (`0.14` volume) with light UI SFX accents.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: starts at `0s` at `0.14` volume (ducked under voiceover), `0.5s` fade-in, `1.5s` fade-out at `58.5s–60.0s`.
- Music cue guidance: Bundled preset `happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.json` (120.19 BPM). Subtle 120 BPM breathing on hero/outro glows; scene cuts align cleanly to the 5 requested narration windows (`0s`, `10s`, `25s`, `45s`, `55s`).
- Audio-reactive treatment: subtle; gentle radial glow breathing in Hook and Outro. No waveform/equalizer visuals.
- SFX posture: sparse, low/medium HF-risk UI accents (`click_003.ogg`, `drop_001.ogg`, `impactSoft_medium_001.ogg`, `impactBell_heavy_000.ogg`) at `0.45–0.55` volume so they never compete with the voiceover.

## Storyboard

### Scene 1 — Hook & Problem — 10s (0:00–0:10)
Title reveal: "Tired of standing in long college fee lines?" contrasted with a visual comparison card: crowded physical fee line vs. scanning the SmartCampus QR standee on a phone.
Sequential/interaction: comparison cards arrive sequentially.
Audio intent: voiceover `vo-1.wav` + subtle low music bed + soft reveal hit.
Transition mood: clean slide → Scene 2

### Scene 2 — Student Join & Live Digital Token — 15s (0:10–0:25)
Split view of `StudentJoinQueue` (`/join`) with fictional student `Aarav Mehta` (`EN24CS042`) and `StudentDigitalToken` (`/token`) showing token `F-003` (`Token in Queue` → live Socket.IO update).
Sequential/interaction: cursor taps "Get Digital Token" → token `F-003` appears and updates live.
Audio intent: voiceover `vo-2.wav` + tactile click & drop SFX.
Transition mood: smooth wipe → Scene 3

### Scene 3 — Admin Live Counter Status & Timer — 20s (0:25–0:45)
`/admin` Live Counter Status dashboard spotlighting the live countdown timer (`Next in 3m 59s`), current student details (`F-003 · Aarav Mehta · Computer Science · Semester Fees`), and one-click `Previous Token` and `Call Next` controls. Cursor clicks `Call Next` to demonstrate live flow control (`F-003` → `Completed`, `F-004` → `Serving`).
Sequential/interaction: timer counts down (`3m 59s` → `3m 56s`), cursor highlights `Previous Token` and clicks `Call Next`.
Audio intent: voiceover `vo-3.wav` + crisp click and bell payoff.
Transition mood: slide → Scene 4

### Scene 4 — Tech Stack — 10s (0:45–0:55)
Sleek animated stack badges for `React`, `Node.js`, `Express`, `Socket.io`, and `MongoDB` with crisp 1-line architectural roles.
Sequential/interaction: 5 stack badges stagger in cleanly.
Audio intent: voiceover `vo-4.wav` + soft drop accents.
Transition mood: crossfade → Scene 5

### Scene 5 — Outro & CTA — 5s (0:55–1:00)
Deep `#0F295C` navy end card with the SmartCampus logo lockup and CTA: **"SmartCampus — Skip the line, keep your time."**
Sequential/interaction: logo and tagline settle cleanly.
Audio intent: voiceover `vo-5.wav` + soft reveal hit + music fade-out.
Transition mood: fade out

**Music mood for this video:** upbeat
**Audio summary:** Friendly Kokoro AI voiceover leads a 60-second walkthrough over a ducked upbeat music bed with restrained UI clicks and chimes.
