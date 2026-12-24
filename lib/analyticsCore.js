// Consent-gated Analytics and Performance logic. No imports: the Firebase SDK
// calls and storage are injected by lib/analytics.js, so this file holds every
// decision and is unit-tested directly (lib/__tests__/analytics.test.js).
//
// The rule: nothing is sent until the player has said yes. firebase.json keeps
// native collection off from the first launch; this code switches it on only
// for a stored 'granted' choice (or in the analytics-test build), and back off
// (deleting local Analytics data) when the player withdraws.

export const CONSENT_KEY = 'dominia:analyticsConsent';
export const CONSENT_GRANTED = 'granted';
export const CONSENT_DENIED = 'denied';

// Every string parameter value must be a short code. Anything else (free
// text, ids, names, a push payload field with an unexpected value) is sent as
// 'other', so a call site cannot leak player data through a value.
const PARAM_VALUE = /^[a-z0-9_]{1,40}$/;
export const OTHER_VALUE = 'other';

/**
 * Name of the focused screen, following nested navigators down to the leaf.
 * A nested state without an index (a partial state from navigate() with a
 * nested screen) has its first route focused.
 * @param {object|undefined} state React Navigation state
 * @returns {string|undefined}
 */
export function activeRouteName(state) {
  let route;
  let current = state;
  while (current?.routes?.length) {
    route = current.routes[current.index ?? 0];
    current = route?.state;
  }
  return route?.name;
}

function consentMode(granted) {
  return {
    analytics_storage: granted,
    // Dominia shows no ads; advertising signals are never granted.
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  };
}

export function cleanParams(params, allowed) {
  const out = {};
  for (const key of allowed) {
    const value = params?.[key];
    if (typeof value === 'string') out[key] = PARAM_VALUE.test(value) ? value : OTHER_VALUE;
    // Firebase Analytics documents only string and number parameter values,
    // so booleans are sent as 'true' / 'false'.
    else if (typeof value === 'boolean') out[key] = String(value);
    // Numbers, objects, null and undefined are dropped.
  }
  return out;
}

/**
 * @param {object} deps
 * @param {object} deps.sdk setCollectionEnabled, setConsentMode, setPerfEnabled,
 *   logEvent, logScreenView, setUserId, resetData — each may return a promise
 * @param {{getItem: Function, setItem: Function}} deps.storage AsyncStorage-like
 * @param {Record<string, string[]>} deps.events allowed events and their parameters
 * @param {Function} deps.warn
 * @param {boolean} [deps.testConsent] true only in the analytics-test build
 *   profile (eas.json): consent is granted at startup without the prompt.
 */
export function createAnalytics({ sdk, storage, events, warn, testConsent = false }) {
  let consent = null;
  // Back on the consent screen: no choice stored, ask again next launch.
  let promptDismissed = false;
  let initPromise = null;
  // undefined = not known yet (Clerk still loading); null = signed out.
  let userId;
  let sentUserId;
  let currentScreen = null;
  let sentScreen = null;
  const listeners = new Set();

  // Every SDK call goes through here: analytics must never crash the app.
  function call(name, ...args) {
    try {
      return Promise.resolve(sdk[name](...args)).catch((err) => {
        warn(`[analytics] ${name} failed:`, err?.message);
      });
    } catch (err) {
      warn(`[analytics] ${name} failed:`, err?.message);
      return Promise.resolve();
    }
  }

  // consent only becomes 'granted' once init has read storage, so events
  // logged before that are dropped.
  const granted = () => consent === CONSENT_GRANTED;

  function sendUser() {
    if (userId === undefined || userId === sentUserId) return;
    sentUserId = userId;
    call('setUserId', userId);
  }

  function sendScreen() {
    if (!currentScreen || currentScreen === sentScreen) return;
    sentScreen = currentScreen;
    call('logScreenView', currentScreen);
  }

  async function apply({ withdrawn = false } = {}) {
    if (consent === CONSENT_GRANTED) {
      await call('setConsentMode', consentMode(true));
      await call('setCollectionEnabled', true);
      await call('setPerfEnabled', true);
      sendUser();
      sendScreen();
      return;
    }
    if (sentUserId) await call('setUserId', null);
    sentUserId = undefined;
    sentScreen = null;
    await call('setConsentMode', consentMode(false));
    await call('setCollectionEnabled', false);
    await call('setPerfEnabled', false);
    if (withdrawn) await call('resetData');
  }

  /** Reads the stored choice and applies it. Safe to call more than once. */
  function init() {
    if (!initPromise) {
      initPromise = (async () => {
        let stored = null;
        try {
          stored = await storage.getItem(CONSENT_KEY);
        } catch (err) {
          warn('[analytics] reading consent failed:', err?.message);
        }
        consent = stored === CONSENT_GRANTED || stored === CONSENT_DENIED ? stored : null;
        if (testConsent) consent = CONSENT_GRANTED;
        await apply();
        return consent;
      })();
    }
    return initPromise;
  }

  /** @returns {'granted'|'denied'|null} null until the player has chosen */
  function getConsent() {
    return consent;
  }

  /** Records and applies the player's choice. */
  async function setConsent(allow) {
    await init();
    const previous = consent;
    consent = allow ? CONSENT_GRANTED : CONSENT_DENIED;
    try {
      await storage.setItem(CONSENT_KEY, consent);
    } catch (err) {
      // Still honoured for this session; the prompt returns next launch.
      warn('[analytics] saving consent failed:', err?.message);
    }
    await apply({ withdrawn: previous === CONSENT_GRANTED && !allow });
    listeners.forEach((fn) => {
      try {
        fn(consent);
      } catch {
        // A listener error must not break the consent path.
      }
    });
  }

  /**
   * Whether the consent screen should open now: no choice is stored and the
   * player has not backed out of it during this launch.
   */
  async function shouldAsk() {
    await init();
    return consent === null && !promptDismissed;
  }

  /** Back on the consent screen. Stores nothing; collection stays off. */
  function dismissPrompt() {
    promptDismissed = true;
  }

  /** @returns {Function} unsubscribe */
  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /** Opaque Clerk user id, or null on sign-out. */
  function setUser(id) {
    userId = id ?? null;
    if (granted()) sendUser();
  }

  /**
   * Called whenever Clerk's user changes. Clears the analytics user id when it
   * no longer belongs to the signed-in Clerk user (sign-out, or a different
   * account). Never sets one: only AuthGate's success path does that.
   */
  function syncSignedInUser(clerkId) {
    if (userId && userId !== clerkId) setUser(null);
  }

  /** Called on every navigation change; sends a screen view only on change. */
  function trackScreen(name) {
    if (!name) return;
    currentScreen = name;
    if (granted()) sendScreen();
  }

  function logEvent(name, params) {
    if (!granted()) return;
    const allowed = events[name];
    if (!allowed) {
      warn(`[analytics] unknown event "${name}" dropped`);
      return;
    }
    call('logEvent', name, cleanParams(params, allowed));
  }

  return {
    init,
    getConsent,
    setConsent,
    shouldAsk,
    dismissPrompt,
    subscribe,
    setUser,
    syncSignedInUser,
    trackScreen,
    logEvent,
  };
}
