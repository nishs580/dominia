// lib/tutorialParcels.js
// Which real parcels each core-loop card marks on the live map (plan
// 2026-11-30-001 U2; requirements R2–R6). Nearest to the player by role:
//
//   howToStart    3 parcels spread apart (Figma 505:81 item 1), labelled
//                 A / B / C
//   claiming      nearest unclaimed                         role 'claim'
//   attackDefend  nearest enemy ('attack') + the yours, then alliance, parcel
//                 nearest to it ('defend' — side by side, item 3; shown as
//                 the player's for the tutorial only)
//   endGoal       up to 4, spread around rather than touching (item 6),
//                 role 'capture'
//
// "Spread" is greedy: nearest first, skipping any parcel whose edge comes
// within the minimum gap of one already taken (bounding boxes, in metres —
// centroid distance let big neighbouring parcels through on device); when too
// few qualify the rest are the nearest unused parcels.
//
// A role with no match takes the nearest parcel not already used. Features
// come from MapScreen's loaded territories (each carries `ownership` and a
// Polygon/MultiPolygon). Parcels split across tiles share an id and count once.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const END_GOAL_MAX = 4;
const HOW_TO_START_COUNT = 3;
// Minimum gap between chosen parcels' edges: a floor in metres, and at least
// GAP_SIZE_RATIO of the larger parcel's size. On device (2026-12-15) two
// Bengaluru parcels ~1.2 km and ~0.75 km across sat 190 m apart — over a
// fixed 120 m, yet a sliver at that zoom, so they read as touching.
const HOW_TO_START_SEPARATION_M = 120;
const END_GOAL_SEPARATION_M = 60;
const HOW_TO_START_GAP_RATIO = 0.5;
const END_GOAL_GAP_RATIO = 0.25;
const LABELS = ['A', 'B', 'C'];

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

function outerRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates?.[0] ? [geometry.coordinates[0]] : [];
  if (geometry.type === 'MultiPolygon') return (geometry.coordinates || []).map((p) => p?.[0]).filter(Boolean);
  return [];
}

function centroidOf(geometry) {
  const ring = outerRings(geometry)[0];
  if (!ring || ring.length < 3) return null;
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring.slice(0, -1)
    : ring;
  let lng = 0;
  let lat = 0;
  for (const [x, y] of pts) {
    lng += x;
    lat += y;
  }
  return { lng: lng / pts.length, lat: lat / pts.length };
}

function metresBetween(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function bboxOf(parcels) {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const p of parcels) {
    for (const ring of outerRings(p.geometry)) {
      for (const [x, y] of ring) {
        if (x < w) w = x;
        if (x > e) e = x;
        if (y < s) s = y;
        if (y > n) n = y;
      }
    }
  }
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

/** Candidates sorted nearest first, one per parcel id. */
function candidates(features, centre) {
  const seen = new Set();
  const out = [];
  for (const f of features || []) {
    const id = f?.properties?.id ?? f?.id;
    if (id == null || seen.has(id)) continue;
    const centroid = centroidOf(f.geometry);
    if (!centroid) continue;
    seen.add(id);
    out.push({
      id,
      ownership: f.properties?.ownership ?? 'unclaimed',
      geometry: f.geometry,
      properties: f.properties || {},
      centroid,
      bbox: bboxOf([{ geometry: f.geometry }]),
      distance: metresBetween(centre, centroid),
    });
  }
  return out.sort((a, b) => a.distance - b.distance);
}

// First unused parcel matching the earliest preference that has one; with
// none matching, the nearest unused parcel of any kind.
function take(pool, used, ...preferences) {
  let pick = null;
  for (const ownerships of preferences) {
    pick = pool.find((c) => !used.has(c.id) && ownerships.includes(c.ownership));
    if (pick) break;
  }
  pick = pick || pool.find((c) => !used.has(c.id)) || null;
  if (pick) used.add(pick.id);
  return pick;
}

// Gap in metres between two [w, s, e, n] boxes; 0 when they touch or overlap.
function bboxGapM(a, b) {
  if (!a || !b) return 0;
  const midLat = ((a[1] + a[3] + b[1] + b[3]) / 4) * (Math.PI / 180);
  const dx = Math.max(0, b[0] - a[2], a[0] - b[2]) * 111320 * Math.cos(midLat);
  const dy = Math.max(0, b[1] - a[3], a[1] - b[3]) * 110540;
  return Math.hypot(dx, dy);
}

// `count` parcels from `pool` (nearest first), each at least `minGapM` from
// the others' edges where possible. When too few qualify (often only the
// area around the player has loaded yet), each remaining slot takes the
// parcel farthest from those already chosen — not the nearest, which put B
// edge to edge with A on device (2026-12-15). `relaxed` says the gap rule
// had to give, so the map can re-pick once more parcels load.
// Larger side of a [w, s, e, n] box, in metres.
function bboxSizeM(b) {
  if (!b) return 0;
  const midLat = ((b[1] + b[3]) / 2) * (Math.PI / 180);
  return Math.max((b[2] - b[0]) * 111320 * Math.cos(midLat), (b[3] - b[1]) * 110540);
}

function farEnough(a, b, minGapM, ratio) {
  const need = Math.max(minGapM, ratio * Math.max(bboxSizeM(a.bbox), bboxSizeM(b.bbox)));
  return bboxGapM(a.bbox, b.bbox) >= need;
}

function minGapTo(chosen, c) {
  let min = Infinity;
  for (const k of chosen) min = Math.min(min, bboxGapM(k.bbox, c.bbox));
  return min;
}

function spread(pool, count, minGapM, ratio = 0) {
  const chosen = [];
  for (const c of pool) {
    if (chosen.length >= count) break;
    if (chosen.every((k) => farEnough(k, c, minGapM, ratio))) chosen.push(c);
  }
  const relaxed = chosen.length < Math.min(count, pool.length);
  while (chosen.length < count) {
    let best = null;
    let bestGap = -1;
    for (const c of pool) {
      if (chosen.includes(c)) continue;
      const gap = minGapTo(chosen, c);
      // Strictly greater keeps the nearest on a tie (pool is nearest first).
      if (gap > bestGap) {
        best = c;
        bestGap = gap;
      }
    }
    if (!best) break;
    chosen.push(best);
  }
  return { chosen, relaxed };
}

const EMPTY = Object.freeze({ parcels: [], bbox: null });

function shape(c, role, label) {
  return { id: c.id, role, label: label ?? null, geometry: c.geometry, centroid: c.centroid, properties: c.properties };
}

function pickTutorialParcels({ cardId, features, centre }) {
  const lat = finite(centre?.lat);
  const lng = finite(centre?.lng);
  if (lat == null || lng == null) return { ...EMPTY };
  const pool = candidates(features, { lat, lng });
  if (pool.length === 0) return { ...EMPTY };
  const used = new Set();
  let parcels = [];
  let relaxed = false;

  switch (cardId) {
    case 'howToStart': {
      const r = spread(pool, HOW_TO_START_COUNT, HOW_TO_START_SEPARATION_M, HOW_TO_START_GAP_RATIO);
      parcels = r.chosen.map((c, i) => shape(c, 'start', LABELS[i]));
      relaxed = r.relaxed;
      break;
    }
    case 'claiming': {
      const c = take(pool, used, ['unclaimed']);
      parcels = c ? [shape(c, 'claim')] : [];
      break;
    }
    case 'attackDefend': {
      const attack = take(pool, used, ['enemy']);
      // Defend sits beside attack: the pool re-sorted by distance to it.
      const near = attack
        ? pool.map((c) => ({ ...c, d: metresBetween(attack.centroid, c.centroid) })).sort((a, b) => a.d - b.d)
        : pool;
      const defend = take(near, used, ['yours'], ['alliance']);
      parcels = [attack && shape(attack, 'attack'), defend && shape(defend, 'defend')].filter(Boolean);
      break;
    }
    case 'endGoal': {
      const r = spread(pool, END_GOAL_MAX, END_GOAL_SEPARATION_M, END_GOAL_GAP_RATIO);
      parcels = r.chosen.map((c) => shape(c, 'capture'));
      relaxed = r.relaxed;
      break;
    }
    default:
      return { ...EMPTY };
  }
  return { parcels, bbox: parcels.length ? bboxOf(parcels) : null, relaxed };
}

module.exports = {
  HOW_TO_START_GAP_RATIO,
  bboxGapM,
  END_GOAL_MAX,
  HOW_TO_START_SEPARATION_M,
  END_GOAL_SEPARATION_M,
  pickTutorialParcels,
  centroidOf,
  bboxOf,
};
