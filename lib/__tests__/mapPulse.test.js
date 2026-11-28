/**
 * lib/__tests__/mapPulse.test.js
 *
 * Shared map pulse (plan 2026-11-28-003 U1): the challenge player dot sizes
 * from Figma and the attacked-territory pulse ring curve.
 */

const { PULSE_MS, PLAYER_DOT, RIM_WIDTH, RING_MAX_WIDTH, ringFrame } = require('../mapPulse');

describe('mapPulse', () => {
  test('player dot matches the Figma progress-dot boards', () => {
    expect(PLAYER_DOT.size).toBe(20);
    expect(PLAYER_DOT.halo).toBe(36);
    expect(PLAYER_DOT.haloOpacity).toBe(0.25);
    expect(PLAYER_DOT.stroke).toBeCloseTo(2.8, 1);
  });

  test('cadence is the ambient 2000 ms', () => {
    expect(PULSE_MS).toBe(2000);
  });

  test('ring starts on the rim at full strength and ends wide and invisible', () => {
    const start = ringFrame(0);
    const end = ringFrame(1);
    expect(start.width).toBe(RIM_WIDTH);
    expect(start.opacity).toBeGreaterThan(0.6);
    expect(end.width).toBe(RING_MAX_WIDTH);
    expect(end.opacity).toBe(0);
  });

  test('ring grows and fades monotonically', () => {
    const frames = [0, 0.25, 0.5, 0.75, 1].map((t) => ringFrame(t));
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].width).toBeGreaterThan(frames[i - 1].width);
      expect(frames[i].opacity).toBeLessThan(frames[i - 1].opacity);
    }
  });

  test('out-of-range progress clamps to the ends; NaN rests', () => {
    expect(ringFrame(-1)).toEqual(ringFrame(0));
    expect(ringFrame(2)).toEqual(ringFrame(1));
    expect(ringFrame(Number.NaN).opacity).toBe(0);
  });

  test('reduce motion keeps the ring hidden at any progress', () => {
    for (const t of [0, 0.3, 1]) {
      const f = ringFrame(t, { reduceMotion: true });
      expect(f.opacity).toBe(0);
      expect(f.width).toBe(RIM_WIDTH);
    }
  });
});
