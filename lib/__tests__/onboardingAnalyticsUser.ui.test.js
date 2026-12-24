/**
 * lib/__tests__/onboardingAnalyticsUser.ui.test.js
 *
 * A new player goes SignIn -> (Username) -> Onboarding -> MainTabs and
 * never passes AuthGate in that session. Renders the real OnboardingScreen,
 * walks every step, and checks that the Clerk user id is set exactly once,
 * only after has_onboarded was saved, before the map opens; never on the
 * steps, never when the save fails. SignIn and Username never set it.
 */

import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, create } from 'react-test-renderer';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../locales/en.json';

const mockOrder = [];

jest.mock('@rnmapbox/maps', () => {
  const React = require('react');
  const Pass = ({ children }) => React.createElement(React.Fragment, null, children);
  return {
    MapView: (props) => React.createElement('MockMapView', props, props.children),
    Camera: React.forwardRef(() => null),
    MarkerView: Pass,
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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: (name) => mockOrder.push(['replace', name]) }),
}));
jest.mock('@clerk/clerk-expo', () => ({
  useAuth: () => ({ userId: 'user_2abc', getToken: async () => 'token' }),
}));
jest.mock('../supabase', () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({ data: { id: 7, username: 'scout' }, error: null }),
  };
  return { supabase: { from: () => chain } };
});
jest.mock('../homePinApi', () => ({
  setHomePin: jest.fn(async () => ({ ok: true, data: { home_city: 'Bengaluru' } })),
}));
jest.mock('../homePinCache', () => ({ saveHomePin: jest.fn() }));
let mockPatchOk = true;
jest.mock('../meApi', () => ({
  patchMe: jest.fn(async ({ fields }) => {
    mockOrder.push(['patchMe', fields]);
    return { ok: mockPatchOk };
  }),
}));
jest.mock('../analytics', () => ({
  logEvent: jest.fn(),
  setAnalyticsUser: jest.fn((id) => mockOrder.push(['setAnalyticsUser', id])),
}));

const analytics = require('../analytics');
const OnboardingScreen = require('../../screens/OnboardingScreen').default;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: 'en' });
});

let tree;
beforeEach(async () => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  mockPatchOk = true;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  await act(async () => {
    tree = create(<OnboardingScreen route={{ params: { playerId: 7 } }} />);
  });
});

afterEach(async () => {
  await act(async () => tree.unmount());
  console.error.mockRestore();
  console.log.mockRestore();
});

// The step's primary button is the last button in the footer.
async function next() {
  const buttons = tree.root.findAll(
    (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && n.type !== 'View',
  );
  await act(async () => buttons[buttons.length - 1].props.onPress());
}

async function walkToLastStep() {
  await next(); // intro -> how it works
  await next(); // -> permissions
  await next(); // grant access -> home pin
  const map = tree.root.find((n) => n.type === 'MockMapView');
  await act(async () => map.props.onPress({ geometry: { coordinates: [77.59, 12.97] } }));
  await next(); // confirm pin -> ready
  expect(analytics.logEvent).toHaveBeenCalledWith('onboarding_step', { step: 'ready' });
}

test('no user id on any onboarding step', async () => {
  await walkToLastStep();
  expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
});

test('the Clerk id is set once has_onboarded is saved, before the map opens', async () => {
  await walkToLastStep();
  await next(); // enter the map
  expect(mockOrder).toEqual([
    ['patchMe', { has_onboarded: true }],
    ['setAnalyticsUser', 'user_2abc'],
    ['replace', 'MainTabs'],
  ]);
});

test('a failed save sets no user id and does not open the map', async () => {
  mockPatchOk = false;
  await walkToLastStep();
  await next();
  expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
  expect(mockOrder).toEqual([['patchMe', { has_onboarded: true }]]);
});

test('only AuthGate and the end of onboarding set the user id; SignIn and Username never do', () => {
  const ROOT = path.join(__dirname, '..', '..');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const files = ['App.js', 'index.js', ...['components', 'lib', 'screens'].flatMap(function walk(dir) {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) return e.name === '__tests__' ? [] : walk(rel);
      return e.name.endsWith('.js') ? [rel] : [];
    });
  })];
  const setters = files.filter((f) => /\bsetAnalyticsUser\(/.test(read(f)) && f !== 'lib/analytics.js');
  expect(setters.sort()).toEqual([
    'components/AuthGate.js',
    'screens/FigmaOnboardingScreen.js',
    'screens/OnboardingScreen.js',
  ]);
  // The Figma flow sets it only after the save succeeded, before the map.
  const figma = read('screens/FigmaOnboardingScreen.js');
  expect(figma.match(/setAnalyticsUser\(/g)).toHaveLength(1);
  expect(figma.indexOf("type: 'FINISH_FAILED'")).toBeLessThan(figma.indexOf('setAnalyticsUser(userId);'));
  expect(figma.indexOf('setAnalyticsUser(userId);')).toBeLessThan(figma.indexOf("navigation.replace('MainTabs')"));
  expect(read('screens/OnboardingScreen.js').match(/setAnalyticsUser\(/g)).toHaveLength(1);
  expect(read('screens/OnboardingScreen.js')).toContain('setAnalyticsUser(clerkUserId);');
});
