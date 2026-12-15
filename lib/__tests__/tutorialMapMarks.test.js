const {
  boundsFromBbox,
  nextTutorialSelection,
  startLabelStats,
  toLatLng,
  tutorialFitPadding,
  tutorialMinSpan,
} = require('../tutorialMapMarks');

const CENTRE = { lat: 12.97, lng: 77.59 };
const M = 1 / 111320;

function parcel(id, ownership, north) {
  const lat = CENTRE.lat + north * M;
  const lng = CENTRE.lng;
  const d = 10 * M;
  return {
    type: 'Feature',
    id,
    properties: { id, ownership },
    geometry: {
      type: 'Polygon',
      coordinates: [[[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]],
    },
  };
}

const ids = (sel) => sel.parcels.map((p) => p.id);

describe('toLatLng', () => {
  test('reads MapScreen [lng, lat] arrays', () => {
    expect(toLatLng([77.59, 12.97])).toEqual({ lat: 12.97, lng: 77.59 });
  });
  test('reads {lat, lng} and {latitude, longitude}', () => {
    expect(toLatLng({ lat: 1, lng: 2 })).toEqual({ lat: 1, lng: 2 });
    expect(toLatLng({ latitude: 1, longitude: 2 })).toEqual({ lat: 1, lng: 2 });
  });
  test('null for missing or non-finite input', () => {
    expect(toLatLng(null)).toBeNull();
    expect(toLatLng([NaN, 1])).toBeNull();
    expect(toLatLng({ lat: 1 })).toBeNull();
  });
});

describe('tutorialFitPadding', () => {
  test('bottom padding clears the card sheet (~31% of the window), no more', () => {
    // 45% pushed every frame into the top half on device (2026-12-15).
    const [top, right, bottom, left] = tutorialFitPadding(800);
    expect(bottom).toBe(248);
    expect(top).toBeGreaterThan(0);
    expect(right).toBe(left);
  });
  test('survives a missing height', () => {
    expect(tutorialFitPadding(undefined)[2]).toBe(0);
  });
});

describe('per-card framing (Figma 505:81 items 2, 3, 8)', () => {
  test('with a card up the top only clears the status bar; focus cards get narrow, equal sides', () => {
    const [top, right, bottom, left] = tutorialFitPadding(800, 'claiming');
    expect(top).toBeLessThan(tutorialFitPadding(800)[0]);
    expect(right).toBe(left);
    expect(right).toBeLessThan(tutorialFitPadding(800, 'howToStart')[1]);
    expect(bottom).toBe(tutorialFitPadding(800)[2]);
  });

  test('a tiny parcel frames tighter on claiming and attack/defend than on the wider cards', () => {
    const tiny = [77.59, 12.97, 77.5901, 12.9701];
    const span = (cardId) => {
      const b = boundsFromBbox(tiny, { minSpanDeg: tutorialMinSpan(cardId) });
      return b.ne[0] - b.sw[0];
    };
    expect(span('claiming')).toBeLessThan(span('howToStart'));
    expect(span('attackDefend')).toBe(span('claiming'));
    expect(span('endGoal')).toBe(span('howToStart'));
  });
});

describe('boundsFromBbox', () => {
  test('a box smaller than the minimum span grows around its centre', () => {
    const b = boundsFromBbox([77.59, 12.97, 77.5901, 12.9701], { minSpanDeg: 0.004 });
    expect(b.ne[0] - b.sw[0]).toBeCloseTo(0.004, 6);
    expect(b.ne[1] - b.sw[1]).toBeCloseTo(0.004, 6);
    expect((b.ne[0] + b.sw[0]) / 2).toBeCloseTo(77.59005, 6);
  });

  test('a box already wider than the minimum is unchanged', () => {
    expect(boundsFromBbox([1, 2, 3, 4], { minSpanDeg: 0.004 })).toEqual({ ne: [3, 4], sw: [1, 2] });
  });

  test('[w, s, e, n] -> ne / sw', () => {
    expect(boundsFromBbox([1, 2, 3, 4])).toEqual({ ne: [3, 4], sw: [1, 2] });
  });
  test('null for a missing bbox', () => {
    expect(boundsFromBbox(null)).toBeNull();
    expect(boundsFromBbox([1, 2, 3])).toBeNull();
  });
});

describe('nextTutorialSelection', () => {
  const world = [parcel('a', 'unclaimed', 30), parcel('b', 'unclaimed', 60), parcel('c', 'enemy', 90)];

  test('null when no card is up', () => {
    expect(nextTutorialSelection({ cardId: 'claiming', parcels: [] }, { cardId: null, features: world, centre: CENTRE })).toBeNull();
  });

  test('picks for the card and tags the card id', () => {
    const sel = nextTutorialSelection(null, { cardId: 'claiming', features: world, centre: CENTRE });
    expect(sel.cardId).toBe('claiming');
    expect(ids(sel)).toEqual(['a']);
    expect(sel.bbox).toHaveLength(4);
  });

  test('keeps the same selection while its parcels stay loaded', () => {
    const first = nextTutorialSelection(null, { cardId: 'claiming', features: world, centre: CENTRE });
    // A nearer unclaimed parcel arrives with a viewport refetch: no reshuffle.
    const more = [parcel('nearer', 'unclaimed', 5), ...world];
    expect(nextTutorialSelection(first, { cardId: 'claiming', features: more, centre: CENTRE })).toBe(first);
  });

  test('re-picks when a selected parcel is no longer loaded', () => {
    const first = nextTutorialSelection(null, { cardId: 'claiming', features: world, centre: CENTRE });
    const next = nextTutorialSelection(first, { cardId: 'claiming', features: world.slice(1), centre: CENTRE });
    expect(ids(next)).toEqual(['b']);
  });

  test('re-picks when the card changes', () => {
    const first = nextTutorialSelection(null, { cardId: 'claiming', features: world, centre: CENTRE });
    const next = nextTutorialSelection(first, { cardId: 'endGoal', features: world, centre: CENTRE });
    expect(next.cardId).toBe('endGoal');
    // Bunched-up world: nearest first, then the farthest from those taken.
    expect(ids(next)).toEqual(['a', 'c', 'b']);
  });

  test('re-picks when the first fetch brings more parcels', () => {
    const empty = nextTutorialSelection(null, { cardId: 'howToStart', features: [], centre: CENTRE });
    expect(empty.parcels).toEqual([]);
    const partial = nextTutorialSelection(empty, { cardId: 'howToStart', features: world.slice(0, 1), centre: CENTRE });
    expect(ids(partial)).toEqual(['a']);
    const full = nextTutorialSelection(partial, { cardId: 'howToStart', features: world, centre: CENTRE });
    expect(ids(full)).toEqual(['a', 'c', 'b']);
  });

  test('swaps a bunched-up pick for a spread one once the wider map loads, then keeps it', () => {
    // First fetch: only three neighbours round the player, so the pick relaxes.
    const near = [parcel('n0', 'unclaimed', 30), parcel('n1', 'unclaimed', 60), parcel('n2', 'unclaimed', 90)];
    const first = nextTutorialSelection(null, { cardId: 'howToStart', features: near, centre: CENTRE });
    expect(first.relaxed).toBe(true);
    // The camera zooms out and two far parcels load: a properly spread pick wins.
    const wider = [...near, parcel('f1', 'unclaimed', 400), parcel('f2', 'unclaimed', 800)];
    const spreadPick = nextTutorialSelection(first, { cardId: 'howToStart', features: wider, centre: CENTRE });
    expect(spreadPick.relaxed).toBe(false);
    expect(ids(spreadPick)).toEqual(['n0', 'f1', 'f2']);
    // More loading after that never reshuffles a spread pick.
    const more = [...wider, parcel('f3', 'unclaimed', 200)];
    expect(nextTutorialSelection(spreadPick, { cardId: 'howToStart', features: more, centre: CENTRE })).toBe(spreadPick);
  });

  test('no centre: an empty selection, not a throw', () => {
    const sel = nextTutorialSelection(null, { cardId: 'claiming', features: world, centre: null });
    expect(sel).toEqual({ cardId: 'claiming', parcels: [], bbox: null });
  });
});

describe('startLabelStats', () => {
  test('distance from the perimeter, steps at the tutorial stride, tier time limit', () => {
    const s = startLabelStats({ ownership: 'unclaimed', perimeter: 750, tier: 'Small' });
    expect(s.distanceM).toBe(750);
    expect(s.steps).toBe(1000);
    expect(s.stepsText).toBe('1,000');
    expect(s.minutes).toBe(15);
  });
  test('no perimeter: no step count', () => {
    const s = startLabelStats({ ownership: 'unclaimed' });
    expect(s.steps).toBeNull();
    expect(s.minutes).toBe(30);
  });
});

describe('labelAboveParcel', () => {
  const { labelAboveParcel } = require('../tutorialMapMarks');
  const square = {
    type: 'Polygon',
    coordinates: [[[77.0, 12.0], [77.01, 12.0], [77.01, 12.02], [77.0, 12.02], [77.0, 12.0]]],
  };
  test('sits on the northern edge at the centroid longitude', () => {
    expect(labelAboveParcel(square, { lng: 77.005, lat: 12.01 })).toEqual([77.005, 12.02]);
  });
  test('takes the northernmost ring of a MultiPolygon', () => {
    const multi = { type: 'MultiPolygon', coordinates: [square.coordinates, [[[77.0, 12.05], [77.01, 12.05], [77.0, 12.03], [77.0, 12.05]]]] };
    expect(labelAboveParcel(multi, { lng: 77.005, lat: 12.01 })[1]).toBe(12.05);
  });
  test('falls back to the centroid without a polygon, null without a centroid', () => {
    expect(labelAboveParcel(null, { lng: 77, lat: 12 })).toEqual([77, 12]);
    expect(labelAboveParcel(square, null)).toBeNull();
  });
  test('how to start leaves extra top room for the labels', () => {
    const { tutorialFitPadding } = require('../tutorialMapMarks');
    expect(tutorialFitPadding(800, 'howToStart')[0]).toBeGreaterThan(tutorialFitPadding(800, 'endGoal')[0]);
  });
});
