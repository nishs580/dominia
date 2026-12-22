import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAnalytics,
  logEvent as nativeLogEvent,
  logScreenView,
  resetAnalyticsData,
  setAnalyticsCollectionEnabled,
  setConsent as nativeSetConsent,
  setUserId,
} from '@react-native-firebase/analytics';
import { getPerformance } from '@react-native-firebase/perf';
import { createAnalytics } from './analyticsCore';
import { ANALYTICS_EVENTS } from './analyticsEvents';

export { claimFailReason } from './analyticsEvents';

export { CONSENT_GRANTED, CONSENT_DENIED } from './analyticsCore';

// Firebase Analytics and Performance Monitoring. The single owner of both SDKs:
// screens and lifecycles import from here, never from the SDKs directly. Every
// decision (consent gating, event list, de-duplication) lives in
// analyticsCore.js; this file only binds it to the native modules.
//
// Performance collects automatic traces only (app start, screen rendering,
// network requests) and follows the same consent as Analytics. There are no
// custom traces.

let analyticsInstance = null;
let perfInstance = null;

function analytics() {
  if (!analyticsInstance) analyticsInstance = getAnalytics();
  return analyticsInstance;
}

function perf() {
  if (!perfInstance) perfInstance = getPerformance();
  return perfInstance;
}

const core = createAnalytics({
  sdk: {
    setCollectionEnabled: (enabled) => setAnalyticsCollectionEnabled(analytics(), enabled),
    setConsentMode: (settings) => nativeSetConsent(analytics(), settings),
    // Persisted natively. On Android, turning it off takes effect at once: the
    // SDK checks the flag before it sends anything (docs/analytics-events.md).
    // Turning it on may miss the app-start trace of the current launch.
    setPerfEnabled: (enabled) => {
      perf().dataCollectionEnabled = enabled;
    },
    logEvent: (name, params) => nativeLogEvent(analytics(), name, params),
    logScreenView: (name) =>
      logScreenView(analytics(), { screen_name: name, screen_class: name }),
    setUserId: (id) => setUserId(analytics(), id),
    resetData: () => resetAnalyticsData(analytics()),
  },
  storage: AsyncStorage,
  events: ANALYTICS_EVENTS,
  warn: (...args) => console.warn(...args),
  // Set only by the analytics-test EAS profile (eas.json), for checking events
  // on a phone. lib/__tests__/analyticsConfig.test.js keeps it out of every
  // other profile.
  testConsent: process.env.EXPO_PUBLIC_ANALYTICS_TEST_CONSENT === '1',
});

/** Reads the stored consent and applies it. Called once from index.js. */
export const initAnalytics = core.init;

/** @returns {'granted'|'denied'|null} null until the player has chosen */
export const getAnalyticsConsent = core.getConsent;

/** @param {boolean} allow */
export const setAnalyticsConsent = core.setConsent;

/**
 * Whether the consent screen should open before the map: no stored choice and
 * not dismissed with Back during this launch. Waits for the stored choice.
 * @returns {Promise<boolean>}
 */
export const shouldAskAnalyticsConsent = core.shouldAsk;

/** Back on the consent screen: records nothing, asks again next launch. */
export const dismissAnalyticsConsent = core.dismissPrompt;

/** @param {Function} fn called with the new choice. @returns {Function} unsubscribe */
export const onAnalyticsConsentChange = core.subscribe;

/**
 * Opaque Clerk user id only — never email, username or location. Called from
 * AuthGate once its checks have passed. null clears it.
 */
export const setAnalyticsUser = core.setUser;

/** Clears the user id when Clerk's signed-in user is no longer that user. */
export const syncAnalyticsSignedInUser = core.syncSignedInUser;

/** Sends a screen view when the focused route changes. */
export const trackScreen = core.trackScreen;

/**
 * Sends an event from lib/analyticsEvents.js. Unknown events and parameters
 * are dropped. Does nothing without consent.
 * @param {string} name
 * @param {object} [params]
 */
export const logEvent = core.logEvent;
