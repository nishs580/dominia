/**
 * Map territory colours (post-review, 2026-11-30): one palette for every map
 * in the app, onboarding included.
 *   yours + alliance  blue      enemy  red
 *   unoccupied        no fill, grey outline; green outline when selected
 */
const fs = require('fs');
const path = require('path');
const { TERRITORY_PALETTE, territoryColour, openOutline } = require('../territoryPalette');

const theme = fs.readFileSync(path.join(__dirname, '..', 'theme.js'), 'utf8');
const hex = (name) => (theme.match(new RegExp(`\\b${name}:\\s*'(#[0-9A-Fa-f]{6})'`)) || [])[1];

describe('territory palette', () => {
  test('your territories and your alliance\'s share the ally blue', () => {
    expect(territoryColour('yours')).toBe(territoryColour('alliance'));
    expect(territoryColour('alliance')).toBe(hex('alliance'));
  });

  test('enemy is red, unoccupied has no fill', () => {
    expect(territoryColour('enemy')).toBe(hex('enemy'));
    expect(territoryColour('unclaimed')).toBe('transparent');
    expect(territoryColour('anything-else')).toBe('transparent');
  });

  test('unoccupied outline is grey, and green only when selected', () => {
    expect(openOutline(false)).toBe(TERRITORY_PALETTE.openOutline);
    expect(openOutline(true)).toBe(hex('lime'));
    expect(TERRITORY_PALETTE.openOutline).not.toBe(hex('lime'));
    // grey: r, g and b within a narrow band of each other
    const [r, g, b] = TERRITORY_PALETTE.openOutline.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(24);
  });

  test('green never marks ownership', () => {
    const owners = ['yours', 'alliance', 'enemy'].map(territoryColour);
    expect(owners).not.toContain(hex('lime'));
  });
});

describe('swatchTone (territory card badge)', () => {
  const { swatchTone } = require('../territoryPalette');

  test('the badge is the same Dominia blue as the card and Ready tile for open, yours and ally ground', () => {
    expect(swatchTone('unclaimed')).toBe('blue');
    expect(swatchTone(undefined)).toBe('blue');
    expect(swatchTone('yours')).toBe('blue');
    expect(swatchTone('alliance')).toBe('blue');
  });

  test('enemy ground keeps the red badge', () => {
    expect(swatchTone('enemy')).toBe('red');
  });
});
