---
title: "fix: Map pulse parity (challenge player dot, attacked territory)"
type: fix
date: 2026-11-28
origin: docs/brainstorms/2026-11-28-map-pulse-parity-requirements.md
---

# fix: Map pulse parity (challenge player dot, attacked territory)

## Summary

Two Dominia-Temp map marks pulse in Figma but not in the app. (1) The challenge-map player dot: bring it to Figma size and pulse its halo, via one shared animated marker. (2) The attacked territory on the main map: replace marching dashes (Figma mode only) with a solid red rim, a red inner glow and a repeating pulse ring. Both share one cadence and honour Reduce Motion.

---

## Problem Frame

See origin. Figma boards (Challenge started, Claiming, Walking 1/50/80%, Cancel claim, Attacking, Defending; 07 Solo defend, 08 Alliance defend) carry `progress-dot-pulse` and `alert-pulse` layers. App: `components/ChallengeMap.js` trace head is two static CircleLayers (13pt dot, 24pt halo at 0.22); `screens/MapScreen.js` draws contested territories as marching dashes driven by a 200 ms interval that re-renders the whole screen.

---

## Requirements

- R1 Challenge dot at Figma size (20pt lime, 2.8pt black stroke) with a pulsing 36pt lime halo at 25%, on every trace-mode challenge screen.
- R2 Main map (Figma mode): contested territory = solid red rim (~4.5pt) + red inner glow + repeating pulse ring.
- R3 One shared 2000 ms cadence, the brand curve used by the first-claim ObjectivePulse.
- R4 Reduce Motion: static halo/ring.
- R5 Legacy mode unchanged (marching dashes, legacy puck).

---

## Key Technical Decisions

- **Pulse constants and frame maths in a pure module** (`lib/mapPulse.js`, CommonJS for the node jest suite): cadence, dot/halo sizes, and a `ringFrame(t)` that maps 0..1 to `{ width, opacity }` for the territory ring. Keeps both marks on one cadence and makes the curve testable.
- **Player dot as an RN marker, not map layers.** A shared `components/PlayerPulse.js` (dot + halo, `Animated` on the native driver) rendered in a `MapboxGL.MarkerView` at the trace head. Mirrors MapScreen's `ObjectivePulse`; smooth without per-frame map style updates. Replaces the trace-mode head CircleLayers.
- **Territory ring as an isolated layer component.** `components/ContestedPulseLayer.js` owns its own animation clock and renders a `LineLayer` against the existing `territories` source (`sourceID`) with the contested filter, so only it re-renders per frame (~12 fps), not MapScreen. Animation: line width grows from the rim width outward while opacity fades to 0, then repeats.
- **Figma-mode contested look**: solid red rim + wide blurred red glow line replace the dashed line and its casing. The siege-dash interval runs only in legacy mode, removing today's whole-screen 200 ms re-render in Figma mode.
- **Reduce Motion** read via `AccessibilityInfo` like `components/RadarMark.js`.

---

## Implementation Units

### U1. Pulse maths module

**Goal:** Shared cadence, sizes and ring frame function.
**Requirements:** R1, R2, R3, R4
**Dependencies:** none
**Files:** `lib/mapPulse.js` (new), `lib/__tests__/mapPulse.test.js` (new)
**Approach:** Export `PULSE_MS` (2000), `PLAYER_DOT` ({ size 20, stroke 2.8, halo 36, haloOpacity 0.25 }), `RIM_WIDTH`, and `ringFrame(t, { reduceMotion })` returning `{ width, opacity }` (t clamped 0..1; reduce motion → rest frame, opacity 0).
**Execution note:** Test-first.
**Test scenarios:**
- ringFrame(0) → width = rim width, opacity at peak; ringFrame(1) → widest width, opacity 0.
- Monotonic: width increases and opacity decreases across 0, 0.25, 0.5, 0.75, 1.
- Out-of-range t (−1, 2, NaN) clamps to the 0..1 ends; NaN → rest frame.
- reduceMotion → opacity 0 for any t.
- PLAYER_DOT matches Figma (20 / 36 / 0.25).
**Verification:** tests pass.

### U2. PlayerPulse on the challenge map

**Goal:** Figma-size dot with a pulsing halo at the trace head.
**Requirements:** R1, R3, R4, R5
**Dependencies:** U1
**Files:** `components/PlayerPulse.js` (new), `components/ChallengeMap.js`
**Approach:** PlayerPulse renders halo (Animated scale/opacity loop, native driver, 2000 ms) behind a static dot; static halo under Reduce Motion. ChallengeMap trace mode drops the `challenge-trace-head-halo`/`-dot` CircleLayers and renders `<MarkerView coordinate={mine.head} allowOverlap>` with PlayerPulse. Non-trace (legacy) puck untouched.
**Patterns to follow:** `ObjectivePulse` in `screens/MapScreen.js`; `components/RadarMark.js` reduce-motion.
**Test expectation:** visual; maths covered in U1. Device check on a claim.
**Verification:** on device the head dot is visibly larger with a pulsing halo on claim, attack and defend screens.

### U3. Attacked territory rim, glow and pulse ring

**Goal:** Figma defend-board look on the main map.
**Requirements:** R2, R3, R4, R5
**Dependencies:** U1
**Files:** `components/ContestedPulseLayer.js` (new), `screens/MapScreen.js`
**Approach:** In Figma mode render contested territories with a solid red rim (RIM_WIDTH) over a blurred red glow line, plus `ContestedPulseLayer` (own interval, `ringFrame`) placed with the territory layers; the dashed contested line, its casing and the siege interval stay for legacy mode only. Mount nothing when no territory is contested.
**Test expectation:** visual; maths covered in U1.
**Verification:** a contested territory shows a solid red rim with a ring that grows and fades every ~2 s; legacy mode still shows marching dashes.

---

## Scope Boundaries

- No main-map "you are here" dot; no legacy challenge-map change; defend pop-up card unchanged.

### Deferred to Follow-Up Work

- Wiring the unused main-map puck styles (`puckSeatStyle`/`puckCoreStyle`) to a live location source.

---

## Risks

- MarkerView sits above all map layers; the head dot will draw over the trace line end (intended in Figma).
- The ring animates at ~12 fps via style updates; acceptable for an attention cue, and it only runs while a contested territory is loaded.
- Contested state on production depends on backend data; device check may need an active attack.
