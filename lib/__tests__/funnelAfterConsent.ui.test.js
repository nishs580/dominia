/**
 * lib/__tests__/funnelAfterConsent.ui.test.js
 *
 * With the consent screen on first app open, before sign-in, the sign-up
 * funnel and onboarding events can be measured for players who allow it.
 * Uses the REAL lib/analytics.js and core (only the native Firebase modules
 * and AsyncStorage are faked), the real consent screen, the real SignInScreen
 * and the real OnboardingScreen.
 * - After Allow: the SignIn funnel events and onboarding_step reach the SDK.
 * - After Back: nothing reaches it (dropped, never queued, nothing sent after
 *   a later Allow either), and the screen asks again on the next launch.
 */

import en from '../../locales/en.json';

// The phone's storage survives a relaunch (a fresh module registry).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k) => (mockStore.has(k) ? mockStore.get(k) : null),
  setItem: async (k, v) => { mockStore.set(k, v); },
}));
jest.mock('@react-native-firebase/perf', () => ({ getPerformance: () => ({}) }));
jest.mock('@react-native-firebase/analytics', () => {
  const calls = [];
  const rec = (name) => jest.fn(async (_instance, ...args) => { calls.push([name, ...args]); });
  return {
    calls,
    getAnalytics: () => ({}),
    logEvent: rec('logEvent'),
    logScreenView: rec('logScreenView'),
    resetAnalyticsData: rec('resetAnalyticsData'),
    setAnalyticsCollectionEnabled: rec('setAnalyticsCollectionEnabled'),
    setConsent: rec('setConsent'),
    setUserId: rec('setUserId'),
  };
});

// Navigation, Clerk and the sign-in / onboarding dependencies.
const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return {
    useNavigation: () => ({ replace: mockReplace }),
    useFocusEffect: (effect) => useEffect(effect, [effect]),
    createNavigationContainerRef: () => ({ isReady: () => false }),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@clerk/clerk-expo', () => ({
  useAuth: () => ({ userId: 'user_2abc', getToken: async () => 'token' }),
  useSignIn: () => ({ isLoaded: true }),
  useSignUp: () => ({ isLoaded: true }),
  useSSO: () => ({
    startSSOFlow: async () => ({ createdSessionId: 'sess_1', setActive: async () => {} }),
  }),
}));
jest.mock('@expo-google-fonts/archivo', () => ({ useFonts: () => [true], Archivo_900Black_Italic: 'a' }));
jest.mock('@expo-google-fonts/ibm-plex-sans', () => ({ IBMPlexSans_700Bold: 'i' }));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: () => {},
  warmUpAsync: async () => {},
  coolDownAsync: async () => {},
}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'dominia://redirect' }));
jest.mock('../auth', () => ({ ensurePlayer: async () => ({ needsUsername: false, player: { id: 7 } }) }));
jest.mock('../debug', () => ({ logDebug: () => {} }));
jest.mock('@rnmapbox/maps', () => {
  const React = require('react');
  return {
    MapView: (props) => React.createElement('MockMapView', props, props.children),
    Camera: React.forwardRef(() => null),
    MarkerView: ({ children }) => React.createElement(React.Fragment, null, children),
    setAccessToken: () => {},
    StyleURL: { Dark: 'dark' },
  };
});
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  getForegroundPermissionsAsync: async () => ({ granted: false }),
  getCurrentPositionAsync: async () => null,
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-sensors', () => ({ Pedometer: { requestPermissionsAsync: async () => ({ granted: true }) } }));
jest.mock('../supabase', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { id: 7 }, error: null }) };
  return { supabase: { from: () => chain } };
});
jest.mock('../homePinApi', () => ({ setHomePin: async () => ({ ok: true, data: {} }) }));
jest.mock('../homePinCache', () => ({ saveHomePin: () => {} }));
jest.mock('../meApi', () => ({ patchMe: async () => ({ ok: true }) }));

// One app launch: a fresh module registry, so the analytics core starts from
// the stored choice only.
async function launch() {
  jest.resetModules();
  const React = require('react');
  const { act, create } = require('react-test-renderer');
  const { BackHandler, Pressable, Text } = require('react-native');
  const i18n = require('i18next');
  const { initReactI18next } = require('react-i18next');
  await i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: 'en' });
  const sdk = require('@react-native-firebase/analytics');
  const analytics = require('../analytics');
  await analytics.initAnalytics();
  const backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((e, fn) => {
    backHandlers.push(fn);
    return { remove: () => {} };
  });
  const render = async (Component, props) => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(Component, props));
    });
    return tree;
  };
  const press = async (tree, label) => {
    const btn = tree.root.find(
      (n) => typeof n.props.onPress === "function" && typeof n.type !== "string" && n.findAllByType(Text).some((t) => t.props.children === label),
    );
    await act(async () => btn.props.onPress());
  };
  const events = () => sdk.calls.filter((c) => c[0] === 'logEvent').map((c) => [c[1], c[2]]);
  return {
    act,
    analytics,
    backHandlers,
    render,
    press,
    events,
    ConsentScreen: require('../../screens/AnalyticsConsentScreen').default,
    SignInScreen: require('../../screens/SignInScreen').default,
    OnboardingScreen: require('../../screens/OnboardingScreen').default,
  };
}

async function signUpWithGoogleAndStartOnboarding(app) {
  const signIn = await app.render(app.SignInScreen, {
    navigation: { replace: () => {} },
    route: { params: { mode: 'signup' } },
  });
  await app.press(signIn, en.signIn.continueWithGoogle);
  await app.render(app.OnboardingScreen, { route: { params: { playerId: 7 } } });
}

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockStore.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

test('after Allow on first open, the SignIn funnel and onboarding_step events are sent', async () => {
  const app = await launch();
  await expect(app.analytics.shouldAskAnalyticsConsent()).resolves.toBe(true);
  const consent = await app.render(app.ConsentScreen);
  await app.press(consent, en.analyticsConsent.allow);
  expect(mockReplace).toHaveBeenLastCalledWith('AuthGate');

  await signUpWithGoogleAndStartOnboarding(app);
  expect(app.events()).toEqual([
    ['onboarding_signup_started', { method: 'google' }],
    ['onboarding_auth_completed', { method: 'google' }],
    ['onboarding_step', { step: 'intro' }],
  ]);
});

test('after Back, nothing is sent or queued, and the screen asks again next launch', async () => {
  const app = await launch();
  await app.render(app.ConsentScreen);
  await app.act(async () => { app.backHandlers[app.backHandlers.length - 1](); });
  await expect(app.analytics.shouldAskAnalyticsConsent()).resolves.toBe(false);

  await signUpWithGoogleAndStartOnboarding(app);
  expect(app.events()).toEqual([]);

  // Allowing later (Profile > Privacy) does not send the dropped events.
  await app.analytics.setAnalyticsConsent(true);
  expect(app.events()).toEqual([]);
  expect([...mockStore.values()]).toEqual(['granted']);

  const next = await launch();
  await expect(next.analytics.shouldAskAnalyticsConsent()).resolves.toBe(false); // stored yes from Profile
});

test('Back without any later choice: the next launch asks again', async () => {
  const app = await launch();
  await app.render(app.ConsentScreen);
  await app.act(async () => { app.backHandlers[app.backHandlers.length - 1](); });
  expect(mockStore.size).toBe(0);
  const next = await launch();
  await expect(next.analytics.shouldAskAnalyticsConsent()).resolves.toBe(true);
});
