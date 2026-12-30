# Brag Plan: SmartCampus Queue Management System (SQMS)

## What is this app?
A real-time MERN stack queue management and live digital token system for college administration and fees counters, replacing physical queues with QR-code mobile check-in, Socket.IO synchronization, and dynamic ETA countdowns.

## The angle
Every college student knows the misery of standing outside the fees counter for 45 minutes wondering if the counter is even open. SmartCampus turns that entire paper-and-crowding ritual into a live, synchronized digital token pass that updates the exact millisecond the admin clicks "Call Next Token".

## Hook (first 2-3 seconds)
Bold, relatable opening question in `Manrope`: **"Still standing in campus fee lines?"** — followed by a crisp snap into the SmartCampus interface.

## Key moments (the middle)
- **Scan & Join in seconds:** A4 QR standee → mobile-first registration card (`StudentJoinQueue`) → tapping **"Get Digital Token"** generates token `F-014`.
- **Real-time Socket.IO handoff:** Admin Counter Console clicks **"Call Next Token"** → the student's blue `Token in Queue` pass instantly flips to green **"It's Your Turn!"** with a live bell alert and `tabular-nums` ETA countdown.

## Outro / punchline
**"No crowding. Live ETAs. Zero chaos."** followed by the **SmartCampus** lockup and tagline: *"Fees & Student Services, synchronized."*

## User flow worth showing
1. **Entry:** Student scans the counter QR standee and submits the compact mobile queue form (`/join`).
2. **Key Action:** Admin clicks **"Call Next Token"** in the Counter Console (`/admin/dashboard`).
3. **Result:** Student's Digital Token Pass (`/token`) flips in real time via Socket.IO from `Token in Queue` (`#1769E8`) to `It's Your Turn!` (`#16A34A`).

## Tone
- Preset: `app-store`
- Creative direction: crisp, energetic campus-product launch film — clean institutional navy and royal blue UI, tactile button clicks, and zero generic SaaS fluff.
- Interpretation: Smooth, confident 0.35–0.45s transitions, clean UI cards with real product copy, and fast-in / settled-hold pacing so every label and token state is effortlessly readable.

## Format: landscape — 1920x1080 (30fps)
## Duration: 20s

## Visual identity (from the project)
- Background: `#F8F9FF` (`light-surface`) and `#0F295C` (`navy` hero/outro contrast)
- Surface cards: `#FFFFFF` with subtle `#C4C5D7` border
- Accent: `#1D4ED8` (`royal`), `#1769E8` (Token in Queue), `#16A34A` (It's Your Turn! / System Online)
- Text: `#0B1C30` primary, `#434655` secondary
- Display font: `Manrope`
- Body font: `Inter` (with `tabular-nums` for token numbers and ETA timers)
- Strongest visual element: The `TokenPassCard` state flip (`#1769E8` "Token in Queue" → `#16A34A` "It's Your Turn!") paired with the Admin Counter Console's "Call Next Token" button.

## Share copy (draft)
Built SmartCampus SQMS — scan a QR code, grab a live digital token from your phone, and get called to the college fees counter in real time over Socket.IO.

## Audio direction
- Role: upbeat, clean product bed with crisp UI interaction accents
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: starts at `0s` at `0.32` volume, gentle `0.5s` fade-in, smooth `1.2s` fade-out at the end (`18.8s–20.0s`).
- Music cue guidance: preset cues read from `happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.md` (120.19 BPM). Target strong cues at `17.02s` (outro punchline/logo lockup) and `18.52s` (final tagline settle), with beat-grid windows at `3.02s`, `6.03s`, `11.02s`, `13.51s` for scene transitions and UI actions.
- Audio-reactive treatment: subtle; use music RMS/bass to make the hero background glow and active token card elevation breathe gently. No waveform/equalizer visuals.
- SFX posture: moderate, motion-matched, low/medium HF risk only (`interface/click_003.ogg`, `interface/drop_001.ogg`, `impact/impactSoft_medium_001.ogg`, `impact/impactBell_heavy_000.ogg`).
- Audio-coupled moments: button click on "Get Digital Token", card drop on token `F-014` reveal, button click on "Call Next Token", bell/chime on "It's Your Turn!", soft reveal thud on outro lockup.
- Restraint rule: keep SFX at `0.60–0.75` volume and never stack bright/high-HF sounds on every micro-element.

## Storyboard

### Scene 1 — Hook — 2.5s (0.0s–2.5s)
Full-bleed `#0F295C` navy canvas with subtle `#1D4ED8` radial glow. Bold `Manrope` headline slams in fast and holds: **"Still standing in campus fee lines?"** with a small pill badge `FEES & STUDENT SERVICES`.
Sequential/interaction: none (single punchy hook hold for full readability).
Audio intent: clean upbeat bed fades in, establishing momentum.
Audio-coupled idea: soft impact on headline arrival.
Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
Transition mood: clean slide → Scene 2

### Scene 2 — Reveal — 3.5s (2.5s–6.0s)
Transitions to `#F8F9FF` light surface. The **SmartCampus Queue Management** header bar and hero card (`Fees & Student Services Queue`) from `PortalHub.jsx` slide in with the green `System Online` status pill. Two portal cards (`Student Portal` and `Admin & Counter Console`) appear cleanly beneath.
Sequential/interaction: `Student Portal` and `Admin & Counter Console` cards arrive sequentially (~0.35s stagger) and hold.
Audio intent: crisp, confident product reveal.
Audio-coupled idea: soft drop SFX on portal card arrivals.
Transition mood: smooth wipe → Scene 3

### Scene 3 — Scan & Join Flow — 5.0s (6.0s–11.0s)
Working-app recreation: On the left, the A4 **QR Standee** card (`Scan to Join Queue · Counter 01 · Admin Block`); on the right, a mobile phone frame showing `StudentJoinQueue.jsx` pre-filled with fictional student data (`Aarav Mehta`, `EN24CS042`, `Computer Science`, `Semester Fees`). A cursor taps **"Get Digital Token"** at ~8.2s → the form transitions into the generated token badge **`F-014`**.
Sequential/interaction: simulated cursor click on "Get Digital Token" button, followed by token `F-014` badge pop-in.
Audio intent: tactile mobile interaction.
Audio-coupled idea: UI click SFX on button press, soft drop SFX on token `F-014` creation.
Transition mood: slide → Scene 4

### Scene 4 — Live Sync & Your Turn — 5.5s (11.0s–16.5s)
Side-by-side **Admin Counter Console** (left) and **Student Digital Token Pass** (right). Initially, the student pass is `#1769E8` blue (`Token in Queue · F-014 · Est. Wait 03m 45s`). At ~13.0s, the cursor clicks **"Call Next Token"** on the Admin Console; a `Socket.IO Live Sync` pulse travels to the phone pass, which flips to `#16A34A` green **"It's Your Turn!"** (`Please proceed to Counter 01`) with an animated ringing bell.
Sequential/interaction: cursor clicks "Call Next Token" → real-time state flip on the adjacent phone card.
Audio intent: satisfying payoff moment when the student is called.
Audio-coupled idea: UI click on "Call Next Token", resonant bell/chime SFX when "It's Your Turn!" turns green.
Transition mood: clean crossfade → Scene 5

### Scene 5 — Outro / Punchline — 3.5s (16.5s–20.0s)
Returns to `#0F295C` deep navy. Three short value lines settle cleanly: **"No crowding. Live ETAs. Zero chaos."** followed by the **SmartCampus** school-icon lockup and tagline: **"Fees & Student Services, synchronized."** (lockup lands near the `17.02s` strong cue).
Sequential/interaction: headline holds, then logo lockup settles cleanly.
Audio intent: confident, memorable close with music fade-out.
Audio-coupled idea: soft reveal hit on logo lockup at ~17.02s, music fades out cleanly by 20.0s.
Transition mood: fade out

**Music mood for this video:** upbeat
**Audio summary:** An energetic, clean business-pop music bed drives a 20-second product walkthrough accented by tactile UI clicks, soft card drops, and a single resonant bell on the "It's Your Turn!" payoff.
