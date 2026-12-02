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
  test('your territory is green; alliance members blue', () => {
    expect(territoryColour('yours')).toBe(hex('lime'));
    expect(territoryColour('alliance')).toBe(hex('alliance'));
    expect(territoryColour('yours')).not.toBe(territoryColour('alliance'));
  });

  test('enemy is red, unoccupied has no fill', () => {
    expect(territoryColour('enemy')).toBe(hex('enemy'));
    expect(territoryColour('unclaimed')).toBe('transparent');
    expect(territoryColour('anything-else')).toBe('transparent');
  });

  test('unoccupied edge is grey, and the selected open parcel stays grey (fill + rim)', () => {
    expect(openOutline(false)).toBe('#9FA3AA');
    expect(openOutline(true)).toBe('#9FA3AA');
    expect(TERRITORY_PALETTE.openSelectedFill).toBe(0.16);
    const [r, g, b] = TERRITORY_PALETTE.openOutline.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(24);
  });

  test('green marks your territory only: never selection, never another owner', () => {
    expect(openOutline(true)).not.toBe(hex('lime'));
    expect(['alliance', 'enemy', 'unclaimed'].map(territoryColour)).not.toContain(hex('lime'));
  });

  test('the onboarding first-claim target keeps its dashed green edge', () => {
    expect(TERRITORY_PALETTE.onboardingTarget).toBe(hex('lime'));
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

describe('claim / contest screens (Figma Artifact Page, section 4)', () => {
  const { claimTone, toneStyle, CONTESTED_DASH } = require('../territoryPalette');

  test('a claim is on unclaimed ground; a contest is enemy ground for the attacker, yours for the defender', () => {
    expect(claimTone({ mode: 'claim' })).toBe('unclaimed');
    expect(claimTone({ mode: 'contest', role: 'attacker' })).toBe('enemy');
    expect(claimTone({ mode: 'contest', role: 'defender' })).toBe('yours');
    expect(claimTone({ mode: 'contest' })).toBe('enemy');
    expect(claimTone({})).toBe('unclaimed');
  });

  test('tile / swatch colours: grey unclaimed, red enemy, green yours, blue alliance, 16% fill', () => {
    expect(toneStyle('unclaimed')).toEqual({ colour: '#9FA3AA', fillOpacity: 0.16 });
    expect(toneStyle('enemy')).toEqual({ colour: hex('enemy'), fillOpacity: 0.16 });
    expect(toneStyle('yours')).toEqual({ colour: hex('lime'), fillOpacity: 0.16 });
    expect(toneStyle('alliance')).toEqual({ colour: hex('alliance'), fillOpacity: 0.16 });
    expect(toneStyle('nonsense')).toEqual(toneStyle('unclaimed'));
  });

  test('under attack: dashed red edge, 2.6 wide, 6 / 4.8 in line-width units for Mapbox', () => {
    expect(CONTESTED_DASH.colour).toBe(hex('enemy'));
    expect(CONTESTED_DASH.width).toBe(2.6);
    expect(CONTESTED_DASH.dash[0]).toBeCloseTo(6 / 2.6, 5);
    expect(CONTESTED_DASH.dash[1]).toBeCloseTo(4.8 / 2.6, 5);
  });
});
