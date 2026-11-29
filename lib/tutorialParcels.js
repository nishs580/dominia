// lib/tutorialParcels.js
// Which real parcels each core-loop card marks on the live map (plan
// 2026-11-30-001 U2; requirements R2–R6). Nearest to the player by role:
//
//   howToStart    3 nearest parcels, labelled A / B / C
//   claiming      nearest unclaimed                         role 'claim'
//   attackDefend  nearest enemy ('attack') + nearest yours, then alliance
//                 ('defend' — shown as the player's for the tutorial only)
//   endGoal       up to 6 nearest, in distance order          role 'capture'
//
// A role with no match takes the nearest parcel not already used. Features
// come from MapScreen's loaded territories (each carries `ownership` and a
// Polygon/MultiPolygon). Parcels split across tiles share an id and count once.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const END_GOAL_MAX = 6;
const HOW_TO_START_COUNT = 3;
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

  switch (cardId) {
    case 'howToStart':
      parcels = pool.slice(0, HOW_TO_START_COUNT).map((c, i) => shape(c, 'start', LABELS[i]));
      break;
    case 'claiming': {
      const c = take(pool, used, ['unclaimed']);
      parcels = c ? [shape(c, 'claim')] : [];
      break;
    }
    case 'attackDefend': {
      const attack = take(pool, used, ['enemy']);
      const defend = take(pool, used, ['yours'], ['alliance']);
      parcels = [attack && shape(attack, 'attack'), defend && shape(defend, 'defend')].filter(Boolean);
      break;
    }
    case 'endGoal':
      parcels = pool.slice(0, END_GOAL_MAX).map((c) => shape(c, 'capture'));
      break;
    default:
      return { ...EMPTY };
  }
  return { parcels, bbox: parcels.length ? bboxOf(parcels) : null };
}

module.exports = { END_GOAL_MAX, pickTutorialParcels, centroidOf, bboxOf };
