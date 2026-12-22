---
title: "feat: territory outline on the Ready countdown and the territory card"
type: feat
date: 2026-11-30
origin: docs/brainstorms/2026-11-30-territory-outline-ready-and-card-requirements.md
---

# feat: territory outline on the Ready countdown and the territory card

## Key Technical Decisions
- **Reuse `lib/territoryShape`.** `tileShapePath` already fits a parcel to a box. Add a `swatch` padding variant and a pure `swatchStyle(ownership)` in `lib/territoryPalette`, so the colour rule is unit-tested.
- **The sweep clips to any path.** `CountdownSweep`'s square mode accepts `clipD` (an SVG path) as an alternative to `points`. `ChallengeTerritoryTile` stops ignoring the geometry when it's swept.

## Implementation Units

### U1. Swatch colours and shape (pure)
**Files:** `lib/territoryPalette.js`, `lib/territoryShape.js`, and their tests.
**Test scenarios:**
- `swatchStyle`: unclaimed gives a green stroke and no fill; yours and alliance give a blue stroke with a soft blue fill; enemy gives a red stroke with a soft red fill; an unknown ownership is treated as unclaimed.
- `tileShapePath(…, 'swatch')` fits the shape with the swatch padding.

### U2. Ready tile and card swatch wiring
**Files:**
- `components/CountdownSweep.js`
- `components/ChallengeTerritoryTile.js`
- `components/TerritoryCard.js`
- `screens/ActiveClaimScreen.js`
- `screens/DemoClaimScreen.js`

**Approach:**
- The Ready tile receives `geojson={territoryGeojson}`.
- `TerritorySwatch` takes `geojson` and `ownership`, and draws the path; without one it falls back to the square.
- `TerritoryCard` passes `territory.geometry`.

**Test expectation:** none beyond U1; verified on the emulator.
