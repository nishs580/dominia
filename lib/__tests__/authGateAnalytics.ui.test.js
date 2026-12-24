/**
 * lib/__tests__/authGateAnalytics.ui.test.js
 *
 * Renders the real AuthGate with Clerk, Supabase and lib/analytics.js faked.
 * Checks:
 * - on app open with no stored choice, the consent screen opens first, before
 *   any sign-in routing (Welcome, Onboarding, the map) and before the check;
 * - once a choice is stored (or Back was pressed this launch), AuthGate routes
 *   as before;
 * - the Clerk user id is set only once AuthGate's checks have passed, never
 *   on Clerk loading alone, and never for a session mismatch or an error.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../locales/en.json';

let mockAuth;
jest.mock('@clerk/clerk-expo', () => ({ useAuth: () => mockAuth }));

let mockQuery;
jest.mock('../supabase', () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    abortSignal: () => chain,
    maybeSingle: () => mockQuery(),
  };
  return { supabase: { from: () => chain } };
});

const mockOrder = [];
let mockAsk = true;
jest.mock('../analytics', () => ({
  setAnalyticsUser: jest.fn((id) => mockOrder.push(['setAnalyticsUser', id])),
  shouldAskAnalyticsConsent: jest.fn(async () => mockAsk),
  trackScreen: jest.fn(),
}));

const analytics = require('../analytics');
const AuthGate = require('../../components/AuthGate').default;

const navigation = {
  replace: jest.fn((name) => mockOrder.push(['replace', name])),
};

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: 'en' });
});

beforeEach(() => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  mockAsk = true;
  mockAuth = {
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_2abc',
    getToken: jest.fn(async () => 'token'),
  };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  console.log.mockRestore();
  console.error.mockRestore();
});

let tree;
async function renderGate() {
  await act(async () => {
    tree = create(<AuthGate navigation={navigation} />);
  });
}

describe('first app open, no choice stored', () => {
  test.each([
    ['signed out (fresh install)', { isSignedIn: false, userId: null }],
    ['signed in and onboarded (existing install that never answered)', {}],
  ])('%s: opens the consent screen first and nothing else', async (_name, auth) => {
    mockAuth = { ...mockAuth, ...auth };
    let queried = false;
    mockQuery = async () => {
      queried = true;
      return { data: { id: 7, has_onboarded: true }, error: null };
    };
    await renderGate();
    expect(mockOrder).toEqual([['replace', 'AnalyticsConsent']]);
    expect(queried).toBe(false);
  });

  test('while the stored choice is being read, nothing routes', async () => {
    analytics.shouldAskAnalyticsConsent.mockImplementationOnce(() => new Promise(() => {}));
    mockAuth = { ...mockAuth, isSignedIn: false, userId: null };
    await renderGate();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});

describe('choice stored (or Back pressed this launch)', () => {
  beforeEach(() => {
    mockAsk = false;
  });

  test('onboarded: sets the Clerk id after the check, then opens the map', async () => {
    mockQuery = async () => ({ data: { id: 7, has_onboarded: true }, error: null });
    await renderGate();
    expect(mockOrder).toEqual([
      ['setAnalyticsUser', 'user_2abc'],
      ['replace', 'MainTabs'],
    ]);
  });

  test('not onboarded: sets the id and opens onboarding', async () => {
    mockQuery = async () => ({ data: { id: 7, has_onboarded: false }, error: null });
    await renderGate();
    expect(mockOrder).toEqual([
      ['setAnalyticsUser', 'user_2abc'],
      ['replace', 'Onboarding'],
    ]);
  });

  test('Clerk loaded and signed in, check still running: no user id yet', async () => {
    let finish;
    mockQuery = () => new Promise((resolve) => { finish = resolve; });
    await renderGate();
    expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
    // Let the check end (as a hard failure) so its timeout timer is cleared.
    await act(async () => finish({ data: null, error: { message: 'permission denied' } }));
    expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
  });

  test('no player row (session mismatch): no user id', async () => {
    mockQuery = async () => ({ data: null, error: null });
    await renderGate();
    expect(mockOrder).toEqual([['replace', 'SessionMismatch']]);
  });

  test('a failed check: no user id', async () => {
    mockQuery = async () => ({ data: null, error: { message: 'permission denied' } });
    await renderGate();
    expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  test('signed out: Welcome, no user id, no consent screen', async () => {
    mockAuth = { ...mockAuth, isSignedIn: false, userId: null };
    await renderGate();
    expect(analytics.setAnalyticsUser).not.toHaveBeenCalled();
    expect(navigation.replace).toHaveBeenCalledWith('Welcome');
    expect(navigation.replace).not.toHaveBeenCalledWith('AnalyticsConsent');
  });
});
