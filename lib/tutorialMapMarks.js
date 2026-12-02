// lib/tutorialMapMarks.js
// Pure helpers behind the core-loop cards' marks on the live map (plan
// 2026-11-30-001 U4; R1, R2, R6). MapScreen subscribes to lib/tutorialMapStore,
// picks parcels with lib/tutorialParcels and frames them; these helpers keep
// the shape juggling and the "keep the same parcels while the card is up"
// rule out of the screen.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const { pickTutorialParcels } = require('./tutorialParcels');
const { groupThousands, territoryCardModel } = require('./territoryCard');

// Same stride the demo claim and the activity fallback use (lib/demoClaim.js,
// lib/activity.js) — a tutorial estimate, not the player's measured stride.
const TUTORIAL_STRIDE_M = 0.75;

// The card sheet covers roughly the bottom 40% of the screen; the parcels sit
// in the space above it.
const SHEET_FRACTION = 0.45;
const FIT_TOP = 120;
const FIT_SIDE = 48;
const FIT_MS = 600;

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

/**
 * MapScreen's centres are [lng, lat] (lastUserCoord, homePin, fallbackCentre);
 * also accepts {lat, lng} and {latitude, longitude}. Null when unusable.
 */
function toLatLng(coord) {
  if (!coord) return null;
  let lat;
  let lng;
  if (Array.isArray(coord)) {
    lng = finite(coord[0]);
    lat = finite(coord[1]);
  } else {
    lat = finite(coord.lat ?? coord.latitude);
    lng = finite(coord.lng ?? coord.lon ?? coord.longitude);
  }
  if (lat == null || lng == null) return null;
  return { lat, lng };
}

/** fitBounds padding [top, right, bottom, left] leaving the sheet clear. */
function tutorialFitPadding(windowHeight) {
  const h = finite(windowHeight) ?? 0;
  return [FIT_TOP, FIT_SIDE, Math.round(Math.max(0, h) * SHEET_FRACTION), FIT_SIDE];
}

/** [w, s, e, n] → the { ne, sw } pair Camera.fitBounds takes, or null. */
// ~450 m at the equator: keeps a single small parcel from zooming the
// camera in to street level when it is framed on its own.
const MIN_FRAME_SPAN_DEG = 0.004;

function grow(lo, hi, min) {
  if (hi - lo >= min) return [lo, hi];
  const mid = (lo + hi) / 2;
  return [mid - min / 2, mid + min / 2];
}

function boundsFromBbox(bbox, { minSpanDeg = MIN_FRAME_SPAN_DEG } = {}) {
  if (!Array.isArray(bbox) || bbox.length !== 4) return null;
  const [w0, s0, e0, n0] = bbox.map(finite);
  if ([w0, s0, e0, n0].some((v) => v == null)) return null;
  const [w, e] = grow(w0, e0, minSpanDeg);
  const [s, n] = grow(s0, n0, minSpanDeg);
  return { ne: [e, n], sw: [w, s] };
}

function featureIds(features) {
  const ids = new Set();
  for (const f of features || []) {
    const id = f?.properties?.id ?? f?.id;
    if (id != null) ids.add(id);
  }
  return ids;
}

/**
 * The selection for `cardId`: keep `prev` while the same card is up and all
 * its parcels are still loaded (so viewport refetches never reshuffle the
 * marks), unless a fresh pick finds more parcels than `prev` had (the first
 * fetch arriving). Otherwise pick afresh.
 *
 * @returns {{ cardId: string, parcels: Array, bbox: number[]|null } | null}
 */
function nextTutorialSelection(prev, { cardId, features, centre }) {
  if (!cardId) return null;
  const fresh = () => ({ cardId, ...pickTutorialParcels({ cardId, features, centre }) });
  if (!prev || prev.cardId !== cardId || !prev.parcels?.length) return fresh();
  const ids = featureIds(features);
  if (!prev.parcels.every((p) => ids.has(p.id))) return fresh();
  const next = fresh();
  return next.parcels.length > prev.parcels.length ? next : prev;
}

/**
 * The how-to-start label's numbers for a parcel: the same DISTANCE and TIME
 * LIMIT the territory card shows (territoryCardModel), with the distance also
 * as an estimated step count.
 */
function startLabelStats(properties) {
  const m = territoryCardModel({ properties: properties || {} });
  const distanceM = m.distanceM;
  const steps = distanceM > 0 ? Math.round(distanceM / TUTORIAL_STRIDE_M) : null;
  return {
    distanceM,
    distanceText: groupThousands(distanceM),
    steps,
    stepsText: steps != null ? groupThousands(steps) : null,
    minutes: m.timeLimitMin,
  };
}

module.exports = {
  FIT_MS,
  TUTORIAL_STRIDE_M,
  boundsFromBbox,
  nextTutorialSelection,
  startLabelStats,
  toLatLng,
  tutorialFitPadding,
};
