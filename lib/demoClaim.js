// lib/demoClaim.js
// The post-onboarding demo claim (Figma #refinement on "Challenge flow · iOS";
// plan 2026-11-28-004 U5). Pure state machine for screens/DemoClaimScreen:
//
//   popup ──START_CLAIMING──▶ ready ──START_WALK / countdown out──▶ walking
//   walking ──5 m──▶ securing ──▶ claimed ──▶ done
//   walking ──CANCEL──▶ confirmCancel ──KEEP──▶ walking
//                                     └─CONFIRM_CANCEL──▶ cancelling ──▶ done
//   walking ──window out──▶ failed ──CLOSE──▶ done
//   popup / ready ──CLOSE──▶ done
//
// App-only: nothing here talks to the server or spends Gold. Distance is the
// screen's job (GPS path and step count, see pathStep / stepDistance); the
// reducer keeps the furthest value it has seen.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const DEMO_DISTANCE_M = 5;
const DEMO_WINDOW_MIN = 10;
const DEMO_ARM_S = 59;
const DEMO_GOLD_SHOWN = 10; // printed on the CTA, never charged
const STRIDE_M = 0.75;
const MAX_JUMP_M = 30; // a GPS hop longer than this between fixes is noise
const DEMO_SIDE_M = 30; // the demo square's side
const DEMO_OFFSET_M = 25; // its centre, north of the player

const PHASES = ['popup', 'ready', 'walking', 'confirmCancel', 'securing', 'cancelling', 'claimed', 'failed', 'done'];

function initialDemoState() {
  return { phase: 'popup', armExpiresAt: null, windowExpiresAt: null, metres: 0 };
}

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

function startWalk(s, now) {
  return { ...s, phase: 'walking', windowExpiresAt: now + DEMO_WINDOW_MIN * 60000, metres: 0 };
}

function demoReducer(s, e) {
  const now = finite(e?.now);
  switch (e?.type) {
    case 'START_CLAIMING':
      if (s.phase !== 'popup' || now == null) return s;
      return { ...s, phase: 'ready', armExpiresAt: now + DEMO_ARM_S * 1000 };

    case 'START_WALK':
      if (s.phase !== 'ready' || now == null) return s;
      return startWalk(s, now);

    case 'ARM_TICK':
      if (s.phase !== 'ready' || now == null || now < s.armExpiresAt) return s;
      return startWalk(s, now);

    case 'DISTANCE': {
      if (s.phase !== 'walking' && s.phase !== 'confirmCancel') return s;
      const m = finite(e.metres);
      if (m == null || m <= s.metres) return s;
      if (m >= DEMO_DISTANCE_M && s.phase === 'walking') return { ...s, metres: m, phase: 'securing' };
      return { ...s, metres: m };
    }

    case 'WINDOW_TICK':
      if (s.phase !== 'walking' || now == null || now < s.windowExpiresAt) return s;
      return { ...s, phase: 'failed' };

    case 'CANCEL':
      if (s.phase !== 'walking') return s;
      return { ...s, phase: 'confirmCancel' };

    case 'KEEP':
      if (s.phase !== 'confirmCancel') return s;
      if (s.metres >= DEMO_DISTANCE_M) return { ...s, phase: 'securing' };
      return { ...s, phase: 'walking' };

    case 'CONFIRM_CANCEL':
      if (s.phase !== 'confirmCancel') return s;
      return { ...s, phase: 'cancelling' };

    case 'STATUS_DONE':
      if (s.phase === 'securing') return { ...s, phase: 'claimed' };
      if (s.phase === 'claimed' || s.phase === 'cancelling') return { ...s, phase: 'done' };
      return s;

    case 'CLOSE':
      if (s.phase === 'popup' || s.phase === 'ready' || s.phase === 'failed') return { ...s, phase: 'done' };
      if (s.phase === 'walking') return { ...s, phase: 'confirmCancel' };
      return s;

    default:
      return s;
  }
}

/** 0..1 of the 5 m. */
function demoProgress(s) {
  return Math.min(1, Math.max(0, (s?.metres ?? 0) / DEMO_DISTANCE_M));
}

const M_PER_DEG_LAT = 111320;

/** The demo square: DEMO_SIDE_M a side, centred DEMO_OFFSET_M north of `centre`. */
function demoTerritory(centre) {
  const lat0 = finite(centre?.lat);
  const lng0 = finite(centre?.lng);
  if (lat0 == null || lng0 == null) return null;
  const mPerDegLng = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180) || M_PER_DEG_LAT;
  const cLat = lat0 + DEMO_OFFSET_M / M_PER_DEG_LAT;
  const dLat = DEMO_SIDE_M / 2 / M_PER_DEG_LAT;
  const dLng = DEMO_SIDE_M / 2 / mPerDegLng;
  const sw = [lng0 - dLng, cLat - dLat];
  const se = [lng0 + dLng, cLat - dLat];
  const ne = [lng0 + dLng, cLat + dLat];
  const nw = [lng0 - dLng, cLat + dLat];
  return { type: 'Polygon', coordinates: [[sw, se, ne, nw, sw]] };
}

/** Metres for a step count. */
function stepDistance(steps) {
  const n = finite(steps);
  return n != null && n > 0 ? n * STRIDE_M : 0;
}

/** Metres between two fixes; 0 for a missing fix or an implausible jump. */
function pathStep(a, b) {
  const lat1 = finite(a?.lat);
  const lng1 = finite(a?.lng);
  const lat2 = finite(b?.lat);
  const lng2 = finite(b?.lng);
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const d = 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
  return d > MAX_JUMP_M ? 0 : d;
}

module.exports = {
  DEMO_DISTANCE_M,
  DEMO_WINDOW_MIN,
  DEMO_ARM_S,
  DEMO_GOLD_SHOWN,
  STRIDE_M,
  MAX_JUMP_M,
  PHASES,
  initialDemoState,
  demoReducer,
  demoProgress,
  demoTerritory,
  stepDistance,
  pathStep,
};
