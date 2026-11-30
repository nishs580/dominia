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

describe('swatchStyle (territory card badge)', () => {
  const { swatchStyle } = require('../territoryPalette');

  test('selected open ground: blank with a green outline', () => {
    expect(swatchStyle('unclaimed')).toEqual({ stroke: hex('lime'), fill: 'none' });
    expect(swatchStyle(undefined)).toEqual(swatchStyle('unclaimed'));
  });

  test('yours and ally: blue outline over a soft blue fill', () => {
    const s = swatchStyle('yours');
    expect(s.stroke).toBe(hex('alliance'));
    expect(s.fill).toMatch(/^rgba\(91,123,245,0\.\d+\)$/);
    expect(swatchStyle('alliance')).toEqual(s);
  });

  test('enemy: red outline over a soft red fill', () => {
    const s = swatchStyle('enemy');
    expect(s.stroke).toBe(hex('enemy'));
    expect(s.fill).toMatch(/^rgba\(227,66,52,0\.\d+\)$/);
  });
});
