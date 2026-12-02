/**
 * lib/__tests__/onboardingFlow.test.js
 *
 * Figma onboarding reducer (plan U10): screen order, side-effect order and the
 * age, pin and daily-reward rules.
 */

const flags = require('../flags');
const {
  STEPS,
  TUTORIAL_CARDS,
  TUTORIAL_NAMES,
  DEMO_CLAIM_FLAG,
  FALLBACK_CENTRES,
  fallbackCentreForLocale,
  ageBandFor,
  parseTypedAge,
  sanitizeAgeInput,
  AGE_SLIDER_MIN,
  AGE_SLIDER_MAX,
  roundPin,
  usesFigmaOnboarding,
  shouldShowReturningReward,
  initialState,
  onboardingReducer,
} = require('../onboardingFlow');

// Feeds events in order, collecting the step after each and every effect.
function run(events, start = initialState()) {
  let state = start;
  const steps = [state.step];
  const effects = [];
  for (const ev of events) {
    const prev = state;
    state = onboardingReducer(state, ev);
    if (state === prev) continue; // ignored event: no transition, no effects
    if (steps[steps.length - 1] !== state.step) steps.push(state.step);
    for (const fx of state.effects) effects.push({ after: ev.type, ...fx });
  }
  return { state, steps, effects };
}

const RAW = { lat: 12.97194, lng: 77.59369 };

// Haversine distance in metres.
function distanceM(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const UNTIL_PERMISSIONS = [
  { type: 'SPLASH_DONE' },
  { type: 'CHOOSE_EMAIL' },
  { type: 'EMAIL_SUBMITTED', codeRequired: false, needsUsername: true },
  { type: 'USERNAME_SET' },
  { type: 'AGE_SUBMITTED', age: 24 },
];

describe('fresh sign-up', () => {
  test('email walks splash → landing → form → name → age → permissions → reward → city → FTUE → welcome → cards', () => {
    const { steps, state } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: RAW, fallback: FALLBACK_CENTRES.bengaluru },
      { type: 'REWARD_COLLECT' },
      { type: 'REWARD_CLAIMED', amount: 60 },
      { type: 'REWARD_DONE' },
      { type: 'PIN_SAVED', homeCity: 'Bengaluru' },
      { type: 'CITY_NEXT' },
      { type: 'FINISHED' },
      { type: 'FTUE_GO' },
      { type: 'WELCOME_TAP' },
      { type: 'TUTORIAL_NEXT' },
      { type: 'TUTORIAL_NEXT' },
      { type: 'TUTORIAL_NEXT' },
      { type: 'TUTORIAL_NEXT' },
      { type: 'TUTORIAL_NEXT' },
    ]);
    expect(steps).toEqual([
      STEPS.SPLASH,
      STEPS.LANDING,
      STEPS.EMAIL_FORM,
      STEPS.USERNAME,
      STEPS.AGE,
      STEPS.PERMISSIONS,
      STEPS.DAILY_REWARD,
      STEPS.CITY_INTRO,
      STEPS.FINISHING,
      STEPS.FTUE,
      STEPS.WELCOME,
      STEPS.TUTORIAL,
      STEPS.DONE,
    ]);
    expect(state.homeCity).toBe('Bengaluru');
    expect(state.authMode).toBe('signup');
  });

  test('email sign-up with a required code goes through the 6-digit step', () => {
    const { steps } = run([
      { type: 'SPLASH_DONE' },
      { type: 'CHOOSE_EMAIL' },
      { type: 'EMAIL_SUBMITTED', codeRequired: true },
      { type: 'CODE_VERIFIED', needsUsername: true },
    ]);
    expect(steps).toEqual([STEPS.SPLASH, STEPS.LANDING, STEPS.EMAIL_FORM, STEPS.VERIFY_CODE, STEPS.USERNAME]);
  });

  test('Google sign-up skips the email form and code', () => {
    const { steps, state } = run([
      { type: 'SPLASH_DONE' },
      { type: 'GOOGLE_AUTH_SUCCESS', needsUsername: true },
      { type: 'USERNAME_SET' },
    ]);
    expect(steps).toEqual([STEPS.SPLASH, STEPS.LANDING, STEPS.USERNAME, STEPS.AGE]);
    expect(steps).not.toContain(STEPS.EMAIL_FORM);
    expect(steps).not.toContain(STEPS.VERIFY_CODE);
    expect(state.authMethod).toBe('google');
  });

  test('existing account signing in hands over to AuthGate', () => {
    const { steps, state } = run([
      { type: 'SPLASH_DONE' },
      { type: 'CHOOSE_SIGN_IN' },
      { type: 'EMAIL_SUBMITTED', codeRequired: false, needsUsername: false },
    ]);
    expect(state.authMode).toBe('signin');
    expect(steps[steps.length - 1]).toBe(STEPS.GATE);
  });
});

describe('tutorial cards', () => {
  test('there are five cards', () => {
    expect(TUTORIAL_CARDS.map((c) => c.id)).toEqual([
      'territories',
      'howToStart',
      'claiming',
      'attackDefend',
      'endGoal',
    ]);
  });

  test.each([0, 1, 2, 3, 4])('Skip on card %i jumps to the map and marks all five seen', (index) => {
    const events = [{ type: 'WELCOME_TAP' }];
    for (let i = 0; i < index; i += 1) events.push({ type: 'TUTORIAL_NEXT' });
    events.push({ type: 'TUTORIAL_SKIP' });
    const { state, effects } = run(events, initialState({ entry: STEPS.WELCOME }));
    expect(state.step).toBe(STEPS.DONE);
    expect(effects).toEqual([{ after: 'TUTORIAL_SKIP', type: 'markSeen', names: TUTORIAL_NAMES }]);
    expect(TUTORIAL_NAMES).toHaveLength(5);
  });

  test('Next through the last card marks all five seen', () => {
    const events = [{ type: 'WELCOME_TAP' }, ...Array(5).fill({ type: 'TUTORIAL_NEXT' })];
    const { state, effects } = run(events, initialState({ entry: STEPS.WELCOME }));
    expect(state.step).toBe(STEPS.DONE);
    expect(effects.filter((f) => f.type === 'markSeen')).toHaveLength(1);
  });

  test('the FTUE welcome comes first: LET\'S GO opens the WELCOME TO DOMINIA card', () => {
    const { steps, effects } = run([{ type: 'FTUE_GO' }, { type: 'WELCOME_TAP' }], initialState({ entry: STEPS.FTUE }));
    expect(steps).toEqual([STEPS.FTUE, STEPS.WELCOME, STEPS.TUTORIAL]);
    expect(effects).toEqual([]);
  });

  test('SKIP on the FTUE welcome or the WELCOME TO DOMINIA card ends the deck and marks it seen', () => {
    for (const entry of [STEPS.FTUE, STEPS.WELCOME]) {
      const { state, effects } = run([{ type: 'TUTORIAL_SKIP' }], initialState({ entry }));
      expect(state.step).toBe(STEPS.DONE);
      expect(effects).toEqual([{ after: 'TUTORIAL_SKIP', type: 'markSeen', names: TUTORIAL_NAMES }]);
    }
  });

  test('LET\'S GO and the welcome tap are ignored on other steps', () => {
    const atWelcome = initialState({ entry: STEPS.WELCOME });
    expect(onboardingReducer(atWelcome, { type: 'FTUE_GO' })).toBe(atWelcome);
    const atFtue = initialState({ entry: STEPS.FTUE });
    expect(onboardingReducer(atFtue, { type: 'WELCOME_TAP' })).toBe(atFtue);
  });
});

describe('location', () => {
  test('denied falls back to the locale city centre and continues', () => {
    const fallback = fallbackCentreForLocale('ru-RU');
    const { state, effects } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: false, fallback },
      { type: 'REWARD_SKIP' },
      { type: 'PIN_SAVED', homeCity: 'Saint Petersburg' },
      { type: 'CITY_NEXT' },
    ]);
    expect(state.usedFallback).toBe(true);
    expect(state.pin).toEqual(roundPin(FALLBACK_CENTRES.saintPetersburg));
    expect(effects.find((f) => f.type === 'saveHomePin')).toMatchObject(roundPin(FALLBACK_CENTRES.saintPetersburg));
    expect(state.step).toBe(STEPS.FINISHING);
  });

  test('granted with no fix also falls back', () => {
    const { state } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: null, fallback: fallbackCentreForLocale('en') },
      { type: 'REWARD_SKIP' },
    ]);
    expect(state.usedFallback).toBe(true);
    expect(state.pin).toEqual(roundPin(FALLBACK_CENTRES.bengaluru));
  });

  test('locale fallback: ru → Saint Petersburg, anything else → Bengaluru', () => {
    expect(fallbackCentreForLocale('ru')).toBe(FALLBACK_CENTRES.saintPetersburg);
    expect(fallbackCentreForLocale('en-GB')).toBe(FALLBACK_CENTRES.bengaluru);
    expect(fallbackCentreForLocale(undefined)).toBe(FALLBACK_CENTRES.bengaluru);
  });

  test('a failed pin save never blocks onboarding, and sends no second claim', () => {
    const { state, effects } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: RAW },
      { type: 'REWARD_COLLECT' },
      { type: 'REWARD_CLAIMED', amount: 60 },
      { type: 'REWARD_DONE' },
      { type: 'PIN_SAVE_FAILED' },
      { type: 'CITY_NEXT' },
    ]);
    expect(state.step).toBe(STEPS.FINISHING);
    expect(effects.filter((f) => f.type === 'claimReward')).toHaveLength(1);
  });

  test('City NEXT waits while the pin is saving', () => {
    const { state } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: RAW },
      { type: 'REWARD_SKIP' },
      { type: 'CITY_NEXT' },
    ]);
    expect(state.step).toBe(STEPS.CITY_INTRO);
  });
});

describe('age', () => {
  test('age 12 routes to the blocked screen and no PATCH /me is sent', () => {
    const { state, effects } = run([
      { type: 'SPLASH_DONE' },
      { type: 'CHOOSE_EMAIL' },
      { type: 'EMAIL_SUBMITTED', needsUsername: true },
      { type: 'USERNAME_SET' },
      { type: 'AGE_SUBMITTED', age: 12 },
    ]);
    expect(state.step).toBe(STEPS.AGE_BLOCKED);
    expect(state.ageBand).toBeNull();
    expect(effects).toEqual([]);
  });

  test('blocked player cannot reach Daily Rewards by any later event', () => {
    const start = run([{ type: 'AGE_SUBMITTED', age: 9 }], initialState({ entry: STEPS.AGE })).state;
    const { state, effects } = run(
      [{ type: 'REWARD_COLLECT' }, { type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: true, coords: RAW }, { type: 'CITY_NEXT' }],
      start,
    );
    expect(state.step).toBe(STEPS.AGE_BLOCKED);
    expect(effects).toEqual([]);
  });

  test('age 13 continues with band 13_17', () => {
    const { state, effects } = run([{ type: 'AGE_SUBMITTED', age: 13 }], initialState({ entry: STEPS.AGE }));
    expect(state.step).toBe(STEPS.PERMISSIONS);
    expect(effects).toEqual([{ after: 'AGE_SUBMITTED', type: 'patchAge', ageBand: '13_17' }]);
  });

  test('bands', () => {
    expect(ageBandFor(12)).toBeNull();
    expect(ageBandFor(13)).toBe('13_17');
    expect(ageBandFor(17)).toBe('13_17');
    expect(ageBandFor(18)).toBe('18_plus');
    expect(ageBandFor(80)).toBe('18_plus');
    expect(ageBandFor('x')).toBeNull();
  });
});

describe('silent home pin', () => {
  test('is rounded to 2 decimal places and within about 1 km of the raw position', () => {
    const { effects } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: RAW },
      { type: 'REWARD_SKIP' },
    ]);
    const save = effects.find((f) => f.type === 'saveHomePin');
    expect(save).toMatchObject({ lat: 12.97, lng: 77.59 });
    for (const v of [save.lat, save.lng]) {
      expect(Math.round(v * 100) / 100).toBe(v);
    }
    expect(distanceM(RAW, save)).toBeLessThanOrEqual(1000);
  });

  test('worst-case rounding stays within about 1 km', () => {
    const raw = { lat: 0.005, lng: 0.005 };
    expect(distanceM(raw, roundPin(raw))).toBeLessThan(1000);
    expect(roundPin({ lat: 'a', lng: 1 })).toBeNull();
    expect(roundPin({ lat: 91, lng: 1 })).toBeNull();
  });
});

describe('daily reward claim', () => {
  const atReward = () => initialState({ entry: STEPS.DAILY_REWARD });

  test('is sent the moment TAP TO COLLECT is tapped, and the screen stays up', () => {
    const s = onboardingReducer(atReward(), { type: 'REWARD_COLLECT' });
    expect(s.step).toBe(STEPS.DAILY_REWARD);
    expect(s.rewardStatus).toBe('claiming');
    expect(s.effects).toEqual([{ type: 'claimReward' }]);
  });

  test('a second tap while claiming or after claiming sends nothing', () => {
    const claiming = onboardingReducer(atReward(), { type: 'REWARD_COLLECT' });
    expect(onboardingReducer(claiming, { type: 'REWARD_COLLECT' })).toBe(claiming);
    const claimed = onboardingReducer(claiming, { type: 'REWARD_CLAIMED', amount: 60 });
    expect(onboardingReducer(claimed, { type: 'REWARD_COLLECT' })).toBe(claimed);
  });

  test('claimed shows the Gold, then REWARD_DONE opens the city intro', () => {
    const { state, steps } = run(
      [{ type: 'REWARD_COLLECT' }, { type: 'REWARD_CLAIMED', amount: 60 }],
      atReward(),
    );
    expect(state.rewardStatus).toBe('claimed');
    expect(state.rewardAmount).toBe(60);
    expect(steps).not.toContain(STEPS.CITY_INTRO);
    const done = onboardingReducer(state, { type: 'REWARD_DONE' });
    expect(done.step).toBe(STEPS.CITY_INTRO);
    expect(done.effects).toEqual([]);
  });

  test('a non-numeric amount is kept as unknown', () => {
    const { state } = run([{ type: 'REWARD_COLLECT' }, { type: 'REWARD_CLAIMED', amount: 'x' }], atReward());
    expect(state.rewardAmount).toBeNull();
  });

  test('REWARD_DONE before the claim lands is ignored', () => {
    const claiming = onboardingReducer(atReward(), { type: 'REWARD_COLLECT' });
    expect(onboardingReducer(claiming, { type: 'REWARD_DONE' })).toBe(claiming);
  });

  test('a failed claim offers retry (claims again) or skip (moves on)', () => {
    const { state } = run([{ type: 'REWARD_COLLECT' }, { type: 'REWARD_CLAIM_FAILED' }], atReward());
    expect(state.rewardStatus).toBe('failed');
    expect(state.step).toBe(STEPS.DAILY_REWARD);
    const retry = onboardingReducer(state, { type: 'REWARD_COLLECT' });
    expect(retry.effects).toEqual([{ type: 'claimReward' }]);
    expect(onboardingReducer(state, { type: 'REWARD_SKIP' }).step).toBe(STEPS.CITY_INTRO);
  });

  test('skip is ignored while a claim is in flight', () => {
    const claiming = onboardingReducer(atReward(), { type: 'REWARD_COLLECT' });
    expect(onboardingReducer(claiming, { type: 'REWARD_SKIP' })).toBe(claiming);
  });

  test('the home pin save never sends a claim', () => {
    const { effects } = run([
      ...UNTIL_PERMISSIONS,
      { type: 'PERMISSIONS_GRANT' },
      { type: 'LOCATION_RESULT', granted: true, coords: RAW },
      { type: 'REWARD_SKIP' },
      { type: 'PIN_SAVED' },
    ]);
    expect(effects.some((f) => f.type === 'claimReward')).toBe(false);
  });

  test('events outside the reward step are ignored', () => {
    const at = initialState({ entry: STEPS.PERMISSIONS });
    for (const type of ['REWARD_COLLECT', 'REWARD_CLAIMED', 'REWARD_CLAIM_FAILED', 'REWARD_DONE']) {
      expect(onboardingReducer(at, { type })).toBe(at);
    }
  });
});

describe('returning player', () => {
  test('finished onboarding with an unclaimed reward sees Daily Rewards', () => {
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: true, reward: { available: true, day: 3, amount: 60 } })).toBe(true);
  });

  test('goes straight to the map when today is already claimed or the check failed', () => {
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: true, reward: { available: false } })).toBe(false);
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: true, reward: null })).toBe(false);
  });

  test('never shows with legacy onboarding or before onboarding is finished', () => {
    expect(shouldShowReturningReward({ figma: false, hasOnboarded: true, reward: { available: true } })).toBe(false);
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: false, reward: { available: true } })).toBe(false);
  });

  test('onboarding-only (daily_reward_onboarding_only on) never shows it over the map', () => {
    const reward = { available: true, day: 3, amount: 60 };
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: true, reward, onboardingOnly: true })).toBe(false);
    expect(shouldShowReturningReward({ figma: true, hasOnboarded: true, reward, onboardingOnly: false })).toBe(true);
  });
});

describe('home_bases on', () => {
  test('the set-your-base step replaces the silent pin save', () => {
    const start = initialState({ entry: STEPS.AGE, homeBases: true });
    const { steps, effects, state } = run(
      [
        { type: 'AGE_SUBMITTED', age: 30 },
        { type: 'PERMISSIONS_GRANT' },
        { type: 'LOCATION_RESULT', granted: true, coords: RAW },
        { type: 'REWARD_COLLECT' },
        { type: 'REWARD_CLAIMED', amount: 60 },
        { type: 'REWARD_DONE' },
      ],
      start,
    );
    expect(state.step).toBe(STEPS.SET_BASE);
    expect(effects.some((f) => f.type === 'saveHomePin')).toBe(false);
    expect(state.suggestedCentre).toEqual(RAW);

    const placed = { lat: 12.981234, lng: 77.601234 };
    const after = run(
      [{ type: 'BASE_CONFIRMED', coords: placed }, { type: 'PIN_SAVED', homeCity: 'Bengaluru' }, { type: 'CITY_NEXT' }],
      state,
    );
    expect(after.effects.map((f) => f.type)).toEqual(['saveHomePin', 'finishOnboarding']);
    // The deliberate pin keeps today's precision.
    expect(after.effects[0]).toMatchObject(placed);
    expect([...steps, ...after.steps]).toContain(STEPS.CITY_INTRO);
  });
});

describe('flag choice', () => {
  beforeEach(() => {
    delete process.env.EXPO_PUBLIC_FLAG_OVERRIDES;
    flags._resetForTests();
  });
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_FLAG_OVERRIDES;
    flags._resetForTests();
  });

  test('legacy_tabs on (default) keeps today onboarding', () => {
    expect(usesFigmaOnboarding(flags.getFlag)).toBe(false);
  });

  test('legacy_tabs off runs Figma onboarding', () => {
    process.env.EXPO_PUBLIC_FLAG_OVERRIDES = JSON.stringify({ legacy_tabs: false });
    flags._resetForTests();
    expect(usesFigmaOnboarding(flags.getFlag)).toBe(true);
  });
});


describe('parseTypedAge (typed age field)', () => {
  test('whole numbers inside the slider range pass through', () => {
    expect(parseTypedAge('25')).toBe(25);
    expect(parseTypedAge(' 13 ')).toBe(13);
  });

  test('values outside the range clamp to the slider ends (1–100)', () => {
    expect(parseTypedAge('0')).toBe(1);
    expect(parseTypedAge('1')).toBe(1);
    expect(parseTypedAge('100')).toBe(100);
    expect(parseTypedAge('120')).toBe(100);
    expect(parseTypedAge('999')).toBe(100);
  });

  test('the slider runs 1–100', () => {
    expect(AGE_SLIDER_MIN).toBe(1);
    expect(AGE_SLIDER_MAX).toBe(100);
  });

  test('empty or non-whole-number input returns null', () => {
    for (const bad of ['', '   ', 'abc', '-3', '2.5', '1e2', '1000', null, undefined]) {
      expect(parseTypedAge(bad)).toBeNull();
    }
  });

  test('a typed age under 13 still routes to the blocked step', () => {
    let s = initialState();
    s = onboardingReducer(s, { type: 'SPLASH_DONE' });
    s = onboardingReducer(s, { type: 'CHOOSE_EMAIL' });
    s = onboardingReducer(s, { type: 'EMAIL_SUBMITTED', needsUsername: true });
    s = onboardingReducer(s, { type: 'USERNAME_SET' });
    s = onboardingReducer(s, { type: 'AGE_SUBMITTED', age: parseTypedAge('12') });
    expect(s.step).toBe(STEPS.AGE_BLOCKED);
    expect(s.effects).toEqual([]);
  });
});

describe('after sign-up the FTUE starts at choose-name', () => {
  const landing = () => onboardingReducer(onboardingReducer(initialState(), { type: 'SPLASH_DONE' }), { type: 'CHOOSE_EMAIL' });

  test('a verified code for a new account opens the username step', () => {
    let s = onboardingReducer(landing(), { type: 'EMAIL_SUBMITTED', codeRequired: true });
    s = onboardingReducer(s, { type: 'CODE_VERIFIED', needsUsername: true });
    expect(s.step).toBe(STEPS.USERNAME);
  });

  test('Google sign-up for a new account opens the username step', () => {
    const s = onboardingReducer(landing(), { type: 'GOOGLE_AUTH_SUCCESS', needsUsername: true });
    expect(s.step).toBe(STEPS.USERNAME);
  });

  test('an existing account goes to the gate instead', () => {
    const s = onboardingReducer(landing(), { type: 'GOOGLE_AUTH_SUCCESS', needsUsername: false });
    expect(s.step).toBe(STEPS.GATE);
  });
});

describe('back steps and the last tutorial card (Updated UX)', () => {
  const atAge = () => initialState({ entry: STEPS.AGE });
  const atCard = (index) => ({ ...initialState({ entry: STEPS.TUTORIAL }), tutorialIndex: index });

  test('an age of 12 routes to the blocked step with nothing saved', () => {
    const s = onboardingReducer(atAge(), { type: 'AGE_SUBMITTED', age: 12 });
    expect(s.step).toBe(STEPS.AGE_BLOCKED);
    expect(s.effects).toEqual([]);
  });

  test('ages 1 and 100 are accepted by the reducer as blocked and adult', () => {
    expect(onboardingReducer(atAge(), { type: 'AGE_SUBMITTED', age: 1 }).step).toBe(STEPS.AGE_BLOCKED);
    const adult = onboardingReducer(atAge(), { type: 'AGE_SUBMITTED', age: 100 });
    expect(adult.step).toBe(STEPS.PERMISSIONS);
    expect(adult.ageBand).toBe('18_plus');
  });

  test('BACK from age goes to the username step with no effects', () => {
    const s = onboardingReducer(atAge(), { type: 'BACK' });
    expect(s.step).toBe(STEPS.USERNAME);
    expect(s.effects).toEqual([]);
  });

  test('BACK from the blocked step returns to age', () => {
    const blocked = onboardingReducer(atAge(), { type: 'AGE_SUBMITTED', age: 12 });
    expect(onboardingReducer(blocked, { type: 'BACK' }).step).toBe(STEPS.AGE);
  });

  test('BACK from tutorial card 5 goes to card 4', () => {
    const s = onboardingReducer(atCard(4), { type: 'BACK' });
    expect(s.step).toBe(STEPS.TUTORIAL);
    expect(s.tutorialIndex).toBe(3);
    expect(s.effects).toEqual([]);
  });

  test('BACK on the first card does nothing', () => {
    const start = atCard(0);
    expect(onboardingReducer(start, { type: 'BACK' })).toBe(start);
  });

  test('NEXT on the last card finishes the tutorial and marks all five seen', () => {
    const s = onboardingReducer(atCard(TUTORIAL_CARDS.length - 1), { type: 'TUTORIAL_NEXT' });
    expect(s.step).toBe(STEPS.DONE);
    expect(s.effects).toEqual([{ type: 'markSeen', names: TUTORIAL_NAMES }]);
  });

  test('BACK is ignored on steps without a back action', () => {
    const start = initialState({ entry: STEPS.DAILY_REWARD });
    expect(onboardingReducer(start, { type: 'BACK' })).toBe(start);
  });
});

describe('permissions step (main\'s "Two things we need")', () => {
  const atPermissions = (opts = {}) => initialState({ entry: STEPS.PERMISSIONS, ...opts });

  test('GRANT stays on the screen, marks it requesting and asks for every permission once', () => {
    const s = onboardingReducer(atPermissions(), { type: 'PERMISSIONS_GRANT' });
    expect(s.step).toBe(STEPS.PERMISSIONS);
    expect(s.requesting).toBe(true);
    expect(s.effects).toEqual([{ type: 'requestPermissions' }]);
    expect(onboardingReducer(s, { type: 'PERMISSIONS_GRANT' })).toBe(s);
  });

  test('GRANT outside the permissions screen is ignored', () => {
    const start = initialState({ entry: STEPS.DAILY_REWARD });
    expect(onboardingReducer(start, { type: 'PERMISSIONS_GRANT' })).toBe(start);
  });

  test('a location result before GRANT is ignored', () => {
    const at = atPermissions();
    expect(onboardingReducer(at, { type: 'LOCATION_RESULT', granted: true, coords: RAW })).toBe(at);
  });

  test('location granted opens Daily Rewards and saves the rounded pin meanwhile', () => {
    const { state, effects } = run(
      [{ type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: true, coords: RAW }],
      atPermissions(),
    );
    expect(state.step).toBe(STEPS.DAILY_REWARD);
    expect(state.requesting).toBe(false);
    expect(state.pinStatus).toBe('saving');
    expect(effects.map((f) => f.type)).toEqual(['requestPermissions', 'saveHomePin']);
  });

  test('everything denied still continues to Daily Rewards, on the fallback centre', () => {
    const fallback = fallbackCentreForLocale('ru');
    const { state } = run(
      [{ type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: false, fallback }],
      atPermissions(),
    );
    expect(state.step).toBe(STEPS.DAILY_REWARD);
    expect(state.usedFallback).toBe(true);
    expect(state.pin).toEqual(roundPin(fallback));
  });

  test.each(['REWARD_SKIP', 'REWARD_UNAVAILABLE'])('%s after Daily Rewards opens the city intro with no effects', (type) => {
    const atReward = run(
      [{ type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: true, coords: RAW }],
      atPermissions(),
    ).state;
    const s = onboardingReducer(atReward, { type });
    expect(s.step).toBe(STEPS.CITY_INTRO);
    expect(s.effects).toEqual([]);
  });

  test('a pin saved while Daily Rewards is up stays on Daily Rewards', () => {
    const atReward = run(
      [{ type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: true, coords: RAW }],
      atPermissions(),
    ).state;
    const s = onboardingReducer(atReward, { type: 'PIN_SAVED', homeCity: 'Bengaluru' });
    expect(s.step).toBe(STEPS.DAILY_REWARD);
    expect(s.pinStatus).toBe('saved');
  });

  test('with home_bases on, Daily Rewards comes first and then opens set-your-base', () => {
    const { state } = run(
      [{ type: 'PERMISSIONS_GRANT' }, { type: 'LOCATION_RESULT', granted: true, coords: RAW }],
      atPermissions({ homeBases: true }),
    );
    expect(state.step).toBe(STEPS.DAILY_REWARD);
    expect(onboardingReducer(state, { type: 'REWARD_SKIP' }).step).toBe(STEPS.SET_BASE);
  });
});

describe('DEMO_CLAIM_FLAG', () => {
  it('is its own walkthrough name, apart from the deck cards', () => {
    expect(DEMO_CLAIM_FLAG).toBe('tutorial:demoClaim');
    expect(TUTORIAL_NAMES).not.toContain(DEMO_CLAIM_FLAG);
  });
});

describe('sanitizeAgeInput (keyboard age field)', () => {
  test('keeps digits only, at most three', () => {
    expect(sanitizeAgeInput('25')).toBe('25');
    expect(sanitizeAgeInput('2a5')).toBe('25');
    expect(sanitizeAgeInput('-7')).toBe('7');
    expect(sanitizeAgeInput('12.5')).toBe('125');
    expect(sanitizeAgeInput('1234')).toBe('123');
    expect(sanitizeAgeInput(' 3 0 ')).toBe('30');
  });

  test('empty, null or undefined becomes an empty string', () => {
    expect(sanitizeAgeInput('')).toBe('');
    expect(sanitizeAgeInput(null)).toBe('');
    expect(sanitizeAgeInput(undefined)).toBe('');
  });

  test('the sanitised text parses into the age the slider shows', () => {
    expect(parseTypedAge(sanitizeAgeInput('4x2'))).toBe(42);
    expect(parseTypedAge(sanitizeAgeInput('150'))).toBe(100);
    expect(parseTypedAge(sanitizeAgeInput('abc'))).toBeNull();
  });
});
