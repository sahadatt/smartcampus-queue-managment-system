# Hyperframes Composition Brief: SmartCampus Queue Management System (SQMS)

## Objective
Create a 20-second launch-style brag video for SmartCampus Queue Management System (SQMS).

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080 (30fps)
- Duration: 20s

## Source Material
- Project root: `.`
- Primary files read: `client/index.html`, `client/tailwind.config.js`, `client/src/index.css`, `client/src/pages/PortalHub.jsx`, `client/src/components/TokenPassCard.jsx`, `README.md`
- Product name: SmartCampus Queue Management System (SQMS)
- Tagline / strongest claim: Fees & Student Services Queue — live digital tokens with real-time Socket.IO synchronization and dynamic ETA countdowns.
- Key UI or visual moment to recreate:
  - `PortalHub` header & `System Online` pill
  - QR Standee (`Scan to Join Queue`) + `StudentJoinQueue` mobile card (`Get Digital Token` → `F-014`)
  - Side-by-side Admin Counter Console (`Call Next Token`) + `TokenPassCard` flipping from `#1769E8` ("Token in Queue") to `#16A34A` ("It's Your Turn!")
- Copy that must appear verbatim (grounded in project files):
  - `SmartCampus Queue Management`
  - `Fees & Student Services Queue`
  - `System Online`
  - `Student Portal`
  - `Admin & Counter Console`
  - `Get Digital Token`
  - `Call Next Token`
  - `Token in Queue`
  - `It's Your Turn!`
  - `Please proceed to the counter.`
- Fictional placeholder data (no real DB records):
  - Student: `Aarav Mehta`, Enrollment: `EN24CS042`, Department: `Computer Science`, Purpose: `Semester Fees`, Token: `F-014`, Counter: `Counter 01 · Admin Block`

## Creative Direction
- Tone preset: `app-store`
- Creative direction: crisp, energetic campus-product launch film — clean institutional navy and royal blue UI, tactile button clicks, and zero generic SaaS fluff.
- Interpretation: Smooth 0.35–0.45s transitions, clean UI cards with real product copy, and fast-in / settled-hold pacing so every label and token state is effortlessly readable.
- Angle: Replace physical college fee-counter lines with a QR-code mobile check-in and live Socket.IO digital token pass that flips to "It's Your Turn!" the instant the admin clicks "Call Next Token".
- Hook: "Still standing in campus fee lines?"
- Outro / punchline: "No crowding. Live ETAs. Zero chaos." → SmartCampus lockup ("Fees & Student Services, synchronized.")
- Avoid:
  - Generic SaaS language ("Streamline your workflow", etc.)
  - Abstract filler visuals
  - Unrelated visual redesign
  - Real customer/student database records or secrets

## Visual Identity
- Background: `#F8F9FF` (`light-surface`) and `#0F295C` (`navy` hero/outro contrast)
- Surface cards: `#FFFFFF` with `1px solid #C4C5D7` border and subtle navy shadow
- Text: `#0B1C30` primary, `#434655` secondary
- Accent: `#1D4ED8` (`royal`), `#1769E8` (Token in Queue), `#16A34A` (It's Your Turn! / System Online)
- Display font: `Manrope`
- Body font: `Inter` (`tabular-nums` for token numbers and countdowns)
- Visual references from the project: `PortalHub.jsx`, `TokenPassCard.jsx`, `StudentJoinQueue.jsx`, `AdminDashboard.jsx`, `QrGeneratorPage.jsx`
- LOOK: Institutional light-mode `#F8F9FF` & deep `#0F295C` navy, `Manrope` display + `Inter` tabular UI, crisp 16px-radius cards, `#1769E8`→`#16A34A` state-flip hero.

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary:
1. **Hook (0.0s–2.5s, 2.5s)** — `#0F295C` navy canvas, badge `FEES & STUDENT SERVICES`, bold `Manrope` headline: "Still standing in campus fee lines?"
2. **Reveal (2.5s–6.0s, 3.5s)** — `#F8F9FF` surface. `SmartCampus Queue Management` header + `System Online` pill + `Fees & Student Services Queue` banner + sequential `Student Portal` & `Admin & Counter Console` cards.
3. **Scan & Join Flow (6.0s–11.0s, 5.0s)** — QR Standee (`Counter 01 · Admin Block`) + mobile `StudentJoinQueue` card (`Aarav Mehta`, `EN24CS042`). Cursor clicks `Get Digital Token` → generates token `F-014`.
4. **Live Sync & Your Turn (11.0s–16.5s, 5.5s)** — Side-by-side Admin Counter Console (`Call Next Token`) & Student Digital Token Pass (`Token in Queue · F-014`). Cursor clicks `Call Next Token` → Socket.IO pulse flips phone pass to `#16A34A` green `It's Your Turn!`.
5. **Outro / Punchline (16.5s–20.0s, 3.5s)** — `#0F295C` navy. "No crowding. Live ETAs. Zero chaos." + SmartCampus lockup & "Fees & Student Services, synchronized." (aligned to `17.02s` strong cue).

## Audio
- Audio role: upbeat, clean product bed with crisp UI interaction accents
- Audio arc: energetic fade-in on Hook, tactile UI clicks and card drops during the product flow, resonant bell payoff on "It's Your Turn!", soft reveal hit on Outro lockup (`17.02s`), clean fade-out to `20.0s`.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: `data-start="0"`, `data-duration="20"`, `data-volume="0.32"`, 0.5s fade-in, 1.2s fade-out (`18.8s–20.0s`).
- Music cue guidance: Bundled preset `.agents/skills/brag/assets/music/cues/happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.json` (120.19 BPM). Strong cue lock at `17.02s` (outro lockup). Beat-grid windows around `3.02s`, `3.52s`, `6.03s`, `8.52s`, `11.02s`, `13.01s`.
- Audio-reactive treatment: subtle; use music RMS/bass (if extracted) or gentle CSS/GSAP breathing on the `#1D4ED8` hero radial glow and active token card elevation. No waveform/equalizer visuals.
- Audio-coupled moments:
  - Scene 1 (0.15s) — soft reveal hit on hook headline
  - Scene 2 (3.0s, 3.5s) — soft drop SFX on sequential portal cards
  - Scene 3 (8.2s, 8.7s) — UI click on `Get Digital Token`, drop SFX on `F-014` token reveal
  - Scene 4 (13.0s, 13.3s) — UI click on `Call Next Token`, resonant bell on `It's Your Turn!` green flip
  - Scene 5 (17.02s) — soft reveal hit on SmartCampus outro lockup
- SFX selection guidance: use low/medium HF-risk files from `.agents/skills/brag/assets/sfx/sfx-analysis.md`:
  - `interface/click_003.ogg` (button click)
  - `interface/drop_001.ogg` (card/token arrival)
  - `impact/impactSoft_medium_001.ogg` (major reveal/outro)
  - `impact/impactBell_heavy_000.ogg` (turn called payoff)
- Audio files: copied into `brag-output/composition/assets/`
