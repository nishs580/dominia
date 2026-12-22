---
title: "feat: Core-loop cards animate real map parcels; demo claim hidden; shared map animations"
type: feat
status: active
date: 2026-11-30
origin: docs/brainstorms/2026-11-30-core-loop-on-real-map-requirements.md
---

# feat: Core-loop cards on the real map

## Summary

The core-loop cards stop drawing standalone art and instead mark real parcels on the live map behind the sheet. The demo claim goes behind an off-by-default flag. Four map/countdown animations become single shared pieces used by the cards and by the real challenge and map surfaces.

---

## Problem Frame

See origin. The cards explain the loop in the abstract; the board shows it on the player's own ground, and the real challenge screens should look exactly like what the cards taught.

---

## Requirements

Carried from origin R1–R13:
- Cards: real parcels framed above the sheet (R1); How-to-start A/B/C labels with steps and time (R2); claiming trace on nearest unclaimed (R3); attack/defend pulses on nearest enemy + a nearby "yours" parcel (R4); end-goal 4–6 parcels filling green one by one (R5); nearest-by-role with any-parcel fallback (R6); map returns to player and marks clear when the deck ends (R7); Reduce Motion rests (R8).
- Demo claim hidden behind an off flag (R9).
- Shared: perimeter trace (R10), parcel pulse (R11), capture fill replacing the success flood (R12), countdown sweep on Ready and beside TIME LEFT (R13).

---

## Key Technical Decisions

- **Card → map channel is a tiny store.** The deck lives in a Modal mounted from App.js; MapScreen is underneath. A module-level store (`lib/tutorialMapStore.js`: `set({cardId})`, `clear()`, `subscribe()`), following the listener pattern in `lib/walkthroughFlags.js`, carries only the active card id. MapScreen owns parcel choice, camera and layers, since it already holds the loaded features and the player position.
- **Parcel choice is pure.** `lib/tutorialParcels.js` picks parcels from MapScreen's feature list (each has `ownership` and geometry) by distance from the player centre: claiming → nearest `unclaimed`; attack → nearest `enemy`; defend → nearest `yours`/`alliance`, else nearest remaining parcel; end goal → nearest 4–6; how-to-start → nearest 3 distinct. Any empty role falls back to the nearest unused parcel (see origin R6).
- **Camera frames the chosen parcels above the sheet.** `setCamera` to the bbox of the card's parcels with bottom padding equal to the sheet height; on clear, centre back on the player (same target as `recenter()`).
- **Shared map animation components** in `components/map/`:
  - `PerimeterTraceLayer` — lime trace plus a blinking head along a parcel border, from `perimeterTrace()` in `lib/challengeScreen.js`; `fraction` is driven (card: looping `perimeterHead`; challenge: walk progress). `ChallengeMap`'s trace rendering is moved into it.
  - `ParcelPulseLayer` — generalises `ContestedPulseLayer` (rim + ring from `ringFrame`) with a colour prop; the main map's contested ring and the attack/defend card both use it.
  - `CaptureFillLayer` — given ordered parcels, fills each green in turn (opacity transition, `FILL_STEP_MS` stagger, `FILL_HOLD_MS` hold), optionally looping. The end-goal card loops it; a claim success plays it once in place of the static `celebration` flood (mode `captured`; `held`/`lost` keep today's flood).
- **Countdown sweep is one component.** Extract the sweep from `ChallengeTerritoryTile` into `components/CountdownSweep.js` (wedge clipped to a given shape, driven by `sweepFraction`). The tile uses it clipped to the square; a 22pt ring version sits beside TIME LEFT in the live trace layout, sweeping across the walk window (`windowExpiresAt` − `startedAt`/`walk_window_minutes`).
- **Demo hidden via flag.** New flag `demo_claim` (default false, absent from figma-preview overrides). The lifecycle only navigates to `DemoClaim` when it is on; the route and screen stay.
- **Illustrations removed.** `components/TutorialIllustration.js` is deleted and `TutorialCards` loses its art slot (not shipped).

---

## High-Level Technical Design

```mermaid
flowchart LR
  Deck[OnboardingTutorialLifecycle<br/>TutorialCards in Modal] -- set cardId / clear --> Store[(tutorialMapStore)]
  Store -- subscribe --> Map[MapScreen]
  Map -- features + player centre --> Pick[tutorialParcels.pick]
  Pick --> Map
  Map --> Trace[PerimeterTraceLayer]
  Map --> Pulse[ParcelPulseLayer]
  Map --> Fill[CaptureFillLayer]
  Map --> Labels[MarkerView labels A/B/C, ATTACK, DEFEND]
  Challenge[ChallengeMap trace] --> Trace
  Contested[main map contested ring] --> Pulse
  Success[claim success → map celebration] --> Fill
  Ready[Ready tile] --> Sweep[CountdownSweep]
  TimeLeft[TIME LEFT ring] --> Sweep
```

---

## Implementation Units

### U1. Hide the demo claim behind a flag

**Goal:** No demo after the deck unless `demo_claim` is on.
**Requirements:** R9
**Dependencies:** none
**Files:** `lib/flags.js` (default), `components/OnboardingTutorialLifecycle.js`, `lib/__tests__/flags.test.js` (if defaults are tested there)
**Approach:** Add `demo_claim: false` to flag defaults; gate the `navigationRef.navigate('DemoClaim')` call with `useFlag('demo_claim')`.
**Test scenarios:** default flags report `demo_claim` false; (lifecycle gating verified on device).
**Verification:** finishing the deck lands on the map with no demo screen.

### U2. Parcel picker and tutorial map store

**Goal:** Pure parcel selection per card plus the card→map channel.
**Requirements:** R2–R6
**Dependencies:** none
**Files:** create `lib/tutorialParcels.js`, `lib/__tests__/tutorialParcels.test.js`, `lib/tutorialMapStore.js`, `lib/__tests__/tutorialMapStore.test.js`
**Approach:** `pickTutorialParcels({ cardId, features, centre })` → `{ parcels: [{ id, role, geometry, centroid }], bbox }`; distance by centroid haversine; dedupe by id; ignore features without polygon geometry. Store: `getTutorialCard()`, `setTutorialCard(id)`, `clearTutorialCard()`, `onTutorialCard(fn)`.
**Execution note:** test-first.
**Test scenarios:** claiming picks nearest unclaimed over a nearer enemy; attack picks nearest enemy; defend prefers yours, then alliance, then fallback to nearest unused; end goal returns up to 6 nearest, fewer when fewer exist; how-to-start returns 3 distinct; a role with no match falls back to nearest unused parcel; empty features → empty parcels and null bbox; null centre → null; territories/unknown card → empty; store notifies subscribers on set and clear and unsubscribe stops notifications.
**Verification:** tests pass.

### U3. Shared map animation components

**Goal:** One implementation each of trace, pulse and capture fill.
**Requirements:** R3, R4, R5, R10, R11, R12
**Dependencies:** U2 (for card use; components themselves independent)
**Files:** create `components/map/PerimeterTraceLayer.js`, `components/map/ParcelPulseLayer.js`, `components/map/CaptureFillLayer.js`; modify `components/ChallengeMap.js` (use PerimeterTraceLayer), `components/ContestedPulseLayer.js` (becomes a thin wrapper over ParcelPulseLayer or is replaced at its call site in `screens/MapScreen.js`); extend `lib/tutorialMotion.js` + its test only if a new pure helper is needed (e.g. `blinkOpacity(t)`).
**Approach:** Each component owns its own clock (pattern: `ContestedPulseLayer`, ~12–30 fps), takes `id` prefixes so several instances can coexist, and respects `useReduceMotion` (resting frame). PerimeterTraceLayer props: `geometry`, `fraction` or `loop`, `idPrefix`. ParcelPulseLayer: `geometry`/`sourceID`+`filter`, `color`. CaptureFillLayer: `parcels`, `loop`, `onDone`.
**Patterns to follow:** `components/ContestedPulseLayer.js`, `components/ChallengeMap.js` trace layers, `lib/mapPulse.js`.
**Test scenarios:** pure timing helpers covered in `lib/__tests__/tutorialMotion.test.js` (new `blinkOpacity` if added: 1 at t=0, min mid-cycle, periodic); rendering verified on device — live claim trace unchanged visually, contested ring unchanged.
**Verification:** existing challenge trace and contested ring render as before through the shared components.

### U4. Cards animate real parcels on the map

**Goal:** MapScreen renders each card's marks on real parcels and frames them.
**Requirements:** R1–R8
**Dependencies:** U2, U3
**Files:** modify `screens/MapScreen.js`, `components/OnboardingTutorialLifecycle.js`, `components/TutorialCards.js`; delete `components/TutorialIllustration.js`; locales `locales/en.json`, `locales/ru.json` (labels: TERRITORY A/B/C, ATTACK, DEFEND)
**Approach:** Lifecycle sets the store on each card change and clears on deck end/unmount. MapScreen subscribes (Figma mode only), picks parcels from loaded `territories.features` around `lastUserCoord ?? homePin ?? fallbackCentre`, frames them with bottom padding for the sheet, and renders: how-to-start → three outlined parcels + MarkerView labels with steps/time from `territoryCardModel` stat values; claiming → PerimeterTraceLayer loop + "43%"-style label replaced by live loop percentage; attack/defend → ParcelPulseLayer red + blue with ATTACK/DEFEND MarkerView labels; end goal → CaptureFillLayer loop. On clear: remove marks and recentre on the player.
**Test scenarios:** picker/store logic in U2; on device: each card shows marks on nearby parcels; SKIP mid-deck clears marks and recentres; Reduce Motion shows resting frames.
**Verification:** emulator recording of all four animated cards on real parcels.

### U5. Capture fill replaces the success flood

**Goal:** A real claim success plays the shared capture fill on the map.
**Requirements:** R12
**Dependencies:** U3
**Files:** modify `screens/MapScreen.js` (celebration render path)
**Approach:** When `celebration.mode === 'captured'` in Figma mode, render `CaptureFillLayer` once for that geometry instead of the static fill/line flood; keep camera fly and the 3.2 s clear. `held` / `lost` and legacy mode unchanged.
**Test scenarios:** `continueToMap` already covered in `lib/__tests__` (captured mode for claim_won); on device: claim success → parcel fills green with the capture animation.
**Verification:** success path shows the capture fill.

### U6. Shared countdown sweep and TIME LEFT ring

**Goal:** One sweep component for the Ready tile and a ring beside TIME LEFT.
**Requirements:** R13
**Dependencies:** none
**Files:** create `components/CountdownSweep.js`; modify `components/ChallengeTerritoryTile.js`, `screens/ActiveClaimScreen.js` (trace layout TIME LEFT row), `screens/DemoClaimScreen.js` (same row, for parity while hidden)
**Approach:** CountdownSweep renders a clipped wedge from `wedgePath` given `until`, `windowMs`, and a `shape` (`square` with rotation for the tile, `ring` for the timer); owns the ~10 fps clock now in the tile. Tile delegates to it. TIME LEFT ring window = `walk_window_minutes` × 60 000 ending at `expiryMs`; turns danger colour when `timeLeftCritical`.
**Test scenarios:** `sweepFraction` and `wedgePath` already covered; add a case for window derived from minutes if a helper is added; on device: Ready tile unchanged; TIME LEFT ring drains clockwise.
**Verification:** both surfaces render from CountdownSweep.

---

## Scope Boundaries

- No backend changes or new parcel data; legacy layouts unchanged; iOS not run.

### Deferred to Follow-Up Work
- Native-driver Mapbox animation (style-expression based) if JS-clock layers cost frames on low-end devices.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| No parcels loaded yet when a card opens | Picker re-runs when features arrive; until then the card shows without marks |
| Many concurrent JS-clock layers | Only the active card's layers mount; clocks stop on unmount |
| Camera fights other map effects (initial centring, spine flight) | Store-driven framing marks `didInitialCenterRef` like the focus/recenter effects |
| Moving the trace into a shared layer regresses the live claim screen | Keep props identical; verify on device before commit |

---

## Sources & Research

- `screens/MapScreen.js` (ownership on features, `celebration` channel, `focusNonce`/`recenterNonce` camera effects), `components/ChallengeMap.js`, `lib/challengeScreen.js` (`perimeterTrace`, `continueToMap`), `components/ContestedPulseLayer.js`, `lib/mapPulse.js`, `lib/tutorialMotion.js`, `lib/territoryCard.js`, `lib/walkthroughFlags.js`, `components/OnboardingTutorialLifecycle.js`.
