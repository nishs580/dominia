---
date: 2026-11-30
topic: core-loop-on-real-map
---

# Core-loop cards on the real map, demo claim hidden, shared map animations — requirements

## Problem Frame

The core-loop "how it works" cards (Figma board 62-2) now draw standalone illustrations above the sheet. The board's intent is that the explanation happens on the player's own map: real parcels near them get marked and animated. The post-onboarding demo challenge (board 74-2) should not run in onboarding for now. The map and countdown animations should be single shared pieces, so the cards teach exactly what the player later sees in real claims, attacks and defences.

## Requirements

**Cards on the real map**
- R1. While a core-loop card is up, the live map behind the sheet frames that card's parcels above the sheet; the standalone card illustrations are removed.
- R2. How to start: three nearby parcels are marked TERRITORY A / B / C, each labelled with its steps to claim and time limit.
- R3. Claiming: the nearest unclaimed parcel shows the lime line travelling round its real border with a blinking head, looping.
- R4. Attack or defend: the nearest enemy parcel pulses red with an ATTACK label; a nearby parcel pulses blue with a DEFEND label, presented as the player's for the tutorial only.
- R5. End goal: the 4–6 parcels around the player fill green one by one, hold, and repeat.
- R6. Parcel choice is nearest by role; a role with no parcel in view falls back to the nearest parcel of any kind.
- R7. When the deck ends (NEXT on the last card or SKIP), the map returns to the player's position and all tutorial marks clear.
- R8. Reduce Motion shows each card's resting frame on the same parcels.

**Demo claim hidden**
- R9. The post-onboarding demo challenge no longer opens after the deck; it stays in the app behind a flag that is off.

**Shared animations used across the app**
- R10. Perimeter trace: the claiming card and the real claim / attack / defend screens use the same trace animation (moving lime head that blinks).
- R11. Parcel pulse: the attack/defend card and the main map's under-attack ring use the same pulse.
- R12. Capture fill: when a real claim succeeds, the claimed parcel fills green on the map with the end-goal card's capture animation.
- R13. Countdown sweep: the Ready tile and a new indicator beside the challenge TIME LEFT use the same clockwise sweep.

## Success Criteria
- Each card's animation plays on real parcels near the player on the Android emulator.
- No demo challenge appears after onboarding.
- Each shared animation has one implementation, used by every surface listed in R10–R13.

## Scope Boundaries
- No backend changes; no new parcel data.
- Legacy (`legacy_tabs` on) layouts unchanged.
- iOS shares the code but is not run in this pass.

## Key Decisions
- **Nearest by role, with fallback (user choice).** Always available, even for a new player with no territory.
- **Replace, not add (user choice).** The standalone illustrations shipped only on this branch; removing them avoids two versions of the same lesson.
- **Hide via a flag, don't delete.** Matches the project rule that app-only features are gated, never deleted.

## Dependencies / Assumptions
- Map parcels already carry ownership (yours / alliance / enemy / unclaimed) and the live claim screen already draws a perimeter trace for a real parcel — both reused.
- "Steps to claim" and "time limit" for How-to-start labels come from the same rules the territory pop-up already uses.

## Outstanding Questions
- Deferred to planning: how the card deck (a modal over the map) tells the map which parcels to mark.
- Deferred to planning: the TIME LEFT sweep's exact form (ring or bar) within the existing challenge chrome.
