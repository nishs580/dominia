const {
  PERIMETER_LOOP_MS,
  FILL_STEP_MS,
  FILL_HOLD_MS,
  BLINK_MS,
  BLINK_MIN_OPACITY,
  perimeterHead,
  blinkOpacity,
  fillStep,
  sweepFraction,
  wedgePath,
} = require('../tutorialMotion');

describe('perimeterHead', () => {
  test('starts at 0, reaches the end of the loop, and wraps', () => {
    expect(perimeterHead(0)).toBe(0);
    expect(perimeterHead(PERIMETER_LOOP_MS - 1)).toBeGreaterThan(0.99);
    expect(perimeterHead(PERIMETER_LOOP_MS)).toBe(0);
    expect(perimeterHead(PERIMETER_LOOP_MS * 2.5)).toBeCloseTo(perimeterHead(PERIMETER_LOOP_MS * 0.5), 6);
  });

  test('only moves forward within a loop', () => {
    let last = -1;
    for (let t = 0; t < PERIMETER_LOOP_MS; t += 50) {
      const v = perimeterHead(t);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  test('bad input holds the start', () => {
    expect(perimeterHead(NaN)).toBe(0);
    expect(perimeterHead(-100)).toBe(0);
  });
});

describe('fillStep', () => {
  test('fills one tile per step, holds full, then resets', () => {
    expect(fillStep(0, 6)).toBe(0);
    expect(fillStep(FILL_STEP_MS, 6)).toBe(1);
    expect(fillStep(FILL_STEP_MS * 3 + 10, 6)).toBe(3);
    expect(fillStep(FILL_STEP_MS * 6, 6)).toBe(6);
    expect(fillStep(FILL_STEP_MS * 6 + FILL_HOLD_MS - 1, 6)).toBe(6);
    expect(fillStep(FILL_STEP_MS * 6 + FILL_HOLD_MS, 6)).toBe(0);
  });

  test('no tiles or bad time is 0', () => {
    expect(fillStep(1000, 0)).toBe(0);
    expect(fillStep(NaN, 6)).toBe(0);
  });
});

describe('sweepFraction', () => {
  const windowMs = 60000;
  const armExpiresAt = 1_000_000 + windowMs;

  test('0 at the start, half way, and 1 at or past the deadline', () => {
    expect(sweepFraction({ now: 1_000_000, armExpiresAt, windowMs })).toBe(0);
    expect(sweepFraction({ now: 1_030_000, armExpiresAt, windowMs })).toBeCloseTo(0.5);
    expect(sweepFraction({ now: armExpiresAt, armExpiresAt, windowMs })).toBe(1);
    expect(sweepFraction({ now: armExpiresAt + 5000, armExpiresAt, windowMs })).toBe(1);
  });

  test('a deadline further out than the window clamps to 0', () => {
    expect(sweepFraction({ now: 0, armExpiresAt: windowMs * 3, windowMs })).toBe(0);
  });

  test('missing or invalid deadline shows no sweep', () => {
    expect(sweepFraction({ now: 1, armExpiresAt: null, windowMs })).toBe(0);
    expect(sweepFraction({ now: 1, armExpiresAt: 'soon', windowMs })).toBe(0);
    expect(sweepFraction({ now: 1, armExpiresAt, windowMs: 0 })).toBe(0);
  });

  test('accepts ISO strings', () => {
    const iso = new Date(armExpiresAt).toISOString();
    expect(sweepFraction({ now: 1_030_000, armExpiresAt: iso, windowMs })).toBeCloseTo(0.5);
  });
});

describe('wedgePath', () => {
  test('empty at 0', () => {
    expect(wedgePath(50, 50, 40, 0)).toBe('');
  });

  test('a full turn draws a whole circle', () => {
    const d = wedgePath(50, 50, 40, 1);
    expect(d).toMatch(/^M ?50[ ,]10/);
    expect((d.match(/A/g) || []).length).toBe(2);
  });

  test('a quarter ends at 3 o\'clock (clockwise from 12)', () => {
    const d = wedgePath(50, 50, 40, 0.25);
    expect(d.startsWith('M50,50 L50,10 A40,40 0 0 1 90,50')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });

  test('past half uses the large arc', () => {
    expect(wedgePath(50, 50, 40, 0.75)).toContain('A40,40 0 1 1 10,50');
  });
});

describe('blinkOpacity', () => {
  test('fully visible at the start of each cycle', () => {
    expect(blinkOpacity(0)).toBe(1);
    expect(blinkOpacity(BLINK_MS)).toBeCloseTo(1, 6);
  });

  test('dims to the minimum mid-cycle', () => {
    expect(blinkOpacity(BLINK_MS / 2)).toBeCloseTo(BLINK_MIN_OPACITY, 6);
    expect(BLINK_MIN_OPACITY).toBeGreaterThan(0);
    expect(BLINK_MIN_OPACITY).toBeLessThan(1);
  });

  test('is periodic and stays within range', () => {
    expect(blinkOpacity(BLINK_MS * 3.25)).toBeCloseTo(blinkOpacity(BLINK_MS * 0.25), 6);
    for (let t = 0; t < BLINK_MS * 2; t += 37) {
      const v = blinkOpacity(t);
      expect(v).toBeGreaterThanOrEqual(BLINK_MIN_OPACITY - 1e-9);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  test('bad input shows the head steady', () => {
    expect(blinkOpacity(NaN)).toBe(1);
    expect(blinkOpacity(-50)).toBe(1);
    expect(blinkOpacity(undefined)).toBe(1);
  });
});
