const { pickTutorialParcels, END_GOAL_MAX } = require('../tutorialParcels');

const CENTRE = { lat: 12.97, lng: 77.59 };
const M = 1 / 111320; // ~1 m of latitude in degrees

// A small square parcel whose centre sits `north` metres north of CENTRE.
function parcel(id, ownership, north, east = 0) {
  const lat = CENTRE.lat + north * M;
  const lng = CENTRE.lng + east * M;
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

  test('end goal takes up to six nearest parcels in distance order', () => {
    const many = Array.from({ length: 9 }, (_, i) => parcel(`p${i}`, 'unclaimed', 20 * (9 - i)));
    const r = pickTutorialParcels({ cardId: 'endGoal', features: many, centre: CENTRE });
    expect(END_GOAL_MAX).toBe(6);
    expect(ids(r)).toEqual(['p8', 'p7', 'p6', 'p5', 'p4', 'p3']);
    expect(roles(r).every((x) => x === 'capture')).toBe(true);
    const few = many.slice(0, 2);
    expect(pickTutorialParcels({ cardId: 'endGoal', features: few, centre: CENTRE }).parcels).toHaveLength(2);
  });

  test('how to start takes three distinct nearest parcels labelled A, B, C', () => {
    const r = pickTutorialParcels({ cardId: 'howToStart', features: world, centre: CENTRE });
    expect(ids(r)).toEqual(['enemyNear', 'freeMid', 'ally']);
    expect(r.parcels.map((p) => p.label)).toEqual(['A', 'B', 'C']);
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
