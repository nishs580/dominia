const {
  COACH_FRAME_MAX_SPAN_M,
  coachFrameBounds,
  coachFitPadding,
  coachBubblePlacement,
  coachChipCoordinate,
  coachAnchorCoordinate,
} = require('../coachFraming');

const M = 1 / 111320; // ~1 m of latitude in degrees
const C = { lat: 12.97, lng: 77.59 };

// A square parcel `size` m across whose centre is `north` m north of C.
function square(north = 0, size = 100) {
  const lat = C.lat + north * M;
  const d = (size / 2) * M;
  return {
    type: 'Polygon',
    coordinates: [[[C.lng - d, lat - d], [C.lng + d, lat - d], [C.lng + d, lat + d], [C.lng - d, lat + d], [C.lng - d, lat - d]]],
  };
}

const contains = (b, [lng, lat]) => lng >= b.sw[0] && lng <= b.ne[0] && lat >= b.sw[1] && lat <= b.ne[1];

describe('coachFrameBounds', () => {
  test('a nearby player is framed together with the target', () => {
    const geometry = square(200);
    const player = { lng: C.lng, lat: C.lat };
    const b = coachFrameBounds({ geometry, player });
    expect(contains(b, [player.lng, player.lat])).toBe(true);
    expect(contains(b, [C.lng, C.lat + 200 * M])).toBe(true);
  });

  test('a target 1.3 km away is framed on its own, zoomed in (Figma 1273:2 item 6)', () => {
    const geometry = square(1300, 300);
    const b = coachFrameBounds({ geometry, player: { lng: C.lng, lat: C.lat } });
    expect(contains(b, [C.lng, C.lat])).toBe(false);
    // The frame is about the parcel's size (or the 0.004° minimum), not 1.3 km+.
    expect(b.ne[1] - b.sw[1]).toBeLessThan(0.0045);
  });

  test('a player beyond the max span is left out: the target alone is framed', () => {
    const geometry = square(COACH_FRAME_MAX_SPAN_M + 2000);
    const b = coachFrameBounds({ geometry, player: { lng: C.lng, lat: C.lat } });
    expect(contains(b, [C.lng, C.lat])).toBe(false);
    expect(contains(b, [C.lng, C.lat + (COACH_FRAME_MAX_SPAN_M + 2000) * M])).toBe(true);
  });

  test('missing or bad player frames the target only', () => {
    const geometry = square(1000);
    for (const player of [null, undefined, { lng: NaN, lat: 1 }, { lng: 'x', lat: 'y' }]) {
      const b = coachFrameBounds({ geometry, player });
      expect(b).not.toBeNull();
      expect(contains(b, [C.lng, C.lat])).toBe(false);
    }
  });

  test('a tiny parcel is grown to a readable minimum span', () => {
    const b = coachFrameBounds({ geometry: square(0, 10), player: null });
    expect(b.ne[1] - b.sw[1]).toBeGreaterThanOrEqual(0.004 - 1e-12);
    expect(b.ne[0] - b.sw[0]).toBeGreaterThanOrEqual(0.004 - 1e-12);
  });

  test('no usable geometry gives null', () => {
    expect(coachFrameBounds({ geometry: null, player: C })).toBeNull();
    expect(coachFrameBounds({ geometry: { type: 'Point', coordinates: [1, 2] }, player: C })).toBeNull();
  });
});

describe('coachFitPadding', () => {
  test('clears the HUD on top, the side rail on the right, and leaves the lower ~45% for the bubble', () => {
    const [top, right, bottom, left] = coachFitPadding(800);
    expect(top).toBeGreaterThanOrEqual(140);
    expect(bottom).toBe(360);
    expect(right).toBeGreaterThanOrEqual(72);
    expect(right).toBeGreaterThan(left);
  });
});

describe('coach anchor and chip coordinates', () => {
  test('anchor is the south-centre of the target, chip the north-centre', () => {
    const geometry = square(0, 100);
    const [alng, alat] = coachAnchorCoordinate(geometry);
    const [clng, clat] = coachChipCoordinate(geometry);
    expect(alng).toBeCloseTo(C.lng, 9);
    expect(alat).toBeLessThan(C.lat);
    expect(clng).toBeCloseTo(C.lng, 9);
    expect(clat).toBeGreaterThan(C.lat);
    expect(coachAnchorCoordinate(null)).toBeNull();
    expect(coachChipCoordinate(null)).toBeNull();
  });
});

describe('coachBubblePlacement', () => {
  const win = { winW: 400, winH: 800 };

  test('sits a small gap below the target point, pointer under it', () => {
    const p = coachBubblePlacement({ point: [200, 300], ...win });
    expect(p.top).toBe(312);
    // bubble spans 32..368; pointer is 16 wide, centred on x=200
    expect(p.pointerLeft).toBe(200 - 32 - 8);
  });

  test('top is clamped above the footer and below the HUD', () => {
    expect(coachBubblePlacement({ point: [200, 790], ...win })).toBeNull(); // off the lower map area
    const low = coachBubblePlacement({ point: [200, 640], ...win });
    expect(low.top).toBeLessThanOrEqual(800 - 96 - 90);
    const high = coachBubblePlacement({ point: [200, 20], ...win });
    expect(high.top).toBeGreaterThanOrEqual(120);
  });

  test('the pointer stays inside the bubble', () => {
    expect(coachBubblePlacement({ point: [5, 300], ...win }).pointerLeft).toBe(8);
    expect(coachBubblePlacement({ point: [399, 300], ...win }).pointerLeft).toBe(400 - 64 - 16 - 8);
  });

  test('no point, NaN or off-screen gives null', () => {
    expect(coachBubblePlacement({ point: null, ...win })).toBeNull();
    expect(coachBubblePlacement({ point: [NaN, 1], ...win })).toBeNull();
    expect(coachBubblePlacement({ point: [-10, 300], ...win })).toBeNull();
    expect(coachBubblePlacement({ point: [200, -5], ...win })).toBeNull();
  });
});
