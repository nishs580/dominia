const {
  DEMO_DISTANCE_M,
  DEMO_WINDOW_MIN,
  DEMO_ARM_S,
  STRIDE_M,
  MAX_JUMP_M,
  initialDemoState,
  demoReducer,
  demoProgress,
  demoTerritory,
  stepDistance,
  pathStep,
} = require('../demoClaim');

const T0 = 1_000_000;
const play = (events, s = initialDemoState()) => events.reduce(demoReducer, s);

describe('demo constants', () => {
  test('match the Figma pop-up: 5 m in 10 min, 59 s to start', () => {
    expect(DEMO_DISTANCE_M).toBe(5);
    expect(DEMO_WINDOW_MIN).toBe(10);
    expect(DEMO_ARM_S).toBe(59);
  });
});

describe('demoReducer', () => {
  test('popup → ready on START CLAIMING with a 59 s deadline', () => {
    const s = play([{ type: 'START_CLAIMING', now: T0 }]);
    expect(s.phase).toBe('ready');
    expect(s.armExpiresAt).toBe(T0 + DEMO_ARM_S * 1000);
  });

  test('START WALK opens a 10 minute window', () => {
    const s = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 + 5000 }]);
    expect(s.phase).toBe('walking');
    expect(s.windowExpiresAt).toBe(T0 + 5000 + DEMO_WINDOW_MIN * 60000);
    expect(s.metres).toBe(0);
  });

  test('the countdown running out starts the walk by itself', () => {
    const s = play([
      { type: 'START_CLAIMING', now: T0 },
      { type: 'ARM_TICK', now: T0 + 30000 },
    ]);
    expect(s.phase).toBe('ready');
    const s2 = demoReducer(s, { type: 'ARM_TICK', now: T0 + DEMO_ARM_S * 1000 });
    expect(s2.phase).toBe('walking');
  });

  test('distance below 5 m keeps walking; 5 m secures', () => {
    const walking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }]);
    const almost = demoReducer(walking, { type: 'DISTANCE', metres: 4.9 });
    expect(almost.phase).toBe('walking');
    expect(demoProgress(almost)).toBeCloseTo(0.98);
    const done = demoReducer(almost, { type: 'DISTANCE', metres: 5 });
    expect(done.phase).toBe('securing');
    expect(demoProgress(done)).toBe(1);
  });

  test('distance never goes backwards', () => {
    const walking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }, { type: 'DISTANCE', metres: 3 }]);
    expect(demoReducer(walking, { type: 'DISTANCE', metres: 1 }).metres).toBe(3);
    expect(demoReducer(walking, { type: 'DISTANCE', metres: NaN }).metres).toBe(3);
  });

  test('cancel asks first; continue keeps progress; confirm cancels', () => {
    const walking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }, { type: 'DISTANCE', metres: 2 }]);
    const asking = demoReducer(walking, { type: 'CANCEL' });
    expect(asking.phase).toBe('confirmCancel');
    const kept = demoReducer(asking, { type: 'KEEP' });
    expect(kept.phase).toBe('walking');
    expect(kept.metres).toBe(2);
    expect(demoReducer(asking, { type: 'CONFIRM_CANCEL' }).phase).toBe('cancelling');
  });

  test('distance keeps counting behind the cancel dialog', () => {
    const asking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }, { type: 'CANCEL' }]);
    expect(demoReducer(asking, { type: 'DISTANCE', metres: 2 }).metres).toBe(2);
  });

  test('the window running out fails the demo', () => {
    const walking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }]);
    expect(demoReducer(walking, { type: 'WINDOW_TICK', now: T0 + 1000 }).phase).toBe('walking');
    expect(demoReducer(walking, { type: 'WINDOW_TICK', now: T0 + DEMO_WINDOW_MIN * 60000 }).phase).toBe('failed');
  });

  test('status screens finish: securing → claimed → done, cancelling → done', () => {
    const securing = play([
      { type: 'START_CLAIMING', now: T0 },
      { type: 'START_WALK', now: T0 },
      { type: 'DISTANCE', metres: 6 },
    ]);
    const claimed = demoReducer(securing, { type: 'STATUS_DONE' });
    expect(claimed.phase).toBe('claimed');
    expect(demoReducer(claimed, { type: 'STATUS_DONE' }).phase).toBe('done');
    const cancelling = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }, { type: 'CANCEL' }, { type: 'CONFIRM_CANCEL' }]);
    expect(demoReducer(cancelling, { type: 'STATUS_DONE' }).phase).toBe('done');
  });

  test('close from the pop-up, ready or failed ends the demo', () => {
    expect(play([{ type: 'CLOSE' }]).phase).toBe('done');
    expect(play([{ type: 'START_CLAIMING', now: T0 }, { type: 'CLOSE' }]).phase).toBe('done');
    const failed = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }, { type: 'WINDOW_TICK', now: T0 + 1e9 }]);
    expect(demoReducer(failed, { type: 'CLOSE' }).phase).toBe('done');
  });

  test('close while walking asks to cancel instead', () => {
    const walking = play([{ type: 'START_CLAIMING', now: T0 }, { type: 'START_WALK', now: T0 }]);
    expect(demoReducer(walking, { type: 'CLOSE' }).phase).toBe('confirmCancel');
  });

  test('events in the wrong phase are ignored', () => {
    const popup = initialDemoState();
    for (const type of ['START_WALK', 'DISTANCE', 'CANCEL', 'KEEP', 'CONFIRM_CANCEL', 'STATUS_DONE', 'ARM_TICK', 'WINDOW_TICK']) {
      expect(demoReducer(popup, { type, now: T0, metres: 10 })).toBe(popup);
    }
    const done = play([{ type: 'CLOSE' }]);
    expect(demoReducer(done, { type: 'START_CLAIMING', now: T0 })).toBe(done);
  });
});

describe('demoTerritory', () => {
  test('a closed square ring north of the player', () => {
    const centre = { lat: 12.97, lng: 77.59 };
    const geo = demoTerritory(centre);
    expect(geo.type).toBe('Polygon');
    const ring = geo.coordinates[0];
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    for (const [, lat] of ring) expect(lat).toBeGreaterThan(centre.lat);
    expect(demoTerritory({ lat: NaN, lng: 1 })).toBeNull();
  });
});

describe('distance helpers', () => {
  test('steps convert at the stride length', () => {
    expect(stepDistance(7)).toBeCloseTo(7 * STRIDE_M);
    expect(stepDistance(-3)).toBe(0);
    expect(stepDistance(undefined)).toBe(0);
  });

  test('a GPS step adds the hop, ignoring jumps and bad fixes', () => {
    const a = { lat: 12.97, lng: 77.59 };
    const b = { lat: 12.97 + 2 / 111320, lng: 77.59 }; // ~2 m north
    expect(pathStep(a, b)).toBeCloseTo(2, 0);
    const far = { lat: 12.97 + (MAX_JUMP_M + 20) / 111320, lng: 77.59 };
    expect(pathStep(a, far)).toBe(0);
    expect(pathStep(null, b)).toBe(0);
    expect(pathStep(a, { lat: NaN, lng: 1 })).toBe(0);
  });
});
