/**
 * lib/__tests__/analyticsConsentScreen.ui.test.js
 *
 * Renders the real consent screen (jest-expo, react-test-renderer) with the
 * real English strings. lib/analytics.js is replaced by recording fakes; the
 * consent logic itself is covered in analytics.test.js.
 */

import React from 'react';
import { BackHandler, Linking, StyleSheet, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../locales/en.json';

const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return {
    useNavigation: () => ({ replace: mockReplace }),
    useFocusEffect: (effect) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../analytics', () => ({
  setAnalyticsConsent: jest.fn(async () => {}),
  dismissAnalyticsConsent: jest.fn(),
}));

const analytics = require('../analytics');
const AnalyticsConsentScreen = require('../../screens/AnalyticsConsentScreen').default;

const URL_VAR = 'EXPO_PUBLIC_PRIVACY_POLICY_URL';
const c = en.analyticsConsent;
let backHandlers;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: 'en',
    interpolation: { escapeValue: false },
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env[URL_VAR];
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, fn) => {
    backHandlers.push(fn);
    return { remove: jest.fn() };
  });
});

afterAll(() => {
  delete process.env[URL_VAR];
});

async function render() {
  let tree;
  await act(async () => {
    tree = create(<AnalyticsConsentScreen />);
  });
  return tree;
}

const texts = (tree) =>
  tree.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
const buttons = (tree) =>
  tree.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
const links = (tree) =>
  tree.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function');

describe('wording', () => {
  test('renders exactly the en.json text, in order, with no link while no URL is set', async () => {
    const tree = await render();
    expect(texts(tree)).toEqual([c.label, c.title, c.body1, c.body2, c.body3, c.allow, c.decline]);
    expect(links(tree)).toHaveLength(0);
  });

  test('shows the privacy policy link when the URL is configured, and opens it', async () => {
    process.env[URL_VAR] = 'https://example.test/privacy';
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render();
    expect(texts(tree)).toEqual([
      c.label, c.title, c.body1, c.body2, c.body3, c.privacyLink, c.allow, c.decline,
    ]);
    expect(links(tree)).toHaveLength(1);
    await act(async () => links(tree)[0].props.onPress());
    expect(open).toHaveBeenCalledWith('https://example.test/privacy');
  });

  test('a non-https value counts as no URL', async () => {
    process.env[URL_VAR] = 'example.test/privacy';
    expect(links(await render())).toHaveLength(0);
  });
});

describe('the two answers', () => {
  test('are identical in size and style, neither primary, and not uppercased', async () => {
    const tree = await render();
    const [allow, decline] = buttons(tree);
    const style = (b) => StyleSheet.flatten(b.props.style({ pressed: false }));
    expect(style(allow)).toEqual(style(decline));
    expect(style(allow).backgroundColor).not.toBe('#B63B1F');
    const labelStyle = (b) => StyleSheet.flatten(b.findByType(Text).props.style);
    expect(labelStyle(allow)).toEqual(labelStyle(decline));
    expect(labelStyle(allow).textTransform).toBeUndefined();
    expect(style(allow).minHeight).toBeGreaterThanOrEqual(48);
  });

  test('Allow stores a yes and continues to AuthGate', async () => {
    const tree = await render();
    await act(async () => buttons(tree)[0].props.onPress());
    expect(analytics.setAnalyticsConsent).toHaveBeenCalledWith(true);
    expect(mockReplace).toHaveBeenCalledWith('AuthGate');
    expect(analytics.dismissAnalyticsConsent).not.toHaveBeenCalled();
  });

  test("Don't allow stores a no and continues to AuthGate", async () => {
    const tree = await render();
    await act(async () => buttons(tree)[1].props.onPress());
    expect(analytics.setAnalyticsConsent).toHaveBeenCalledWith(false);
    expect(mockReplace).toHaveBeenCalledWith('AuthGate');
  });

  test('a second tap while saving is ignored', async () => {
    const tree = await render();
    await act(async () => {
      buttons(tree)[0].props.onPress();
      buttons(tree)[1].props.onPress();
    });
    expect(analytics.setAnalyticsConsent).toHaveBeenCalledTimes(1);
  });
});

test('Android Back stores nothing, continues to AuthGate and is consumed', async () => {
  await render();
  expect(backHandlers).toHaveLength(1);
  let handled;
  await act(async () => {
    handled = backHandlers[0]();
  });
  expect(handled).toBe(true);
  expect(analytics.dismissAnalyticsConsent).toHaveBeenCalledTimes(1);
  expect(analytics.setAnalyticsConsent).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('AuthGate');
});
