---
title: "feat: Figma #refinement comments — reward collect, animated how-it-works, ready sweep, demo claim"
type: feat
status: active
date: 2026-11-28
origin: docs/brainstorms/2026-11-28-figma-refinement-comments-requirements.md
---

# feat: Figma `#refinement` comments

## Summary

Close the six `#refinement` comments on Dominia-Temp page 10-3113: make the daily reward actually award Gold with a visible collect moment, give three core-loop cards their animated board illustrations, sweep the Ready countdown tile clockwise, and add an app-only demo claim that runs after the card deck and ends on the player's location. App-only; no backend change.

---

## Problem Frame

See origin: the app is static or incomplete where the boards show motion or a flow — the reward tap skips straight on and defers the claim; the how-it-works sheet has no illustration; the Ready tile only changes its number; onboarding ends without the hands-on demo the challenge board draws.

---

## Requirements

Carried from origin (R1.1–R6.5):
- R1 Daily reward claims on tap, plays a collect moment, never blocks on failure.
- R2/R3/R4 Claiming / attack-defend / end-goal cards show animated illustrations; Reduce Motion holds a resting frame.
- R5 Ready tile shows a clockwise sweep across the arm window.
- R6 App-only demo claim after the cards (pop-up → Ready → walk 5 m → Securing → Claimed; cancel path), once per player per device, ending on the player's location.

---

## Key Technical Decisions

- **Claim on tap (R1).** `REWARD_COLLECT` emits `claimReward` immediately; the deferred claim at `PIN_SAVED` is removed. The view shows `claiming → claimed (+N GOLD)` for ~1.2 s, then the host dispatches a new `REWARD_DONE` to advance. Failure shows retry/skip (existing error UI). Rationale and timezone trade-off: see origin Key Decisions.
- **Card illustrations as a separate layer.** A new `TutorialIllustration` renders above the sheet for `claiming`, `attackDefend`, `endGoal` (none for `territories`/`howToStart`, whose boards are static). SVG + RN `Animated` on the native driver where possible; perimeter travel uses a JS-driven dash offset at ~30 fps. Timings come from a pure `lib/tutorialMotion.js` (testable).
- **Shared cadence.** Pulses reuse `PULSE_MS` from `lib/mapPulse.js`; Reduce Motion via `useReduceMotion`.
- **Sweep is a tile prop.** `ChallengeTerritoryTile` gains `sweep` (0..1 elapsed); the blue variant draws a lighter pie wedge from 12 o'clock clockwise, clipped to the square. Fraction comes from the arm deadline (`armExpiresAt`, 60 s window) via a pure helper.
- **Dedicated demo screen (user choice).** New `DemoClaim` stack route + `screens/DemoClaimScreen.js`, driven by a pure reducer `lib/demoClaim.js`. Reuses `ChallengeTerritoryTile`, `ChallengeHeader` layout copy, `ChallengeMap` (trace mode), `CancelChallengeDialog`, `ChallengeStatusScreen`, `SlantButton`. No `claimApi`, no Gold. The real `ActiveClaimScreen` is untouched.
- **Demo territory.** A ~30 m square centred ~25 m north of the player (or the home pin / locale fallback when location is missing). Required distance 5 m, window 10 min, arm 59 s countdown (START WALK skips it, as in the real flow).
- **Demo distance.** `max(GPS path length, steps × 0.75 m)` from a foreground `watchPositionAsync` + `Pedometer.watchStepCount`. GPS jumps > 30 m between fixes are ignored. The emulator drives it with `adb emu geo fix`.
- **Trigger.** `OnboardingTutorialLifecycle` handles the deck's `markSeen` effect by navigating to `DemoClaim` when the demo flag (`tutorial:demoClaim`) is unset. The demo marks the flag on any exit.
- **Exit to location.** Every exit replaces to `MainTabs` → `Map` with a new `recenterNonce` param; MapScreen recenters on the player when the nonce changes (same pattern as `focusNonce`).

---

## High-Level Technical Design

Demo claim state machine (`lib/demoClaim.js`):

```mermaid
stateDiagram-v2
  [*] --> popup
  popup --> ready: START CLAIMING
  popup --> done: close ×
  ready --> walking: START WALK / countdown ends
  ready --> done: NOT YET
  walking --> securing: distance ≥ 5 m
  walking --> confirmCancel: CANCEL CLAIM
  walking --> failed: window expires
  confirmCancel --> walking: CONTINUE CHALLENGE
  confirmCancel --> cancelling: CANCEL CLAIM
  securing --> claimed: after 1.5 s
  cancelling --> done: after 1.5 s
  claimed --> done: after 1.8 s / tap
  failed --> done: OK
  done --> [*]
```

---

## Implementation Units

### U1. Daily reward: claim on tap with a collect moment

**Goal:** Tapping TAP TO COLLECT awards Gold immediately with a visible collect animation.
**Requirements:** R1.1–R1.3
**Dependencies:** none
**Files:**
- Modify `lib/onboardingFlow.js`, `lib/__tests__/onboardingFlow.test.js`
- Modify `screens/FigmaOnboardingScreen.js`, `screens/DailyRewardScreen.js`
- Modify `locales/en.json`, `locales/ru.json` (only if new keys)

**Approach:** `REWARD_COLLECT` stays on `DAILY_REWARD` with `rewardStatus: 'claiming'` and effect `claimReward`. New events `REWARD_CLAIMED {amount}` (→ `rewardStatus: 'claimed'`), `REWARD_CLAIM_FAILED` (→ `'error'`), `REWARD_DONE` (→ `PERMISSIONS`). Drop the `PIN_SAVED` claim. In `DailyRewardView`, on `claimed`: biscuits scale-pop (1 → 1.15 → 1), a `+N GOLD` line counts up over ~700 ms; reduce motion shows the final value. Host advances ~1.2 s after `claimed`. A 409 already-claimed counts as claimed.
**Patterns to follow:** existing reducer `to(s, patch, effects)`; `DailyRewardScreen` default export already does claim-then-close.
**Test scenarios:**
- REWARD_COLLECT on DAILY_REWARD → step unchanged, `rewardStatus 'claiming'`, effects `[claimReward]`.
- REWARD_COLLECT twice → second is a no-op (no duplicate effect).
- REWARD_CLAIMED → `'claimed'` with amount; REWARD_DONE → PERMISSIONS.
- REWARD_CLAIM_FAILED → `'error'`; REWARD_SKIP from error → PERMISSIONS.
- PIN_SAVED no longer emits `claimReward`.
- Full happy-path test updated for the new event sequence.
**Verification:** On device the gold count shows and the map top bar balance includes the reward.

### U2. Motion helpers

**Goal:** Pure timing for card illustrations and the Ready sweep.
**Requirements:** R2–R5
**Dependencies:** none
**Files:** Create `lib/tutorialMotion.js`, `lib/__tests__/tutorialMotion.test.js`
**Approach:** `perimeterHead(t)` → fraction 0..1 of the loop (loop ~2.4 s, eased); `fillStep(t, count)` → how many tiles are filled (fill one every 450 ms, hold 900 ms, reset); `sweepFraction({ now, armExpiresAt, windowMs })` → elapsed 0..1, clamped, `0` for missing/invalid deadline; `wedgePath(cx, cy, r, fraction)` → SVG path for a clockwise pie from 12 o'clock.
**Test scenarios:** head wraps at 1; fill count 0 at t=0, increments per step, resets after hold; sweep 0 at start, 0.5 mid, 1 past deadline, 0 when deadline null/NaN; wedge path empty at 0, full circle path at 1, ends in the correct quadrant at 0.25.
**Verification:** tests pass.

### U3. How-it-works illustrations

**Goal:** Claiming / attack-defend / end-goal cards show their animated board art.
**Requirements:** R2.1–R2.3, R3.1, R4.1
**Dependencies:** U2
**Files:** Create `components/TutorialIllustration.js`; modify `components/TutorialCards.js`
**Approach:** `TutorialCards` renders `<TutorialIllustration id={card.id} />` in the space above the sheet (flex: 1, centred). Claiming: tilted navy square, `43%` / `493 / 1145 steps`, lime polyline drawn along the perimeter to the moving head with a pulsing lime dot. Attack/defend: red tile with crossed swords + ATTACK label, blue tile with shield + DEFEND label, each with an expanding/fading ring on `PULSE_MS`. End goal: 6 tilted tiles in a diagonal cluster, filling green one by one per `fillStep`. Reduce Motion: static resting frame (claiming at 43%, tiles fully blue/green). Illustrations are `importantForAccessibility="no-hide-descendants"`.
**Patterns to follow:** `components/PlayerPulse.js` (Animated loop + reduce motion), `ChallengeTerritoryTile` geometry.
**Test expectation:** none — presentational; timing covered by U2 tests; verified in the E2E recording.
**Verification:** each card animates on the emulator; other cards unchanged.

### U4. Ready countdown sweep

**Goal:** The Ready tile sweeps clockwise as the arm countdown runs.
**Requirements:** R5.1
**Dependencies:** U2
**Files:** Modify `components/ChallengeTerritoryTile.js`, `screens/ActiveClaimScreen.js`
**Approach:** Blue variant accepts `sweep` (0..1); draws `wedgePath` filled lighter blue (`#4D74FF`, 0.55 opacity) inside a `ClipPath` of the square. ActiveClaimScreen's figma Ready branch passes `sweep` from a 100 ms ticker while `armPhase === 'arming'`. Reduce Motion still updates per second (it conveys time, not decoration).
**Test expectation:** none beyond U2 — rendering only.
**Verification:** the wedge grows clockwise from 12 o'clock and covers the tile at 0.

### U5. Demo claim reducer

**Goal:** Pure state machine for the demo.
**Requirements:** R6.2–R6.3
**Dependencies:** none
**Files:** Create `lib/demoClaim.js`, `lib/__tests__/demoClaim.test.js`
**Approach:** States per the diagram; events `START_CLAIMING`, `START_WALK`, `ARM_TICK {now}`, `DISTANCE {metres}`, `WINDOW_TICK {now}`, `CANCEL`, `KEEP`, `CONFIRM_CANCEL`, `STATUS_DONE`, `CLOSE`. Also `demoTerritory(center)` → square polygon (~30 m, ~25 m north) and `pathDistance(prev, next)` with the 30 m jump guard. Constants: `DEMO_DISTANCE_M = 5`, `DEMO_WINDOW_MIN = 10`, `DEMO_ARM_S = 59`, stride 0.75 m.
**Execution note:** test-first.
**Test scenarios:** popup → ready → walking via START_WALK and via ARM_TICK past deadline; DISTANCE 4.9 stays walking with progress 0.98, 5.0 → securing; CANCEL → confirmCancel, KEEP → walking keeps progress, CONFIRM_CANCEL → cancelling; WINDOW_TICK past deadline → failed; CLOSE from popup/ready → done; events in wrong state are no-ops; `demoTerritory` returns a closed ring with 5 points north of centre; jump guard drops a 50 m hop.
**Verification:** tests pass.

### U6. Demo claim screen, trigger and exit

**Goal:** The demo runs after the card deck and returns to the player's location.
**Requirements:** R6.1–R6.5
**Dependencies:** U4, U5
**Files:**
- Create `screens/DemoClaimScreen.js`
- Modify `App.js` (route), `components/OnboardingTutorialLifecycle.js`, `screens/MapScreen.js`
- Modify `locales/en.json`, `locales/ru.json`, `locales/en.ios.json`/`ru.ios.json` only if keys overlap

**Approach:** Screen gets location once (fallback home pin/locale centre), builds the demo territory, then renders by state: popup = `ChallengeMap` behind a pop-up card styled like `TerritoryCard` (UNCLAIMED eyebrow, DEMO name e.g. "TRAINING GROUND", 5 m / 10 min, the demo line, `10 [gold] | START CLAIMING »` with the 10 shown but never charged); ready = same layout as the figma Ready branch with the sweep tile; walking = header + `ChallengeMap trace progress` + TIME LEFT + STEPS WALKED + CANCEL CLAIM; confirmCancel = `CancelChallengeDialog`; securing/cancelling = `ChallengeStatusScreen`; claimed = lime victory tile + "TERRITORY CLAIMED · demo — not added to your territories" for ~1.8 s. Lifecycle: on the deck's `markSeen`, if `tutorial:demoClaim` unset → `navigationRef.navigate('DemoClaim')`. On done: `markFired('tutorial:demoClaim')`, then `navigation.reset` to MainTabs → Map with `recenterNonce: Date.now()`. MapScreen recenters on the nonce. Hardware back = CLOSE.
**Patterns to follow:** figma Ready branch and trace layout in `screens/ActiveClaimScreen.js`; `focusNonce` effect in MapScreen.
**Test scenarios:** reducer covered in U5. Integration verified in E2E: deck end → demo opens; walk via injected GPS → claimed → map centred on player; cancel path → map; second app launch does not reopen the demo.
**Verification:** E2E recording shows the whole path; no `claimApi` call in logs.

### U7. E2E pass and recording

**Goal:** Prove all six items on the Android emulator, on video.
**Requirements:** Success Criteria
**Dependencies:** U1–U6
**Files:** none in repo (recording in the session scratchpad)
**Approach:** Build the figma-preview APK, install, `adb shell screenrecord` (3-minute segments, stitched if needed). The user signs up (Claude does not enter credentials); then walk daily reward → permissions → city → FTUE → cards → demo (GPS injected along a 10 m line) → map. Separately record the Ready sweep on a real claim, then cancel.
**Test expectation:** none — manual E2E.
**Verification:** a video per segment plus a list mapping each comment to its timestamp.

---

## Scope Boundaries

- No backend changes or deploys; the demo never calls claim endpoints.
- Legacy (`legacy_tabs` on) flows untouched.
- iOS shares the JS but is not run in this pass.

### Deferred to Follow-Up Work
- Resolving the Figma comments (after the user reviews the recording).
- Investigating why the old production backend may 404 reward endpoints, if seen during E2E.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Emulator has no steps; GPS injection jitters | Distance = max(GPS, steps); jump guard; inject a steady 1 m/s line |
| E2E needs a fresh account the user signs up | Pause and hand the emulator to the user at the sign-up step |
| JS-driven perimeter animation costs frames | ~30 fps, only while the card is visible; stop on unmount |
| Claiming before home pin dates day 1 in server default tz | Accepted (origin Key Decisions); 12 h guard intact |

---

## Sources & Research

- Figma comments on page 10-3113 (boards 60:2, 62:2, 74:2).
- `lib/onboardingFlow.js`, `screens/FigmaOnboardingScreen.js`, `screens/DailyRewardScreen.js`, `components/TutorialCards.js`, `components/OnboardingTutorialLifecycle.js`, `components/ChallengeTerritoryTile.js`, `screens/ActiveClaimScreen.js` (figma Ready + trace branches), `screens/MapScreen.js` (focusNonce), backend `src/modules/me/daily-reward.service.ts` (timezone + 12 h guard).
