// lib/tutorialMotion.js
// Pure timing behind the Figma #refinement motion (plan 2026-11-28-004 U2):
//
//   perimeterHead  — how far round the territory the green claiming line has
//                    travelled (how-it-works "Claiming territory" card).
//   fillStep       — how many end-goal tiles are filled green, one at a time,
//                    holding full before starting over.
//   sweepFraction  — how much of the Ready screen's arm window has elapsed;
//                    the tile's lighter wedge covers that much, clockwise.
//   wedgePath      — SVG path of a clockwise pie from 12 o'clock.
//   blinkOpacity   — the trace head's blink (plan 2026-11-30-001 U3): full at
//                    the start of each cycle, dimming to a floor mid-cycle.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const PERIMETER_LOOP_MS = 2400;
const FILL_STEP_MS = 450;
const FILL_HOLD_MS = 900;
const BLINK_MS = 1000;
const BLINK_MIN_OPACITY = 0.25;

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

/** 0..1 round the perimeter; eased so the head slows into each lap. */
function perimeterHead(elapsedMs) {
  const t = finite(elapsedMs);
  if (t == null || t <= 0) return 0;
  const p = (t % PERIMETER_LOOP_MS) / PERIMETER_LOOP_MS;
  return (1 - Math.cos(Math.PI * p)) / 2;
}

/** Head opacity for elapsed ms: 1 at each cycle start, BLINK_MIN_OPACITY mid-cycle. */
function blinkOpacity(elapsedMs) {
  const t = finite(elapsedMs);
  if (t == null || t <= 0) return 1;
  const p = (t % BLINK_MS) / BLINK_MS;
  return BLINK_MIN_OPACITY + ((1 - BLINK_MIN_OPACITY) * (1 + Math.cos(2 * Math.PI * p))) / 2;
}

/** Tiles filled so far in the current cycle (0..count). */
function fillStep(elapsedMs, count) {
  const t = finite(elapsedMs);
  const n = Math.max(0, Math.floor(finite(count) ?? 0));
  if (t == null || t < 0 || n === 0) return 0;
  const cycle = n * FILL_STEP_MS + FILL_HOLD_MS;
  return Math.min(n, Math.floor((t % cycle) / FILL_STEP_MS));
}

function toMs(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'string') {
    const ms = Date.parse(v);
    return Number.isFinite(ms) ? ms : null;
  }
  return finite(v);
}

/** Elapsed fraction of the arm window, 0..1; 0 when the deadline is unknown. */
function sweepFraction({ now, armExpiresAt, windowMs }) {
  const end = toMs(armExpiresAt);
  const at = toMs(now);
  const win = finite(windowMs);
  if (end == null || at == null || win == null || win <= 0) return 0;
  const left = end - at;
  return Math.min(1, Math.max(0, 1 - left / win));
}

function fmt(n) {
  const v = Math.round(n * 100) / 100;
  return String(Object.is(v, -0) ? 0 : v);
}

/** Clockwise pie wedge from 12 o'clock covering `fraction` of the circle. */
function wedgePath(cx, cy, r, fraction) {
  const f = Math.min(1, Math.max(0, finite(fraction) ?? 0));
  if (f <= 0) return '';
  const top = `${fmt(cx)},${fmt(cy - r)}`;
  if (f >= 1) {
    const bottom = `${fmt(cx)},${fmt(cy + r)}`;
    return `M${top} A${fmt(r)},${fmt(r)} 0 1 1 ${bottom} A${fmt(r)},${fmt(r)} 0 1 1 ${top} Z`;
  }
  const a = 2 * Math.PI * f;
  const x = cx + r * Math.sin(a);
  const y = cy - r * Math.cos(a);
  const large = f > 0.5 ? 1 : 0;
  return `M${fmt(cx)},${fmt(cy)} L${top} A${fmt(r)},${fmt(r)} 0 ${large} 1 ${fmt(x)},${fmt(y)} Z`;
}

module.exports = {
  PERIMETER_LOOP_MS,
  FILL_STEP_MS,
  FILL_HOLD_MS,
  BLINK_MS,
  BLINK_MIN_OPACITY,
  perimeterHead,
  blinkOpacity,
  fillStep,
  sweepFraction,
  wedgePath,
};
