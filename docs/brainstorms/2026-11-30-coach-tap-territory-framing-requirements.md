---
date: 2026-11-30
topic: coach-tap-territory-framing
---

# Coach "tap the territory" step: frame the first-claim target

## Problem
In the B2 map coach step ("Let's capture your first territory. Tap on the territory to see its details."), the map shows no territory. When the core-loop cards end, the camera recentres on the player at street zoom (`screens/MapScreen.js` `recenter()`). The first-claim target is often about 1 km away, so it lands off-screen. Nothing reframes the camera when B2 starts. The FIRST CLAIM banner's tap-to-fly used to be the only route to it, and that banner is now hidden behind `hide_first_claim_banner`. The bubble is pinned 96 pt from the bottom, pointing up at empty map (`components/CoachMark.js` `territoryBubble`).

## Target (Figma Dominia-Temp 67:710, "02 · Tap territory")
- The target parcel sits in the upper third of the screen, whole and outlined (dashed), with a tap cue on it.
- The player's own position or parcels are visible beside it, so the player sees where they are relative to it.
- A name and distance chip ("CUBBON PARK · 1.1 KM") labels the target.
- The bubble sits just below the target, its pointer up at it.

## Requirements
- R1. When B2 starts, the camera frames the target and the player together, with the target in the upper part of the screen above the bubble. If both don't fit at a readable zoom, the target alone is framed.
- R2. The framing reruns whenever B2 begins, including after the deck's recentre, so the deck's recentre can't undo it.
- R3. The B2 bubble is anchored under the target's on-screen position (pointer up at it), not at a fixed screen offset. It is clamped inside the safe area.
- R4. The target shows its name and walking distance in a chip, as in Figma.
- R5. The target keeps a visible tap cue while B2 is up. The existing objective fill and outline count; a pulse may be reused from the shared parcel pulse layer.
- R6. Tapping the target advances to B3 exactly as today. Panning the map mid-step keeps the bubble attached to the target, or hides it while the target is off-screen.

## Scope boundaries
- Out: changing the coach step order or copy, or the B1 side-panel step.
- Out: bringing back the FIRST CLAIM banner.

## Success criteria
- On a fresh account after the core-loop cards, B2 opens with the target visible in the upper third, labelled, and the bubble pointing at it. This matches Figma 67:710 side by side on the emulator.
