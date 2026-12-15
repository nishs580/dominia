---
title: "fix: frame the first-claim target in the coach tap-territory step"
type: fix
date: 2026-11-30
origin: docs/brainstorms/2026-11-30-coach-tap-territory-framing-requirements.md
---

# fix: frame the first-claim target in the coach tap-territory step

## Summary
When coach step B2 starts, fit the camera to the first-claim target, plus the player when they're close enough, in the upper part of the screen. Anchor the bubble under the target's projected position and label the target with a name and distance chip, as in Figma 67:710 (see origin).

## Key Technical Decisions
- **Pure framing and placement math lives in `lib/coachFraming.js`** (CommonJS, unit-tested). MapScreen only wires the camera and projection.
- **Include the player only within `COACH_FRAME_MAX_SPAN_M` (2.5 km) of the target**, so a distant home pin doesn't zoom the map out to city scale.
- **Reuse `boundsFromBbox` (minimum span) and `bboxOf`** from the tutorial modules.
- **Fit padding:** top clears the HUD and search; bottom about 45% of the window, so the target sits above the bubble.
- **The anchor is the projected south-centre of the target's bbox.** It's read with `MapView.getPointInView` (dp on Android) once the fit settles, and again on camera changes while B2 is up. When the point is off-screen, the bubble falls back to its old fixed position.
- **The chip is a MarkerView at the bbox's north-east corner**, showing `name · distance` (reusing `formatWalkDistance`).

## Implementation Units

### U1. coachFraming helpers
**Files:** `lib/coachFraming.js`, `lib/__tests__/coachFraming.test.js`
**Approach:** Three helpers:
- `coachFrameBounds({ geometry, player })` returns `{ ne, sw }` or null;
- `coachFitPadding(winH)`;
- `coachBubblePlacement({ point, winW, winH })` returns `{ top, pointerLeft }` or null.

**Test scenarios:**
- A target with a near player gives bounds containing both.
- A far player (more than 2.5 km away) gives target-only bounds.
- A missing or NaN player gives the target only.
- No geometry gives null.
- A tiny parcel is grown to the minimum span.
- The bubble sits a gap below the point.
- The bubble's top is clamped above the bottom footer and below the HUD.
- The pointer is clamped inside the bubble's width.
- A point off-screen, or null, gives null.

### U2. Wire into MapScreen and CoachMark
**Files:** `screens/MapScreen.js`, `components/CoachMark.js`, `locales/en.json`, `locales/ru.json`
**Approach:**
- On entering B2 with a target, call `fitBounds`, then measure the anchor after the fit and re-measure on camera changes during B2.
- Pass the `anchor` to CoachMark. The tapTerritory bubble uses an absolute `top`, and the pointer's horizontal offset comes from the anchor.
- Render the chip MarkerView during B2.

**Test expectation:** none beyond U1 (RN wiring); verified on device against Figma 67:710.
