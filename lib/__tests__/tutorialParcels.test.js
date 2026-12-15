const {
  bboxGapM,
  pickTutorialParcels,
  END_GOAL_MAX,
  HOW_TO_START_SEPARATION_M,
  END_GOAL_SEPARATION_M,
} = require('../tutorialParcels');

const CENTRE = { lat: 12.97, lng: 77.59 };
const M = 1 / 111320; // ~1 m of latitude in degrees

// A square parcel (`size` m across, default 20) whose centre sits `north`
// metres north and `east` metres east of CENTRE.
function parcel(id, ownership, north, east = 0, size = 20) {
  const lat = CENTRE.lat + north * M;
  const lng = CENTRE.lng + east * M / Math.cos((CENTRE.lat * Math.PI) / 180);
  const d = (size / 2) * M;
  const dx = d / Math.cos((CENTRE.lat * Math.PI) / 180);
  return {
    type: 'Feature',
    id,
    properties: { id, ownership },
    geometry: {
      type: 'Polygon',
      coordinates: [[[lng - dx, lat - d], [lng + dx, lat - d], [lng + dx, lat + d], [lng - dx, lat + d], [lng - dx, lat - d]]],
    },
  };
}

function metres(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function minPairwise(parcels) {
  let min = Infinity;
  for (let i = 0; i < parcels.length; i += 1) {
    for (let j = i + 1; j < parcels.length; j += 1) min = Math.min(min, metres(parcels[i].centroid, parcels[j].centroid));
  }
  return min;
}

function bbox(p) {
  const ring = p.geometry.coordinates[0];
  const xs = ring.map((c) => c[0]);
  const ys = ring.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function minGap(parcels) {
  let min = Infinity;
  for (let i = 0; i < parcels.length; i += 1) {
    for (let j = i + 1; j < parcels.length; j += 1) min = Math.min(min, bboxGapM(bbox(parcels[i]), bbox(parcels[j])));
  }
  return min;
}

const ids = (r) => r.parcels.map((p) => p.id);
const roles = (r) => r.parcels.map((p) => p.role);

describe('pickTutorialParcels', () => {
  const world = [
    parcel('enemyNear', 'enemy', 30),
    parcel('freeMid', 'unclaimed', 60),
    parcel('freeFar', 'unclaimed', 200),
    parcel('mine', 'yours', 120),
    parcel('ally', 'alliance', 90),
    parcel('enemyFar', 'enemy', 300),
  ];

  test('claiming takes the nearest unclaimed parcel, not a nearer enemy one', () => {
    const r = pickTutorialParcels({ cardId: 'claiming', features: world, centre: CENTRE });
    expect(ids(r)).toEqual(['freeMid']);
    expect(roles(r)).toEqual(['claim']);
  });

  test('attack/defend takes the nearest enemy and the player\'s own parcel', () => {
    const r = pickTutorialParcels({ cardId: 'attackDefend', features: world, centre: CENTRE });
    expect(r.parcels).toEqual([
      expect.objectContaining({ id: 'enemyNear', role: 'attack' }),
      expect.objectContaining({ id: 'mine', role: 'defend' }),
    ]);
  });

  test('defend falls back to an alliance parcel, then the nearest unused one', () => {
    const noMine = world.filter((f) => f.id !== 'mine');
    const r1 = pickTutorialParcels({ cardId: 'attackDefend', features: noMine, centre: CENTRE });
    expect(r1.parcels[1]).toEqual(expect.objectContaining({ id: 'ally', role: 'defend' }));
    const onlyOthers = world.filter((f) => !['mine', 'ally'].includes(f.id));
    const r2 = pickTutorialParcels({ cardId: 'attackDefend', features: onlyOthers, centre: CENTRE });
    expect(r2.parcels[1]).toEqual(expect.objectContaining({ id: 'freeMid', role: 'defend' }));
  });

  test('a role with no match falls back to the nearest unused parcel', () => {
    const noFree = world.filter((f) => f.properties.ownership !== 'unclaimed');
    const r = pickTutorialParcels({ cardId: 'claiming', features: noFree, centre: CENTRE });
    expect(ids(r)).toEqual(['enemyNear']);
    const noEnemy = world.filter((f) => f.properties.ownership !== 'enemy');
    const r2 = pickTutorialParcels({ cardId: 'attackDefend', features: noEnemy, centre: CENTRE });
    expect(r2.parcels[0]).toEqual(expect.objectContaining({ id: 'freeMid', role: 'attack' }));
    expect(r2.parcels[1].id).not.toBe(r2.parcels[0].id);
  });

  test('end goal takes up to four parcels spread apart, nearest first', () => {
    // A row of 20 m parcels every 50 m north (30 m gaps): spread skips one
    // between picks (gap 80 m ≥ 60 m).
    const many = Array.from({ length: 16 }, (_, i) => parcel(`p${i}`, 'unclaimed', 50 * (i + 1)));
    const r = pickTutorialParcels({ cardId: 'endGoal', features: many, centre: CENTRE });
    expect(END_GOAL_MAX).toBe(4);
    expect(ids(r)).toEqual(['p0', 'p2', 'p4', 'p6']);
    expect(minGap(r.parcels)).toBeGreaterThanOrEqual(END_GOAL_SEPARATION_M);
    expect(roles(r).every((x) => x === 'capture')).toBe(true);
    const few = many.slice(0, 2);
    expect(pickTutorialParcels({ cardId: 'endGoal', features: few, centre: CENTRE }).parcels).toHaveLength(2);
  });

  test('how to start takes three parcels spread apart, labelled A, B, C', () => {
    // Adjacent neighbours every 40 m north and a far column 400 m east.
    const grid = [
      ...Array.from({ length: 8 }, (_, i) => parcel(`n${i}`, 'unclaimed', 40 * (i + 1))),
      parcel('east', 'unclaimed', 40, 400),
    ];
    const r = pickTutorialParcels({ cardId: 'howToStart', features: grid, centre: CENTRE });
    expect(r.parcels).toHaveLength(3);
    expect(ids(r)[0]).toBe('n0');
    expect(minGap(r.parcels)).toBeGreaterThanOrEqual(HOW_TO_START_SEPARATION_M);
    expect(r.parcels.map((p) => p.label)).toEqual(['A', 'B', 'C']);
  });

  test('big neighbouring parcels are not "spread" even when their centres are far apart', () => {
    // 350 m parcels edge to edge (centres 350 m apart) and one 200 m clear.
    const big = [
      parcel('b0', 'unclaimed', 0, 0, 350),
      parcel('b1', 'unclaimed', 350, 0, 350),
      parcel('b2', 'unclaimed', 0, 350, 350),
      parcel('far1', 'unclaimed', 0, -550, 350),
      parcel('far2', 'unclaimed', 900, 0, 350),
    ];
    const r = pickTutorialParcels({ cardId: 'howToStart', features: big, centre: CENTRE });
    expect(ids(r)).toEqual(['b0', 'far1', 'far2']);
    expect(minGap(r.parcels)).toBeGreaterThanOrEqual(HOW_TO_START_SEPARATION_M);
    const e = pickTutorialParcels({ cardId: 'endGoal', features: big, centre: CENTRE });
    expect(minGap(e.parcels.slice(0, 3))).toBeGreaterThanOrEqual(END_GOAL_SEPARATION_M);
  });

  test('the gap scales with parcel size: two ~1 km parcels 190 m apart are not "spread"', () => {
    // The on-device pick (2026-12-15): A ~1.2 km, B ~0.75 km, 190 m apart —
    // over the 120 m floor, but they read as touching at that zoom.
    const world = [
      parcel('A', 'unclaimed', 0, 0, 1200),
      parcel('B', 'unclaimed', 0, -(600 + 190 + 375), 750),
      parcel('farB', 'unclaimed', 0, -(600 + 700 + 375), 750),
      parcel('C', 'unclaimed', 0, 600 + 700 + 475, 950),
    ];
    const r = pickTutorialParcels({ cardId: 'howToStart', features: world, centre: CENTRE });
    expect(ids(r)).toEqual(['A', 'farB', 'C']);
    expect(r.relaxed).toBe(false);
  });

  test('bboxGapM: 0 when touching or overlapping, metres when apart', () => {
    const a = bbox(parcel('a', 'unclaimed', 0, 0, 100));
    const touching = bbox(parcel('b', 'unclaimed', 100, 0, 100));
    const apart = bbox(parcel('c', 'unclaimed', 300, 0, 100));
    expect(bboxGapM(a, a)).toBe(0);
    expect(bboxGapM(a, touching)).toBeLessThan(1);
    expect(bboxGapM(a, apart)).toBeGreaterThan(195);
    expect(bboxGapM(a, apart)).toBeLessThan(205);
    expect(bboxGapM(null, a)).toBe(0);
  });

  test('how to start still shows three when too few are far apart', () => {
    const tight = Array.from({ length: 4 }, (_, i) => parcel(`t${i}`, 'unclaimed', 30 * (i + 1)));
    const r = pickTutorialParcels({ cardId: 'howToStart', features: tight, centre: CENTRE });
    // Nearest first, then the farthest from those taken.
    expect(ids(r)).toHaveLength(3);
    expect(ids(r).slice(0, 2)).toEqual(['t0', 't3']);
    expect(r.relaxed).toBe(true);
  });

  test('a fallback slot takes the parcel farthest from the chosen ones, not the nearest', () => {
    // Two spread parcels qualify; the third slot must fall back. The old
    // top-up took 'touching' (nearest, edge to edge with p0); now 'apart' wins.
    const world = [
      parcel('p0', 'unclaimed', 0, 0, 200),
      parcel('touching', 'unclaimed', 200, 0, 200),
      parcel('p1', 'unclaimed', 0, 600, 200),
      // 112 m clear of p0: under the 120 m gap, but the best fallback.
      parcel('apart', 'unclaimed', 300, 250, 200),
    ];
    const r = pickTutorialParcels({ cardId: 'howToStart', features: world, centre: CENTRE });
    expect(ids(r)).toEqual(['p0', 'p1', 'apart']);
    expect(r.relaxed).toBe(true);
  });

  test('defend is the player\'s parcel nearest the attack one, not the nearest to the player', () => {
    const pair = [
      parcel('enemy', 'enemy', 300),
      parcel('mineNearPlayer', 'yours', 20),
      parcel('mineNearEnemy', 'yours', 340),
    ];
    const r = pickTutorialParcels({ cardId: 'attackDefend', features: pair, centre: CENTRE });
    expect(ids(r)).toEqual(['enemy', 'mineNearEnemy']);
  });

  test('duplicate features (one parcel split across tiles) count once', () => {
    const dup = [parcel('x', 'unclaimed', 40), parcel('x', 'unclaimed', 40), parcel('y', 'unclaimed', 80)];
    const r = pickTutorialParcels({ cardId: 'howToStart', features: dup, centre: CENTRE });
    expect(ids(r)).toEqual(['x', 'y']);
  });

  test('returns the bbox of the chosen parcels', () => {
    const r = pickTutorialParcels({ cardId: 'claiming', features: world, centre: CENTRE });
    const [w, s, e, n] = r.bbox;
    expect(w).toBeLessThan(e);
    expect(s).toBeLessThan(n);
    expect(s).toBeGreaterThan(CENTRE.lat);
  });

  test('nothing to pick: empty features, missing centre, unknown or plain cards', () => {
    expect(pickTutorialParcels({ cardId: 'claiming', features: [], centre: CENTRE })).toEqual({ parcels: [], bbox: null });
    expect(pickTutorialParcels({ cardId: 'claiming', features: world, centre: null })).toEqual({ parcels: [], bbox: null });
    expect(pickTutorialParcels({ cardId: 'territories', features: world, centre: CENTRE }).parcels).toEqual([]);
    expect(pickTutorialParcels({ cardId: 'nope', features: world, centre: CENTRE }).parcels).toEqual([]);
  });

  test('features without polygon geometry are ignored', () => {
    const odd = [
      { type: 'Feature', id: 'pt', properties: { id: 'pt', ownership: 'unclaimed' }, geometry: { type: 'Point', coordinates: [CENTRE.lng, CENTRE.lat] } },
      { type: 'Feature', id: 'none', properties: { id: 'none', ownership: 'unclaimed' } },
      parcel('ok', 'unclaimed', 50),
    ];
    expect(ids(pickTutorialParcels({ cardId: 'claiming', features: odd, centre: CENTRE }))).toEqual(['ok']);
  });
});
