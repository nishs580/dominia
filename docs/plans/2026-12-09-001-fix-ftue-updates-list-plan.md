---
title: "fix: FTUE updates list (Figma Dominia 505:81)"
type: fix
status: active
date: 2026-12-09
---

# fix: FTUE updates list (Figma Dominia 505:81)

## Summary

Implement the eight items on the Figma "Updates required → LIST - UPDATES" frame (file `gcZD0MW7gKKW1vAGDeNW0p`, node `505:81`). They tune the first-time experience: how the core-loop cards frame and mark parcels on the live map, the card copy, the hand-off from the city intro into the map, the redundant welcome page, the main-screen explanation timing, and a chrome-free map behind every FTUE screen.

Source was read through the browser (the Figma MCP refused the file: no edit access). Each item pairs a build screenshot with a mock-up.

---

## Requirements

| ID | Figma item | Requirement |
|----|-----------|-------------|
| R1 | 1. How to Start | The three marked territories are spread apart, not three neighbours. |
| R2 | 1. How to Start | Each label reads `Territory A` / `Challenge: 4560 Steps` / `Time: 42 min`. |
| R3 | 1. How to Start | Body copy matches the mock: "Tap a territory to view its challenge steps and time limit. Complete it using gold to claim the territory." |
| R4 | 2. Claiming territory | The traced parcel sits at the centre of the visible map and is framed larger. |
| R5 | 2. Claiming territory | A percentage ("43% Completed") shows at the parcel's centre and rises with the trace. Body copy matches the mock. |
| R6 | 3. Attack or Defend | The attack and defend parcels are larger and centred, side by side (picked near each other). |
| R7 | 4. City map → Welcome | No "+60 Gold collected" note on the city map screen. |
| R8 | 4. City map → Welcome | NEXT zooms the map card until it covers the screen (a transition, not a new screen); the "Walk it to own it" panel rises from the bottom while it zooms. |
| R9 | 5. Screen minimisation | The separate "Welcome to Dominia" tap-to-continue page is removed. |
| R10 | 6. End Goal | The fill-green animation sits at the centre; the parcels need not touch and are spread around. |
| R11 | 7. Main screen explanation | After End Goal, the main screen shows alone for 2–3 s, then the explanations fade in. |
| R12 | 8. All FTUE screens | No buttons or search bar on the map behind any FTUE screen (welcome and every card). |

---

## Key Technical Decisions

- **R9: remove the page rather than merge it.** The mock's "ALL FTUE screens" strip goes Walk it → What are territories → How to start → Claiming → Attack or defend → End goal, with no welcome card. `LET'S GO` now goes straight to the cards. The `WELCOME` step and `WelcomeOverlay` default export are deleted; `FtueWelcome` stays.
- **R1/R10: spread picking is a greedy min-separation pass** in `lib/tutorialParcels.js`. Take nearest-first, skip any candidate closer than a minimum centroid separation to one already chosen, and relax to plain nearest when not enough qualify. This keeps the selection deterministic and testable.
- **R6: defend is picked nearest to the attack parcel**, not nearest to the player. That makes the pair side by side and lets the frame zoom in.
- **R4/R6/R10: framing is per card.** `tutorialFitPadding` and `boundsFromBbox` take the card id. Single-parcel and pair cards use a smaller minimum span so the parcel fills more of the free area. With the chrome gone (R12) the top padding shrinks, so the frame centres in the space above the sheet.
- **R5: the percentage comes from the trace's own clock.** `PerimeterTraceLayer` gains an optional centre label driven by the same `perimeterHead` value, so number and line never disagree.
- **R12: the deck says it is showing, not only which card.** `lib/tutorialMapStore` gets a separate "deck active" flag set for the FTUE welcome and every card. MapScreen hides the top bar, search, side rail and relocate while it is set.
- **R11: a fixed 2.5 s hold, then a fade.** It sits between `tutorialDone` turning true in this session and the coach START. A player who already finished the deck in an earlier session gets no extra hold.
- **R8: the transition is approximated across the navigation boundary.** The city intro animates its preview box to full-screen (scale + position, ~600 ms) on NEXT. The hand-off to MainTabs then uses a fade, and `FtueWelcome` slides its bottom panel up as it mounts. A true shared element across stack and Modal is not worth the risk.
- **Copy:** only cards whose mock copy differs change (How to start, Claiming). New strings use new i18n keys with English defaults (the existing `<id>.text` convention).

---

## Implementation Units

### U1. Spread and paired parcel picking

**Goal:** R1, R6, R10 selection rules.
**Files:** `lib/tutorialParcels.js`, `lib/__tests__/tutorialParcels.test.js`
**Approach:** Add a `spread(pool, count, minSeparationM)` helper. howToStart uses 3 parcels at ≥ 250 m. endGoal uses up to 4 at ≥ 150 m, filling with nearest when short. attackDefend picks defend from the pool sorted by distance to the attack centroid.
**Test scenarios:**
- howToStart on a grid of adjacent parcels returns three whose pairwise centroid distance is ≥ the separation.
- With too few distant parcels, it still returns three (relaxed).
- endGoal returns ≤ 4 and prefers spread parcels.
- attackDefend's defend is the yours/alliance parcel nearest the attack parcel, not the one nearest the player.
- The existing fallbacks still pass (no enemy, no mine, duplicates counted once).

### U2. Per-card framing

**Goal:** R4, R6, R10 bigger and centred.
**Files:** `lib/tutorialMapMarks.js`, `screens/MapScreen.js`, `lib/__tests__/tutorialMapMarks.test.js`
**Approach:** `tutorialFitPadding(winH, cardId)` uses a smaller top (chrome hidden) and symmetric sides. `tutorialMinSpan(cardId)` returns ~0.0015° for claiming and attackDefend and keeps 0.004° for the rest. MapScreen passes the card id.
**Test scenarios:**
- Padding for claiming has top < the old 120 and equal left/right.
- Bounds for a tiny parcel on claiming span less than on howToStart.

### U3. Labels, percent and copy

**Goal:** R2, R3, R5.
**Files:** `components/map/TutorialMapMarks.js`, `components/map/PerimeterTraceLayer.js`, `components/TutorialCards.js`, `lib/tutorialMapMarks.js`
**Approach:** StartLabel lines become `Challenge: {{steps}} Steps` (distance fallback `Challenge: {{distance}} m`) and `Time: {{minutes}} min`, with a title `Territory {{label}}`. PerimeterTraceLayer takes `percentAt` ([lng, lat]) and renders a "NN% Completed" chip there from the trace step (100% at rest under Reduce Motion). Update the howToStart and claiming copy to the mock text under new keys.
**Test expectation:** none for the views (no RN render tests for map layers in this repo). Covered by the pure helpers and an on-device check.

### U4. Deck-active signal and chrome hiding

**Goal:** R12.
**Files:** `lib/tutorialMapStore.js`, `lib/__tests__/tutorialMapStore.test.js`, `components/OnboardingTutorialLifecycle.js`, `screens/MapScreen.js`
**Approach:** Add `setTutorialDeckActive` / `getTutorialDeckActive` / `onTutorialDeckActive`. The lifecycle sets it while `visible`. MapScreen hides the top bar (with its search), the side rail and relocate while the deck is active.
**Test scenarios:**
- Setting the flag notifies listeners once.
- Setting the same value again is a no-op.
- Unsubscribe stops notifications.

### U5. Remove the Welcome page

**Goal:** R9.
**Files:** `lib/onboardingFlow.js`, `lib/__tests__/onboardingFlow.test.js`, `components/OnboardingTutorialLifecycle.js`, `components/WelcomeOverlay.js`
**Approach:** `FTUE_GO` goes to `TUTORIAL` index 0. Drop the `WELCOME` step, the `WELCOME_TAP` event and the overlay component.
**Test scenarios:**
- The full email walk ends FTUE → tutorial.
- LET'S GO opens card 0.
- SKIP on the FTUE ends the deck.
- `WELCOME_TAP` is ignored.

### U6. City intro → map transition

**Goal:** R7, R8.
**Files:** `screens/CityIntroScreen.js`, `screens/FigmaOnboardingScreen.js`, `components/WelcomeOverlay.js` (FtueWelcome), navigation options for MainTabs if needed
**Approach:**
- Stop passing and rendering `claimNote`.
- On NEXT, run an Animated scale/translate of the preview to cover the screen and fade the copy, in parallel with `CITY_NEXT`.
- Replace with MainTabs using a fade animation.
- FtueWelcome's bottom block translates up from off-screen on mount (Reduce Motion: no motion).

**Test expectation:** none (animation only). Verify on device.

### U7. Explanation hold and fade

**Goal:** R11.
**Files:** `screens/MapScreen.js`, `components/CoachMark.js`, `components/MapSideRail.js` (coach labels if they render there)
**Approach:** Track whether `tutorialDone` flipped live in this session. If so, gate START behind a 2500 ms timer. CoachMark (and the rail's coach chips) fade in over ~400 ms on mount.
**Test expectation:** none beyond the existing coachMarks reducer tests. Verify on device.

---

## Scope Boundaries

- No change to card order, card count beyond the removed welcome page, or backend.
- Per-territory colours in the How-to-start mock (green, yellow, teal) are not adopted. The Artifact Page palette (grey open outline) stays, because no bullet asks for colours.
- The Claiming mock's STEPS / Time Left side chips are not added. Only the centre percentage is requested.

## Risks

- A spread pick widens the How-to-start frame, so parcels look smaller. Mitigation: the 250 m separation is modest; tune on device.
- The city-intro zoom and the map mount are two screens, so a brief seam is possible. The fade hand-off hides it.

## Verification

- `npx jest` passes.
- On the Nothing phone, a fresh account goes through city intro → zoom → Walk it (no chrome) → five cards (no chrome, framed as above) → main screen alone ~2.5 s → explanations fade in.
