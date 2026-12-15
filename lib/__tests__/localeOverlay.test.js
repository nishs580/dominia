/**
 * lib/__tests__/localeOverlay.test.js
 *
 * iOS copy comes from locale overlays merged over the base resources at i18n
 * init (iOS only). These tests pin the merge semantics and the overlay files'
 * integrity: an overlay key that doesn't exist in the base locale is a typo
 * that would silently never apply.
 */

const { applyLocaleOverlay } = require('../localeOverlay');

const en = require('../../locales/en.json');
const enIos = require('../../locales/en.ios.json');
const ruIos = require('../../locales/ru.ios.json');

// Keys that exist only in the overlays, by design (iOS-only UI).
const OVERLAY_ONLY_KEYS = ['activity.zeroStepsHint'];

function leafPaths(obj, prefix = []) {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? leafPaths(v, [...prefix, k])
      : [[...prefix, k].join('.')],
  );
}

function leafValues(obj) {
  return Object.values(obj).flatMap((v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? leafValues(v) : [v],
  );
}

function get(obj, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

describe('applyLocaleOverlay', () => {
  test('overrides nested leaves and keeps untouched siblings', () => {
    const base = { a: { b: 'base-b', c: 'base-c' }, d: 'base-d' };
    const merged = applyLocaleOverlay(base, { a: { b: 'ios-b' } });
    expect(merged).toEqual({ a: { b: 'ios-b', c: 'base-c' }, d: 'base-d' });
  });

  test('adds overlay-only keys', () => {
    const merged = applyLocaleOverlay({ a: { b: 'x' } }, { a: { extra: 'y' } });
    expect(merged.a).toEqual({ b: 'x', extra: 'y' });
  });

  test('does not mutate the base or the overlay', () => {
    const base = { a: { b: 'base-b' } };
    const overlay = { a: { b: 'ios-b' } };
    const baseSnapshot = JSON.parse(JSON.stringify(base));
    const overlaySnapshot = JSON.parse(JSON.stringify(overlay));
    applyLocaleOverlay(base, overlay);
    expect(base).toEqual(baseSnapshot);
    expect(overlay).toEqual(overlaySnapshot);
  });

  test('missing or empty overlay returns an equal copy of the base', () => {
    const base = { a: { b: 'x' } };
    expect(applyLocaleOverlay(base, undefined)).toEqual(base);
    expect(applyLocaleOverlay(base, {})).toEqual(base);
  });
});

describe('iOS locale overlay files', () => {
  test('every en.ios.json key exists in en.json (except overlay-only keys)', () => {
    const missing = leafPaths(enIos).filter(
      (p) => !OVERLAY_ONLY_KEYS.includes(p) && typeof get(en, p) !== 'string',
    );
    expect(missing).toEqual([]);
  });

  test('overlay-only keys are present in both overlays', () => {
    for (const p of OVERLAY_ONLY_KEYS) {
      expect(typeof get(enIos, p)).toBe('string');
      expect(typeof get(ruIos, p)).toBe('string');
    }
  });

  test('ru.ios.json has exactly the same key set as en.ios.json', () => {
    expect(leafPaths(ruIos).sort()).toEqual(leafPaths(enIos).sort());
  });

  test('no overlay string mentions Health Connect', () => {
    const offenders = [...leafValues(enIos), ...leafValues(ruIos)].filter((v) =>
      /health connect/i.test(String(v)),
    );
    expect(offenders).toEqual([]);
  });
});
