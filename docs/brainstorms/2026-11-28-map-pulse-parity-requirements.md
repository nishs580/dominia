---
date: 2026-11-28
topic: map-pulse-parity
---

# Map pulse parity with Dominia-Temp

## Problem

Dominia-Temp Page 2 shows two pulsing map marks the app draws static or differently:

- **Player progress dot** on every challenge board (01 Challenge started, Claiming, Walking 1/50/80%, Cancel claim, Attacking, Defending; iOS and Android): 20pt lime dot, 2.8pt black stroke, 36pt lime halo at 25% that pulses (Android boards 17pt / 30pt). The app's trace-mode challenge map draws a 13pt dot with a 1.5pt stroke and a static 24pt halo at 22%.
- **Attacked territory** on the main map behind the defend pop-up (07 Solo defend, 08 Alliance defend): solid red rim (~4.5pt), red inner glow, and a red alert-pulse ring that grows out from the rim and fades. The app draws marching red dashes over an ink casing.

## Requirements

- **R1** The challenge-map player dot matches Figma size and stroke, and its halo pulses continuously, on every challenge screen that uses the Dominia-Temp map (claim, walking, cancel dialog, attack, defend).
- **R2** Attacked territories on the main map (Figma mode) show the solid red rim, the inner red glow and a repeating pulse ring instead of marching dashes.
- **R3** One shared pulse cadence for both marks, consistent with the app's ambient 2000 ms pulse.
- **R4** Reduce Motion on: both marks render static (halo/ring at rest).
- **R5** Legacy mode (`legacy_tabs` on) keeps today's marching dashes and legacy challenge puck unchanged.

## Success criteria

- On device, the challenge dot visibly pulses and matches the Figma boards' proportions.
- A contested territory on the main map shows a solid red rim with a pulsing ring, matching the defend boards.

## Scope boundaries

- No "you are here" dot on the main map (not in Figma).
- No change to the legacy challenge map or the defend pop-up card itself.
