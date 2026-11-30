/**
 * lib/territoryPalette.js
 *
 * Territory colours for every map in the app, onboarding included
 * (post-review 2026-11-30):
 *
 *   yours, alliance   ally blue    — your ground and your alliance's
 *   enemy             red
 *   unclaimed         no fill, grey outline; a green outline when selected
 *
 * Green marks the selected open parcel only, never ownership. Values mirror
 * lib/theme.js (an ES module; this stays CommonJS for the plain-node jest
 * suite — lib/__tests__/territoryPalette.test.js keeps them in step).
 */

'use strict';

const ALLY_BLUE = '#5B7BF5'; // = colors.alliance
const ENEMY_RED = '#E34234'; // = colors.enemy
const SELECT_GREEN = '#84FF44'; // = colors.lime

const TERRITORY_PALETTE = Object.freeze({
  yours: ALLY_BLUE,
  alliance: ALLY_BLUE,
  enemy: ENEMY_RED,
  unclaimed: 'transparent',
  openOutline: '#9FA3AA', // neutral grey edge of open ground
  openSelected: SELECT_GREEN,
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

/** Outline of open (unoccupied) ground: grey, green when selected. */
function openOutline(selected) {
  return selected ? TERRITORY_PALETTE.openSelected : TERRITORY_PALETTE.openOutline;
}

module.exports = { TERRITORY_PALETTE, territoryColour, openOutline, swatchTone };
