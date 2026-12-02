---
date: 2026-11-28
topic: figma-refinement-comments
---

# Figma `#refinement` comments — requirements

## Problem Frame

Six unresolved `#refinement` comments on the Dominia-Temp design page (node 10-3113) call out places where the app is static or incomplete against the design: the onboarding Daily Rewards screen, three of the core-loop "how it works" cards, the challenge Ready screen, and the missing post-onboarding demo claim. Figma is the source of truth; these close the gap.

| ID | Board / screen | Comment (paraphrased) |
|----|----------------|-----------------------|
| R1 | Core loop · rewards · `01 Daily rewards` | Screen is missing the interaction; the player is not given the Gold |
| R2 | Core loop · how it works · `02 Claiming territory` | The green border blinker should travel round the territory perimeter |
| R3 | Core loop · how it works · `03 Attack or defend` | The territories should pulse |
| R4 | Core loop · how it works · `04 End goal` | The territories fill green one by one, as if being captured |
| R5 | Challenge flow · `03 Ready to claim` | The countdown animation is missing; the tile background sweeps clockwise |
| R6 | Challenge flow (whole board) | After onboarding the player goes through a dummy claim, then lands on their location |

## Requirements

**Daily reward (R1)**
- R1.1 Tapping TAP TO COLLECT awards the Gold at once (the claim is sent on tap, not deferred to the home-pin save).
- R1.2 The tap plays a visible collect moment — the biscuits pop and a `+N GOLD` count-up shows — before onboarding moves on.
- R1.3 A failed claim says so and offers retry or skip; it never blocks onboarding.

**How-it-works cards (R2–R4)**
- R2.1 The claiming, attack/defend and end-goal cards show their board illustration above the sheet, over the map.
- R2.2 Claiming: a tilted territory with a percentage and step count; a green progress line with a glowing head travels round the perimeter, looping.
- R3.1 Attack/defend: the red ATTACK tile and blue DEFEND tile, each pulsing on the shared 2000 ms map cadence.
- R4.1 End goal: a cluster of tiles that fill green one after another, then reset and repeat.
- R2.3 Reduce Motion shows each illustration's resting frame with no movement.

**Ready countdown (R5)**
- R5.1 On the Ready screen a lighter-blue sweep turns clockwise over the countdown tile, completing one turn over the arm window, so the remaining time reads as the unswept part.

**Demo claim (R6)**
- R6.1 After the core-loop cards end (NEXT on the last card, or SKIP), the player gets the demo challenge: a territory pop-up next to them reading "This is a demo challenge, so completing it won't claim the territory", 5 m, 10 min.
- R6.2 The demo runs the real challenge screens in order — pop-up, Ready (59 s countdown), claiming with live %, Securing the claim, Territory claimed — and the cancel path (Cancel claim? → Cancelling the claim).
- R6.3 It is app-only: no backend calls, no Gold spent or awarded, no territory owned. Distance comes from the device's own steps/GPS.
- R6.4 Completing, cancelling or closing the demo returns to the map centred on the player's location.
- R6.5 The demo is offered once per player per device, the same as the card deck.

## Success Criteria
- Each of the six comments can be resolved by pointing at a recording of the build.
- An E2E pass on the Android emulator walks onboarding → daily reward → cards → demo claim → map, recorded as video.

## Scope Boundaries
- No backend changes; production is not redeployed.
- Android verifies on device; iOS gets the same JS but isn't run here.
- The legacy (`legacy_tabs` on) flows are unchanged.

## Key Decisions
- **Demo is app-only.** It ships without a backend deploy and cannot touch the economy (user choice).
- **Demo follows the cards.** The cards explain the loop; the demo lets the player try it (user choice).
- **Reward claims on tap.** Before the home pin saves, the server dates the claim in its default timezone; its 12-hour guard still blocks a second claim, so the only cost is that day 1 may be dated off by a few hours.

## Outstanding Questions
- Deferred to planning: how the demo reuses `ActiveClaimScreen` (a demo mode vs. a slim dedicated screen).
- Deferred to planning: whether the emulator can produce 5 m of distance (GPS route injection) for the full-walk recording.
