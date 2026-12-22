---
date: 2026-11-30
topic: territory-outline-ready-and-card
---

# Territory outline on the Ready countdown and the territory card

## Problem
Two squares still stand in for the parcel after the status/result screens moved to its real outline (`docs/brainstorms/2026-11-30-claim-status-territory-silhouette-requirements.md`):
- the Ready countdown tile ("47 SECONDS TO START") on the claim screen;
- the small swatch next to the eyebrow (UNCLAIMED / CLAIMED / enemy) on the territory card.

## Requirements
- R1. The Ready countdown tile draws the parcel's real outline in the blue gradient. The clockwise countdown sweep is clipped to that outline, and the countdown text stays centred.
- R2. The territory card swatch draws the parcel's real outline in the post-review palette (`lib/territoryPalette`):
  - selected unoccupied: blank, green outline;
  - yours or ally: blue;
  - enemy: red, keeping the flag mark.
- R3. No drawable geometry keeps today's square: the defend pop-up (which has no geometry), demo fallbacks, and parcels whose geometry can't be drawn.

## Success criteria
- On a real claim of Смолячково IV / Agara, the Ready screen and the card both show that parcel's outline, not a square.
