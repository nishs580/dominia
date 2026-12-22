/**
 * lib/mapChrome.js
 *
 * Map chrome visibility rules (post-review 2026-11-30).
 *
 * The territory search stays hidden through the onboarding capture: while the
 * FTUE / core-loop cards are pending, while the first-claim journey (spine)
 * runs, and while the map coach is up or about to start on the first-claim
 * target. It returns once the first territory is captured (no objective left)
 * or the capture is dismissed (coach done / skipped, spine complete).
 *
 * CommonJS, no React, so the plain-node jest suite can load it.
 */

'use strict';

const { COACH_STEPS } = require('./coachMarks');

const COACH_RUNNING = new Set([COACH_STEPS.SIDE_PANEL, COACH_STEPS.TAP_TERRITORY, COACH_STEPS.CARD]);

function shouldShowMapSearch({ figmaChrome, tutorialDone, spineActive, coachStep, objectiveActive }) {
  if (!figmaChrome) return true; // the legacy map has no top-bar search
  if (!tutorialDone) return false;
  if (spineActive) return false;
  if (COACH_RUNNING.has(coachStep)) return false;
  if (coachStep === COACH_STEPS.IDLE && objectiveActive) return false;
  return true;
}

module.exports = { shouldShowMapSearch };
