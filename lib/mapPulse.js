/**
 * lib/mapPulse.js
 *
 * One pulse for the Dominia-Temp map marks (plan 2026-11-28-003):
 *   - the challenge player dot (Figma `progress-dot` + `progress-dot-pulse`):
 *     20pt lime dot, 2.8pt ink stroke, 36pt lime halo at 25% that pulses;
 *   - the attacked territory on the main map (Figma `alert-pulse`): a red ring
 *     that leaves the solid rim, grows outward and fades.
 * Both run on the brand's ambient 2000 ms cadence.
 *
 * CommonJS so the plain-node jest suite can load it.
 */

'use strict';

const PULSE_MS = 2000;

const PLAYER_DOT = Object.freeze({
  size: 20,
  stroke: 2.8,
  halo: 36,
  haloOpacity: 0.25,
});

// Figma territory-rim is ~4.5pt; the alert ring starts on it and grows to
// roughly three rim widths before it has faded out.
const RIM_WIDTH = 4.5;
const RING_MAX_WIDTH = 16;
const RING_PEAK_OPACITY = 0.8;

function clamp01(t) {
  if (t < 0) return 0;
  if (t > 1) return 1;
  return t;
}

/**
 * Ring frame for progress t (0..1 through one pulse).
 * -> { width, opacity }. NaN or reduce motion -> the resting frame (hidden).
 */
function ringFrame(t, { reduceMotion = false } = {}) {
  if (reduceMotion || Number.isNaN(Number(t))) return { width: RIM_WIDTH, opacity: 0 };
  const p = clamp01(Number(t));
  // Ease out: the ring leaves fast and settles as it fades.
  const eased = 1 - (1 - p) * (1 - p);
  return {
    width: RIM_WIDTH + (RING_MAX_WIDTH - RIM_WIDTH) * eased,
    opacity: RING_PEAK_OPACITY * (1 - p),
  };
}

module.exports = { PULSE_MS, PLAYER_DOT, RIM_WIDTH, RING_MAX_WIDTH, ringFrame };
