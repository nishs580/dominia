---
date: 2026-11-30
topic: claim-status-territory-silhouette
---

# Claim status and result screens: the real territory shape, not a square

## Problem
After a claim is cancelled, secured or finished, the status screen ("Cancelling the Claim…", "Securing the Claim…") and the victory / defeat result show a generic rotated blue square (`components/ChallengeTerritoryTile.js`). Figma draws a square only because its mock map is a square grid. Real parcels are irregular, and the player should see the shape of the block they walked for (e.g. Agara).

## Decision
Use the parcel's real **silhouette** (its polygon outline) in place of the square, on the existing dark gradient background. The live map isn't used. The claim-success screen already does this (`components/TerritorySilhouette.js`, `lib/territoryShape.js`).

## Requirements
- R1. The status screen (securing, cancelling, and failed-to-secure with its red alert) shows the territory's silhouette in the blue treatment: a Dominia-blue gradient fill, with the existing pulse while work is pending.
- R2. Victory shows the silhouette with the lime outline and soft lime glow, plus the shield-check glyph centred on the shape.
- R3. Defeat shows the silhouette with the red outline and glow, plus the crack and broken-shield glyphs centred on the shape. The crack is clipped to the shape.
- R4. The silhouette keeps the parcel's true proportions and fits the same footprint the square used, so the surrounding layout (name, caption, buttons) doesn't move.
- R5. When the geometry is missing or can't be drawn, the screen falls back to today's square. It never shows an empty slot.
- R6. Applies wherever these two components render: the real claim, defend and contest flows (`screens/ActiveClaimScreen.js`) and the flag-hidden demo claim.

## Scope boundaries
- Out: the Ready countdown square ("55 seconds to start") and its sweep stay as they are.
- Out: the live map backdrop.

## Success criteria
- Cancelling a claim on Agara shows Agara's outline in blue, and a victory or defeat shows the same outline in lime or red, on the Nothing phone.
