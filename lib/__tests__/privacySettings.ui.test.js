/**
 * lib/__tests__/privacySettings.ui.test.js
 *
 * Profile > Privacy and the user-id lifecycle, rendered with the REAL
 * lib/analytics.js and lib/analyticsCore.js. Only the native Firebase modules
 * and AsyncStorage are faked, so these tests see exactly what the app would
 * hand to the Analytics and Performance SDKs.
 */

import en from '../../locales/en.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mockPerf = { dataCollectionEnabled: undefined };
jest.mock('@react-native-firebase/perf', () => ({ getPerformance: () => mockPerf }));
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

let mockAuth = { isLoaded: true, userId: 'user_2abc' };
jest.mock('@clerk/clerk-expo', () => ({ useAuth: () => mockAuth }));

const URL_VAR = 'EXPO_PUBLIC_PRIVACY_POLICY_URL';
const p = en.privacySettings;

// Fresh modules per test: the analytics core keeps its state per module, so
// every test requires React, the renderer and i18n from the same new registry.
async function setup({ stored } = {}) {
  jest.resetModules();
  const React = require('react');
  const { act, create } = require('react-test-renderer');
  const i18n = require('i18next');
  const { initReactI18next } = require('react-i18next');
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: 'en',
    interpolation: { escapeValue: false },
  });
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const sdk = require('@react-native-firebase/analytics');
  const m = {
    React,
    act,
    create,
    Linking: require('react-native').Linking,
    Text: require('react-native').Text,
    AsyncStorage,
    sdk,
    analytics: require('../analytics'),
    core: require('../analyticsCore'),
    PrivacySettingsSection: require('../../components/PrivacySettingsSection').default,
    AnalyticsLifecycle: require('../../components/AnalyticsLifecycle').default,
  };
  await AsyncStorage.clear();
  if (stored) await AsyncStorage.setItem(m.core.CONSENT_KEY, stored);
  await m.analytics.initAnalytics();
  sdk.calls.length = 0;
  m.render = async (Component) => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(Component));
    });
    return tree;
  };
  m.texts = (tree) =>
    tree.root.findAllByType(m.Text).map((n) => [].concat(n.props.children).join(''));
  return m;
}

const toggle = (tree) => tree.root.find((n) => n.props.accessibilityRole === 'switch' && n.props.onPress);
const links = (tree) =>
  tree.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function');
const names = (sdk) => sdk.calls.map((c) => c[0]);

beforeEach(() => {
  delete process.env[URL_VAR];
  mockAuth = { isLoaded: true, userId: 'user_2abc' };
  mockPerf.dataCollectionEnabled = undefined;
});

afterAll(() => {
  delete process.env[URL_VAR];
});

describe('Profile > Privacy wording', () => {
  test('renders the en.json text and the profile OFF string, with no link while no URL is set', async () => {
    const m = await setup();
    const tree = await m.render(m.PrivacySettingsSection);
    expect(m.texts(tree)).toEqual([p.usageData, en.profile.off, p.usageDataDescription]);
    expect(links(tree)).toHaveLength(0);
  });

  test('shows the profile ON string with a stored yes, and the link when the URL is configured', async () => {
    process.env[URL_VAR] = 'https://example.test/privacy';
    const m = await setup({ stored: 'granted' });
    const open = jest.spyOn(m.Linking, 'openURL').mockResolvedValue(true);
    const tree = await m.render(m.PrivacySettingsSection);
    expect(m.texts(tree)).toEqual([p.usageData, en.profile.on, p.usageDataDescription, p.privacyLink, '›']);
    await m.act(async () => links(tree)[0].props.onPress());
    expect(open).toHaveBeenCalledWith('https://example.test/privacy');
  });
});

describe('the switch', () => {
  test('off stops Analytics at once: collection off, consent denied, user id cleared, data reset, Perf off', async () => {
    const { analytics, sdk, AsyncStorage, core, act, render, texts, PrivacySettingsSection } =
      await setup({ stored: 'granted' });
    analytics.setAnalyticsUser('user_2abc');
    analytics.logEvent('claim_start', { free_claim: true });
    expect(names(sdk)).toEqual(['setUserId', 'logEvent']);
    sdk.calls.length = 0;

    const tree = await render(PrivacySettingsSection);
    await act(async () => toggle(tree).props.onPress());

    expect(sdk.calls).toEqual(
      expect.arrayContaining([
        ['setUserId', null],
        ['setConsent', { analytics_storage: false, ad_storage: false, ad_user_data: false, ad_personalization: false }],
        ['setAnalyticsCollectionEnabled', false],
        ['resetAnalyticsData'],
      ]),
    );
    expect(mockPerf.dataCollectionEnabled).toBe(false);
    expect(await AsyncStorage.getItem(core.CONSENT_KEY)).toBe('denied');
    expect(texts(tree)[1]).toBe(en.profile.off);

    sdk.calls.length = 0;
    analytics.logEvent('claim_start', { free_claim: true });
    analytics.trackScreen('Map');
    expect(sdk.calls).toEqual([]);
  });

  test('on (from no choice yet) stores a yes and turns Analytics and Performance on', async () => {
    const { sdk, AsyncStorage, core, act, render, texts, PrivacySettingsSection } = await setup();
    const tree = await render(PrivacySettingsSection);
    await act(async () => toggle(tree).props.onPress());
    expect(await AsyncStorage.getItem(core.CONSENT_KEY)).toBe('granted');
    expect(sdk.calls).toEqual(expect.arrayContaining([['setAnalyticsCollectionEnabled', true]]));
    expect(mockPerf.dataCollectionEnabled).toBe(true);
    expect(texts(tree)[1]).toBe(en.profile.on);
  });
});

describe('user id', () => {
  test('Clerk being loaded and signed in does not set it: only AuthGate does', async () => {
    const { sdk, render, AnalyticsLifecycle } = await setup({ stored: 'granted' });
    await render(AnalyticsLifecycle);
    expect(names(sdk)).not.toContain('setUserId');
  });

  test('is cleared on sign-out', async () => {
    const { analytics, sdk, act, render, React, AnalyticsLifecycle } = await setup({ stored: 'granted' });
    const tree = await render(AnalyticsLifecycle);
    analytics.setAnalyticsUser('user_2abc'); // AuthGate's success path
    mockAuth = { isLoaded: true, userId: null };
    await act(async () => tree.update(React.createElement(AnalyticsLifecycle)));
    expect(sdk.calls.filter((c) => c[0] === 'setUserId')).toEqual([
      ['setUserId', 'user_2abc'],
      ['setUserId', null],
    ]);
  });

  test('is cleared when a different Clerk account becomes active', async () => {
    const { analytics, sdk, act, render, React, AnalyticsLifecycle } = await setup({ stored: 'granted' });
    const tree = await render(AnalyticsLifecycle);
    analytics.setAnalyticsUser('user_2abc');
    mockAuth = { isLoaded: true, userId: 'user_9xyz' };
    await act(async () => tree.update(React.createElement(AnalyticsLifecycle)));
    expect(sdk.calls.filter((c) => c[0] === 'setUserId').map((c) => c[1])).toEqual(['user_2abc', null]);
  });
});
