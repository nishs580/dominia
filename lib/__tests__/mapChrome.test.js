const { shouldShowMapSearch } = require('../mapChrome');
const { COACH_STEPS } = require('../coachMarks');

const done = { figmaChrome: true, tutorialDone: true, spineActive: false, coachStep: COACH_STEPS.DONE, objectiveActive: false };

describe('map search visibility (post-review: hidden through the onboarding capture)', () => {
  test('shown once onboarding is over', () => {
    expect(shouldShowMapSearch(done)).toBe(true);
  });

  test('hidden while the core-loop cards / FTUE are still pending', () => {
    expect(shouldShowMapSearch({ ...done, tutorialDone: false })).toBe(false);
  });

  test('hidden while the first-claim journey runs', () => {
    expect(shouldShowMapSearch({ ...done, spineActive: true })).toBe(false);
  });

  test.each([COACH_STEPS.SIDE_PANEL, COACH_STEPS.TAP_TERRITORY, COACH_STEPS.CARD])('hidden during coach step %s', (coachStep) => {
    expect(shouldShowMapSearch({ ...done, coachStep, objectiveActive: true })).toBe(false);
  });

  test('hidden while the coach is about to start on the first-claim target', () => {
    expect(shouldShowMapSearch({ ...done, coachStep: COACH_STEPS.IDLE, objectiveActive: true })).toBe(false);
  });

  test('back after the capture (no objective left) or after dismissing the coach', () => {
    expect(shouldShowMapSearch({ ...done, coachStep: COACH_STEPS.IDLE, objectiveActive: false })).toBe(true);
    expect(shouldShowMapSearch({ ...done, coachStep: COACH_STEPS.DONE, objectiveActive: true })).toBe(true);
  });

  test('legacy chrome has no search to hide', () => {
    expect(shouldShowMapSearch({ ...done, figmaChrome: false, tutorialDone: false })).toBe(true);
  });
});
