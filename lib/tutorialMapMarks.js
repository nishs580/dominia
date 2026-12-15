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

// The card sheet covers the bottom ~26–28% of the screen (measured on the
// Nothing phone, 2026-12-15; the attack card's three-line body is the
// tallest); the parcels sit centred in the space above it. 0.45 pushed every
// frame into the top half. The map chrome is hidden while the deck is up (Figma
// 505:81 item 8), so only the status bar needs clearing at the top.
const SHEET_FRACTION = 0.31;
const FIT_TOP = 120;
const FIT_TOP_BARE = 72;
// How to start's labels sit above each parcel, so the frame leaves room for
// the tallest one (three lines, ~64 dp) over the northernmost parcel.
const FIT_TOP_LABELLED = 140;
const FIT_SIDE = 48;
const FIT_SIDE_FOCUS = 32;
const FIT_MS = 600;

// Cards about one or two parcels frame them large — "the main event of the
// page" (505:81 items 2 and 3).
const FOCUS_CARDS = new Set(['claiming', 'attackDefend']);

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

/**
 * fitBounds padding [top, right, bottom, left] leaving the sheet clear. With
 * a card id (the deck is up, chrome hidden) the top only clears the status
 * bar, and focus cards use narrower sides so the parcel fills more.
 */
function tutorialFitPadding(windowHeight, cardId = null) {
  const h = finite(windowHeight) ?? 0;
  const top = cardId === 'howToStart' ? FIT_TOP_LABELLED : cardId ? FIT_TOP_BARE : FIT_TOP;
  const side = FOCUS_CARDS.has(cardId) ? FIT_SIDE_FOCUS : FIT_SIDE;
  return [top, side, Math.round(Math.max(0, h) * SHEET_FRACTION), side];
}

/** [w, s, e, n] → the { ne, sw } pair Camera.fitBounds takes, or null. */
// ~450 m at the equator: keeps a single small parcel from zooming the
// camera in to street level when it is framed on its own.
const MIN_FRAME_SPAN_DEG = 0.004;
// ~170 m: lets a single claim parcel (or an attack/defend pair) fill the frame.
const FOCUS_MIN_SPAN_DEG = 0.0015;

/** The smallest span the camera frames for `cardId`. */
function tutorialMinSpan(cardId) {
  return FOCUS_CARDS.has(cardId) ? FOCUS_MIN_SPAN_DEG : MIN_FRAME_SPAN_DEG;
}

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
  if (next.parcels.length > prev.parcels.length) return next;
  // The first pick had to bunch parcels up (only the area round the player
  // had loaded); once the wider map loads and a properly spread pick exists,
  // switch to it — once, since a spread pick is never replaced.
  if (prev.relaxed && !next.relaxed) return next;
  return prev;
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

/**
 * Where a parcel's label sits so it never covers the parcel: the parcel's
 * northern edge, at the centroid's longitude ([lng, lat] for a MarkerView
 * anchored at its bottom centre). Falls back to the centroid.
 */
function labelAboveParcel(geometry, centroid) {
  const lng = finite(centroid?.lng);
  const lat = finite(centroid?.lat);
  if (lng == null || lat == null) return null;
  let north = -Infinity;
  const rings = geometry?.type === 'Polygon'
    ? [geometry.coordinates?.[0]]
    : geometry?.type === 'MultiPolygon'
      ? (geometry.coordinates || []).map((poly) => poly?.[0])
      : [];
  for (const ring of rings) {
    for (const pt of ring || []) {
      const y = finite(pt?.[1]);
      if (y != null && y > north) north = y;
    }
  }
  return [lng, Number.isFinite(north) ? north : lat];
}

module.exports = {
  FIT_MS,
  labelAboveParcel,
  TUTORIAL_STRIDE_M,
  boundsFromBbox,
  nextTutorialSelection,
  startLabelStats,
  toLatLng,
  tutorialFitPadding,
  tutorialMinSpan,
};
