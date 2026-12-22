/**
 * lib/__tests__/pushColdStartConsent.ui.test.js
 *
 * Cold start from a notification tap on a phone that has not answered the
 * consent screen yet. FcmLifecycle calls navigateToAfterAuthGate (the real
 * lib/navigation.js) before AuthGate has routed. The real React Navigation
 * stack then runs AuthGate -> AnalyticsConsent -> AuthGate -> MainTabs, using
 * the real AuthGate and the real consent screen. The push target must still be
 * reached once MainTabs is on screen, and not before.
 */

import React from 'react';
import { BackHandler, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import en from '../../locales/en.json';

let mockAsk;
jest.mock('../analytics', () => ({
  shouldAskAnalyticsConsent: jest.fn(async () => mockAsk),
  setAnalyticsConsent: jest.fn(async () => { mockAsk = false; }),
  dismissAnalyticsConsent: jest.fn(() => { mockAsk = false; }),
  setAnalyticsUser: jest.fn(),
  trackScreen: jest.fn(),
}));
jest.mock('@clerk/clerk-expo', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: 'user_2abc', getToken: async () => 'token' }),
}));
jest.mock('../supabase', () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    abortSignal: () => chain,
    maybeSingle: async () => ({ data: { id: 7, has_onboarded: true }, error: null }),
  };
  return { supabase: { from: () => chain } };
});

const { navigationRef, onNavigationReady, navigateToAfterAuthGate } = require('../navigation');
const AuthGate = require('../../components/AuthGate').default;
const AnalyticsConsentScreen = require('../../screens/AnalyticsConsentScreen').default;

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const Map = () => <Text>map</Text>;
const Profile = () => <Text>profile</Text>;
const ChatRoom = () => <Text>chat room</Text>;
const Tabs = () => (
  <Tab.Navigator>
    <Tab.Screen name="Map" component={Map} />
    <Tab.Screen name="Profile" component={Profile} />
  </Tab.Navigator>
);

function App() {
  return (
    <NavigationContainer ref={navigationRef} onReady={onNavigationReady}>
      <Stack.Navigator initialRouteName="AuthGate" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="AuthGate" component={AuthGate} />
        <Stack.Screen name="AnalyticsConsent" component={AnalyticsConsentScreen} />
        <Stack.Screen name="MainTabs" component={Tabs} />
        <Stack.Screen name="ChatRoom" component={ChatRoom} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const flush = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  }
};
const routeNames = () => navigationRef.getRootState()?.routes.map((r) => r.name);
const focused = () => navigationRef.getCurrentRoute()?.name;
const button = (tree, label) =>
  tree.root.find((n) => n.props.accessibilityRole === 'button' && n.findAllByType(Text).some((t) => t.props.children === label));

let tree;
let backHandlers;
beforeAll(async () => {
  await i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: 'en' });
});
beforeEach(() => {
  mockAsk = true;
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((e, fn) => {
    backHandlers.push(fn);
    return { remove: () => { backHandlers = backHandlers.filter((h) => h !== fn); } };
  });
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => {
  await act(async () => tree.unmount());
  console.log.mockRestore();
});

async function coldStart(target, params) {
  // FcmLifecycle's getInitialNotification path runs before AuthGate routes.
  navigateToAfterAuthGate(target, params);
  await act(async () => {
    tree = create(<App />);
  });
  await flush();
}

test('first open: the consent screen is shown first and the push waits behind it', async () => {
  await coldStart('ChatRoom', { roomId: 'r1' });
  expect(routeNames()).toEqual(['AnalyticsConsent']);
  expect(focused()).toBe('AnalyticsConsent');
});

test('after Allow, the stack goes on through AuthGate to the map, then to the push target', async () => {
  await coldStart('ChatRoom', { roomId: 'r1' });
  await act(async () => button(tree, en.analyticsConsent.allow).props.onPress());
  await flush();
  expect(routeNames()).toEqual(['MainTabs', 'ChatRoom']);
  expect(navigationRef.getCurrentRoute()).toMatchObject({ name: 'ChatRoom', params: { roomId: 'r1' } });
});

test("after Don't allow, a tab target is still reached", async () => {
  await coldStart('Profile');
  await act(async () => button(tree, en.analyticsConsent.decline).props.onPress());
  await flush();
  expect(focused()).toBe('Profile');
});

test('after Back, the push target is still reached', async () => {
  await coldStart('ChatRoom', { roomId: 'r2' });
  await act(async () => { backHandlers[backHandlers.length - 1](); });
  await flush();
  expect(navigationRef.getCurrentRoute()).toMatchObject({ name: 'ChatRoom', params: { roomId: 'r2' } });
});

test('a choice already stored: no consent screen, the push target is reached', async () => {
  mockAsk = false;
  await coldStart('ChatRoom', { roomId: 'r3' });
  expect(routeNames()).toEqual(['MainTabs', 'ChatRoom']);
});
