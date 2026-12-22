/**
 * lib/territoryPalette.js
 *
 * Territory colours for every map in the app, onboarding included
 * (post-review 2026-11-30):
 *
 *   yours             green        — your territory (green marks yours only)
 *   alliance          ally blue    — alliance members' territory
 *   enemy             red
 *   unclaimed         no fill, grey outline; when selected a grey fill
 *                     (16%), glow and rim — never green
 *   onboarding target dashed green edge (the first-claim parcel)
 *
 * Figma: Dominia-Temp "Artifact Page" (Map Style & Artifacts, 257:2). Values mirror
 * lib/theme.js (an ES module; this stays CommonJS for the plain-node jest
 * suite — lib/__tests__/territoryPalette.test.js keeps them in step).
 */

'use strict';

const ALLY_BLUE = '#5B7BF5'; // = colors.alliance
const ENEMY_RED = '#E34234'; // = colors.enemy
const SELECT_GREEN = '#84FF44'; // = colors.lime / colors.self

const OPEN_GREY = '#9FA3AA';

const TERRITORY_PALETTE = Object.freeze({
  yours: SELECT_GREEN,
  alliance: ALLY_BLUE,
  enemy: ENEMY_RED,
  unclaimed: 'transparent',
  openOutline: OPEN_GREY, // neutral grey edge of open ground
  openSelected: OPEN_GREY, // the selected open parcel: grey fill + glow + rim
  openSelectedFill: 0.16,
  onboardingTarget: SELECT_GREEN, // dashed edge of the first-claim parcel
});

/** Fill / rim colour for an ownership; open ground has none. */
function territoryColour(ownership) {
  if (ownership === 'yours' || ownership === 'alliance' || ownership === 'enemy') {
    return TERRITORY_PALETTE[ownership];
  }
  return TERRITORY_PALETTE.unclaimed;
}

/**
 * Territory card badge (the parcel's outline next to the eyebrow): filled in
 * the same Dominia-blue gradient as the card's old square and the Ready tile;
 * enemy ground keeps the red badge.
 * @returns {'blue'|'red'}
 */
function swatchTone(ownership) {
  return ownership === 'enemy' ? 'red' : 'blue';
}

/** Outline of open (unoccupied) ground: grey, selected or not. */
function openOutline(selected) {
  return selected ? TERRITORY_PALETTE.openSelected : TERRITORY_PALETTE.openOutline;
}

// ---- Figma Artifact Page (257:2), sections 2–4 -----------------------------

/** Under attack: the owner's fill kept, a dashed red edge — nothing else.
 *  Mapbox dash lengths are in line-width units, so 6 / 4.8 pt at width 2.6. */
const CONTESTED_DASH = Object.freeze({
  colour: ENEMY_RED,
  width: 2.6,
  dash: Object.freeze([6 / 2.6, 4.8 / 2.6]),
});

/** Whose ground a claim / contest screen is about. */
function claimTone({ mode, role } = {}) {
  if (mode === 'contest') return role === 'defender' ? 'yours' : 'enemy';
  return 'unclaimed';
}

/** Claim tiles and card swatches: the territory colour at a 16% fill under a
 *  solid outline of the same colour. */
function toneStyle(tone) {
  const colour = tone === 'enemy' ? ENEMY_RED
    : tone === 'yours' ? SELECT_GREEN
      : tone === 'alliance' ? ALLY_BLUE
        : OPEN_GREY;
  return { colour, fillOpacity: 0.16 };
}

module.exports = { TERRITORY_PALETTE, territoryColour, openOutline, swatchTone, CONTESTED_DASH, claimTone, toneStyle };
