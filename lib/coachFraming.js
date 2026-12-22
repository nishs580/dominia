// lib/coachFraming.js
// Coach step B2 ("Let's capture your first territory…"): where the camera
// frames the first-claim target, and where the bubble sits so its pointer
// lands under it (Figma Dominia-Temp 67:710; plan 2026-11-30-003).
//
// CommonJS, no React, so the plain-node jest suite can load it.

const { bboxOf } = require('./tutorialParcels');
const { boundsFromBbox } = require('./tutorialMapMarks');

// The player is framed with the target only within this distance; further
// away the frame is the target alone. 2.5 km left a target 1.3 km away as a
// speck that was hard to tap without zooming in (Figma 1273:2 item 6).
const COACH_FRAME_MAX_SPAN_M = 300;

// Fit padding: clears the HUD + search on top; the lower part of the screen
// is left for the bubble and footer, so the target lands in the upper third.
const FIT_TOP = 150;
const FIT_LEFT = 32;
const FIT_RIGHT = 80; // the five-tile side rail sits on the right edge
const FIT_BOTTOM_FRACTION = 0.45;

// Bubble geometry (components/CoachMark.js territoryBubble).
const BUBBLE_SIDE = 32;
const BUBBLE_GAP = 12; // below the target's lower edge
const BUBBLE_MAX_H = 90; // two-to-three lines of body copy
const FOOTER_H = 96; // progress dashes + SKIP
const HUD_H = 120; // top bar + search
const POINTER_W = 16;
const POINTER_INSET = 8;

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

function metresBetween(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function targetBbox(geometry) {
  return geometry ? bboxOf([{ geometry }]) : null;
}

/**
 * Camera bounds for B2: the target, plus the player when they are within
 * COACH_FRAME_MAX_SPAN_M of it. Null when the target has no polygon.
 * @returns {{ ne: number[], sw: number[] } | null}
 */
function coachFrameBounds({ geometry, player }) {
  const bbox = targetBbox(geometry);
  if (!bbox) return null;
  let [w, s, e, n] = bbox;
  const lng = finite(player?.lng);
  const lat = finite(player?.lat);
  if (lng != null && lat != null) {
    const centre = { lng: (w + e) / 2, lat: (s + n) / 2 };
    if (metresBetween(centre, { lng, lat }) <= COACH_FRAME_MAX_SPAN_M) {
      w = Math.min(w, lng);
      e = Math.max(e, lng);
      s = Math.min(s, lat);
      n = Math.max(n, lat);
    }
  }
  return boundsFromBbox([w, s, e, n]);
}

/** Camera.fitBounds padding [top, right, bottom, left] for B2. */
function coachFitPadding(windowHeight) {
  const h = Math.max(0, finite(windowHeight) ?? 0);
  return [FIT_TOP, FIT_RIGHT, Math.round(h * FIT_BOTTOM_FRACTION), FIT_LEFT];
}

/** [lng, lat] the bubble points at: the middle of the target's lower edge. */
function coachAnchorCoordinate(geometry) {
  const bbox = targetBbox(geometry);
  if (!bbox) return null;
  const [w, s, e] = bbox;
  return [(w + e) / 2, s];
}

/**
 * [lng, lat] of the name · distance chip: the middle of the target's upper
 * edge (the chip is anchored bottom-centre there), so it stays inside the
 * framed area instead of running off under the side rail.
 */
function coachChipCoordinate(geometry) {
  const bbox = targetBbox(geometry);
  if (!bbox) return null;
  return [(bbox[0] + bbox[2]) / 2, bbox[3]];
}

/**
 * Bubble placement under the projected anchor `point` ([x, y] in dp, relative
 * to the map view). Null when the point is unknown or off the usable map
 * area — the caller then shows the bubble at its fixed fallback position.
 * @returns {{ top: number, pointerLeft: number } | null}
 */
function coachBubblePlacement({ point, winW, winH }) {
  if (!Array.isArray(point)) return null;
  const x = finite(point[0]);
  const y = finite(point[1]);
  const w = finite(winW);
  const h = finite(winH);
  if (x == null || y == null || w == null || h == null) return null;
  if (x < 0 || x > w || y < 0 || y > h - FOOTER_H) return null;
  const top = Math.min(Math.max(y + BUBBLE_GAP, HUD_H), h - FOOTER_H - BUBBLE_MAX_H);
  const bubbleW = w - BUBBLE_SIDE * 2;
  const pointerLeft = Math.min(
    Math.max(Math.round(x - BUBBLE_SIDE - POINTER_W / 2), POINTER_INSET),
    bubbleW - POINTER_W - POINTER_INSET,
  );
  return { top, pointerLeft };
}

module.exports = {
  COACH_FRAME_MAX_SPAN_M,
  coachFrameBounds,
  coachFitPadding,
  coachAnchorCoordinate,
  coachChipCoordinate,
  coachBubblePlacement,
};
