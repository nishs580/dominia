/**
 * lib/__tests__/winScreens.test.js
 *
 * Mounts the real win screens in the installed React Navigation stack and
 * plays each way a win can end: which exits ask for a store review, when, and
 * where SHARE appears. Native modules, the server and the map are fakes.
 */

const React = require('react');
const renderer = require('react-test-renderer');
const { createLoader } = require('./helpers/loadApp');

const { act } = renderer;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__DEV__ = false;
const GEO = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
const LEGACY = { claim_celebration: true, contest_result_screen: true, legacy_tabs: true };
const FIGMA = { claim_celebration: false, contest_result_screen: false, legacy_tabs: false };
const OLD_OVERLAY = { claim_celebration: false, contest_result_screen: false, legacy_tabs: true };

const noop = () => {};
const Blank = () => null;

/** A module whose unlisted exports are components that render nothing. */
const fake = (known = {}) => new Proxy({ __esModule: true, default: Blank, ...known }, {
  get: (target, key) => (key in target ? target[key] : Blank),
});

let app = null;

function startApp({ flags, screen, params, secure }) {
  const saved = new Map();
  const world = {
    saved,
    requestReview: jest.fn(async () => {}),
    share: jest.fn(async () => ({ action: 'dismissedAction' })),
    secureClaim: jest.fn(async () => secure),
    onResolved: null,
    appListeners: new Set(),
  };
  const anim = { start: (cb) => cb?.({ finished: true }), stop: noop };
  class Value {
    setValue() {}
    interpolate() { return 0; }
  }
  const reactNative = fake({
    View: 'View',
    Text: 'Text',
    ScrollView: 'ScrollView',
    Pressable: ({ children, ...props }) => React.createElement(
      'Pressable', props, typeof children === 'function' ? children({ pressed: false }) : children,
    ),
    Modal: 'Modal',
    StyleSheet: { create: (s) => s, absoluteFillObject: {}, absoluteFill: {} },
    Animated: { View: 'View', Text: 'Text', Value, createAnimatedComponent: (c) => c, timing: () => anim, parallel: () => anim, sequence: () => anim, loop: () => anim },
    Easing: { bezier: () => noop },
    AccessibilityInfo: { announceForAccessibility: noop, isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove: noop }) },
    AppState: {
      currentState: 'active',
      addEventListener: (_, fn) => { world.appListeners.add(fn); return { remove: () => world.appListeners.delete(fn) }; },
    },
    useWindowDimensions: () => ({ width: 400, height: 800 }),
    Platform: { OS: 'android', select: (o) => o.android },
    Share: { share: world.share },
    Linking: {},
  });
  const t = (key) => key;
  const getFlag = (name) => flags[name];
  const stubs = {
    react: React,
    'react-native': reactNative,
    'react-native-svg': fake(),
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
    'react-i18next': { useTranslation: () => ({ t, i18n: { language: 'en' } }) },
    '@clerk/clerk-expo': { useAuth: () => ({ userId: 'u1', getToken: async () => 'tok' }) },
    expo: { requireOptionalNativeModule: () => ({}) },
    'expo-store-review': { isAvailableAsync: async () => true, requestReview: world.requestReview },
    'expo-constants': { __esModule: true, default: { expoConfig: { version: '1.0.0' } } },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: async (k) => saved.get(k) ?? null,
        setItem: async (k, v) => { saved.set(k, v); },
        removeItem: async (k) => { saved.delete(k); },
      },
    },
    'expo-location': {
      Accuracy: {},
      requestForegroundPermissionsAsync: async () => ({ status: 'denied' }),
      stopLocationUpdatesAsync: async () => {},
    },
    'expo-task-manager': { defineTask: noop, isTaskDefined: () => true },
    'expo-sensors': {
      Pedometer: { isAvailableAsync: async () => false },
      Accelerometer: { isAvailableAsync: async () => false, setUpdateInterval: noop, addListener: () => ({ remove: noop }) },
    },
    'lib/health': { getSdkStatus: async () => 0, SdkAvailabilityStatus: { SDK_AVAILABLE: 3 }, initialize: async () => false },
    'lib/claimWalkSamples': { noteGaitWindow: noop, start: noop, stop: noop, flushNow: async () => {}, enqueueSample: noop, onAppStateChange: noop },
    'lib/supabase': { supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) } },
    'lib/debug': { logDebug: noop },
    'lib/walkthroughFlags': { hasFired: async () => true, markFired: noop },
    'lib/flags': { useFlag: getFlag, getFlag, holdFlagChanges: () => noop, getEconomy: () => ({}) },
    'lib/claimCompletion': { ...require('../claimCompletion'), secureClaim: world.secureClaim },
    'lib/haptics': { claimHaptic: noop, contestHaptic: noop, milestoneHaptic: noop },
    'lib/claimApi': { activateClaim: async () => ({ ok: false }) },
    'lib/claim': fake({ loadPlayerStride: async () => ({ strideM: 0.75, sessions: 0 }), CLAIM_CONSTANTS: {} }),
    'lib/contestWalk': {
      start: (opts) => { world.onResolved = opts.onResolved; },
      stop: noop,
      enqueueSample: noop,
      flushNow: noop,
      getOpponentPct: () => undefined,
      getCumulativeDistance: () => 0,
      onAppStateChange: noop,
    },
    'lib/firstClaimApi': { fetchFirstClaimObjective: async () => ({ ok: false }) },
    'lib/resourceIntro': { maybeExplainResources: noop },
    'lib/territoryShapeApi': { fetchTerritoryShape: async () => null },
    'components/ChallengeMap': fake(),
    'components/ConnectionBanner': fake({ useConnectionLost: () => false }),
    'components/ChallengeTerritoryTile': fake(),
    'components/CountdownSweep': fake(),
    'components/TerritorySilhouette': fake(),
    'components/CountUpText': fake(),
  };
  const load = createLoader(stubs);
  const core = load('node_modules/@react-navigation/core/lib/module/index.js');
  stubs['@react-navigation/native'] = core;
  const { navigationRef } = load('lib/navigation.js');

  // Every stack route stays mounted, as in the native stack.
  const Stack = core.createNavigatorFactory(({ children, initialRouteName }) => {
    const { state, descriptors, NavigationContent } = core.useNavigationBuilder(core.StackRouter, { children, initialRouteName });
    return React.createElement(NavigationContent, null, state.routes.map((r) => React.createElement(React.Fragment, { key: r.key }, descriptors[r.key].render())));
  })();
  const Tab = core.createNavigatorFactory(({ children }) => {
    const { state, descriptors, NavigationContent } = core.useNavigationBuilder(core.TabRouter, { children });
    return React.createElement(NavigationContent, null, descriptors[state.routes[state.index].key].render());
  })();
  const Tabs = () => React.createElement(Tab.Navigator, null,
    React.createElement(Tab.Screen, { name: 'Map', component: Blank }),
    React.createElement(Tab.Screen, { name: 'Alliance', component: Blank }));
  const el = (name, component) => React.createElement(Stack.Screen, { name, component });

  act(() => {
    world.tree = renderer.create(
      React.createElement(core.BaseNavigationContainer, { ref: navigationRef },
        React.createElement(Stack.Navigator, { initialRouteName: 'MainTabs' },
          el('MainTabs', Tabs),
          el('Chat', Blank),
          el('ActiveClaim', load('screens/ActiveClaimScreen.js').default),
          el('ClaimSuccessScreen', load('screens/ClaimSuccessScreen.js').default),
          el('ContestResultScreen', load('screens/ContestResultScreen.js').default))),
    );
  });
  act(() => navigationRef.navigate(screen, params));

  world.nav = navigationRef;
  world.claimState = load('lib/claimState.js');
  world.here = () => navigationRef.getCurrentRoute()?.name;
  world.buttons = (label) => world.tree.root.findAll((n) => n.type === 'Pressable'
    && (n.props.accessibilityLabel === label
      || n.findAll((c) => c.type === 'Text' && c.props.children === label).length > 0));
  world.press = async (label) => {
    const [button] = world.buttons(label);
    if (!button) throw new Error(`No button "${label}"`);
    await act(async () => { button.props.onPress(); });
  };
  app = world;
  return world;
}

const pass = (ms) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const back = () => act(async () => { app.nav.goBack(); });

const CLAIM = { mode: 'claim', territoryId: 't1', playerId: 'p1', territoryName: 'Cubbon Park', perimeterDistance: 100, territoryGeojson: GEO };
const NEW_CLAIM = { ok: true, data: { already_completed: false, xp_awarded: 1, resources_awarded: { gold: 1 } } };
const OLD_CLAIM = { ok: true, data: { ...NEW_CLAIM.data, already_completed: true } };
const FAILED = { ok: false, code: 'network_error', context: {}, status: 0 };

async function walkClaim(flags, secure, extra) {
  startApp({ flags, screen: 'ActiveClaim', params: { ...CLAIM, ...extra }, secure });
  await pass(0);
  await act(async () => { app.claimState.setTick({ distanceM: 100, completed: true }); });
  await pass(700);
  return app;
}

async function walkContest(flags, role, outcome, extra) {
  startApp({
    flags,
    screen: 'ActiveClaim',
    params: { ...CLAIM, mode: 'contest', contestId: 'c1', requiredWalkM: 100, role, ...extra },
  });
  await pass(0);
  await act(async () => { app.onResolved({ outcome, resources_awarded: { iron: 0, stone: 0, gold: 0, morale: 0 } }); });
  return app;
}

const consoleError = console.error;
beforeAll(() => {
  // jest-expo's renderer announces its own deprecation on every mount; every
  // other error still prints.
  console.error = (...args) => {
    if (!String(args[0]).includes('react-test-renderer is deprecated')) consoleError(...args);
  };
});
afterAll(() => { console.error = consoleError; });
// The first mount compiles every screen; keep that out of the first test's time.
beforeAll(async () => {
  startApp({ flags: LEGACY, screen: 'Chat' });
  await act(async () => { app.tree.unmount(); });
}, 60000);
beforeEach(() => { jest.useFakeTimers(); });
afterEach(async () => {
  await act(async () => { app?.tree?.unmount(); });
  jest.useRealTimers();
});

const asked = () => app.requestReview.mock.calls.length;

/** Nothing during the 3.2 s celebration, then one request. */
async function expectAskAfterCelebration() {
  await pass(3300);
  expect(asked()).toBe(0);
  await pass(300);
  expect(asked()).toBe(1);
  expect(app.saved.get('dominia:storeReview:lastVersion')).toBe('1.0.0');
}

async function expectNeverAsked() {
  await pass(10000);
  expect(asked()).toBe(0);
  expect(app.saved.has('dominia:storeReview:lastVersion')).toBe(false);
}

describe('ClaimSuccessScreen', () => {
  test('new claim, back to map: asks once, after the celebration', async () => {
    await walkClaim(LEGACY, NEW_CLAIM);
    expect(app.here()).toBe('ClaimSuccessScreen');
    await pass(5000);
    expect(asked()).toBe(0); // never while the win is on screen
    await app.press('claimSuccess.backToMap');
    expect(app.here()).toBe('Map');
    await expectAskAfterCelebration();
    // The win is still mounted beneath the map: leaving it again asks nothing.
    await back();
    await back();
    await pass(5000);
    expect(asked()).toBe(1);
  });

  test('Android back asks right away', async () => {
    await walkClaim(LEGACY, NEW_CLAIM);
    await back();
    expect(app.here()).toBe('ActiveClaim');
    await pass(0);
    expect(asked()).toBe(1);
  });

  test('opening another screen during the wait skips and saves nothing', async () => {
    await walkClaim(LEGACY, NEW_CLAIM);
    await app.press('claimSuccess.backToMap');
    await pass(1000);
    await act(async () => { app.nav.navigate('Chat'); });
    await expectNeverAsked();
  });

  test.each([['repeat completion', OLD_CLAIM], ['error', FAILED]])('%s never asks', async (_, result) => {
    await walkClaim(LEGACY, result);
    await app.press('claimSuccess.backToMap');
    await expectNeverAsked();
  });

  test('SHARE opens the menu and stays on the screen; absent on an error', async () => {
    await walkClaim(LEGACY, NEW_CLAIM);
    await app.press('shareTerritory.button');
    expect(app.share).toHaveBeenCalledTimes(1);
    expect(app.here()).toBe('ClaimSuccessScreen');
    await act(async () => { app?.tree?.unmount(); });
    await walkClaim(LEGACY, FAILED);
    expect(app.buttons('shareTerritory.button')).toHaveLength(0);
  });
});

describe('ContestResultScreen', () => {
  test.each([['attacker', 'attacker_won'], ['defender', 'defender_won']])('%s win asks after the celebration', async (role, outcome) => {
    await walkContest(LEGACY, role, outcome);
    expect(app.here()).toBe('ContestResultScreen');
    expect(app.buttons('shareTerritory.button')).toHaveLength(0);
    await app.press('contestResult.backToMap');
    await expectAskAfterCelebration();
  });

  test.each([['attacker', 'defender_won'], ['defender', 'attacker_won']])('%s loss never asks', async (role, outcome) => {
    await walkContest(LEGACY, role, outcome);
    await app.press('contestResult.backToMap');
    await expectNeverAsked();
  });

  test('opened from a notification, no geometry: asks right away', async () => {
    startApp({ flags: LEGACY, screen: 'ContestResultScreen', params: { outcome: 'attacker_won', role: 'attacker', territoryId: 't1' } });
    await pass(0);
    await app.press('contestResult.backToMap');
    await pass(0);
    expect(asked()).toBe(1);
  });
});

describe('ActiveClaimScreen, new design overlay', () => {
  const continueKey = (state) => app.tree.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityHint === 'challengeResult.figma.tapToContinue');
  const tapOverlay = async () => {
    const [overlay] = continueKey();
    await act(async () => { overlay.props.onPress(); });
  };

  test('new claim: SHARE does not continue; tapping the screen does, then asks', async () => {
    await walkClaim(FIGMA, NEW_CLAIM);
    const [share] = app.buttons('shareTerritory.button');
    const [overlay] = continueKey();
    // Outside the continue target, so a tap cannot reach both.
    expect(overlay.findAll((n) => n === share)).toHaveLength(0);
    await app.press('shareTerritory.button');
    await pass(5000);
    expect(app.share).toHaveBeenCalledTimes(1);
    expect(app.here()).toBe('ActiveClaim');
    expect(asked()).toBe(0);
    await tapOverlay();
    expect(app.here()).toBe('Map');
    await expectAskAfterCelebration();
  });

  test('Android back from the overlay asks right away', async () => {
    await walkClaim(FIGMA, NEW_CLAIM);
    await back();
    expect(app.here()).toBe('Map');
    await pass(0);
    expect(asked()).toBe(1);
  });

  test('repeat completion never asks', async () => {
    await walkClaim(FIGMA, OLD_CLAIM);
    await tapOverlay();
    await expectNeverAsked();
  });

  test.each([
    ['attacker', 'attacker_won', true],
    ['defender', 'defender_won', true],
    ['attacker', 'defender_won', false],
    ['defender', 'attacker_won', false],
  ])('%s, %s: no SHARE, asks = %s', async (role, outcome, asks) => {
    await walkContest(FIGMA, role, outcome);
    expect(app.buttons('shareTerritory.button')).toHaveLength(0);
    await tapOverlay();
    if (asks) await expectAskAfterCelebration();
    else await expectNeverAsked();
  });
});

describe('ActiveClaimScreen, older design', () => {
  test('a claim that goes straight to the map asks after the celebration', async () => {
    await walkClaim(OLD_OVERLAY, NEW_CLAIM);
    expect(app.here()).toBe('Map');
    await expectAskAfterCelebration();
  });

  test('straight to the map without geometry asks right away', async () => {
    await walkClaim(OLD_OVERLAY, NEW_CLAIM, { territoryGeojson: null });
    expect(app.here()).toBe('Map');
    expect(asked()).toBe(1);
  });

  test.each([['repeat completion', OLD_CLAIM], ['error', FAILED]])('%s never asks', async (_, result) => {
    await walkClaim(OLD_OVERLAY, result);
    if (app.here() !== 'Map') await app.press('claimSuccess.backToMap');
    await expectNeverAsked();
  });

  test('contest win asks, loss does not', async () => {
    await walkContest(OLD_OVERLAY, 'attacker', 'attacker_won');
    await app.press('challengeResult.continue');
    await expectAskAfterCelebration();
    await act(async () => { app?.tree?.unmount(); });
    await walkContest(OLD_OVERLAY, 'defender', 'attacker_won');
    await app.press('challengeResult.continue');
    await expectNeverAsked();
  });

  test('a cancelled walk never asks', async () => {
    startApp({ flags: OLD_OVERLAY, screen: 'ActiveClaim', params: CLAIM });
    await pass(0);
    await back();
    expect(app.here()).toBe('Map');
    await expectNeverAsked();
  });
});
