// lib/storeReview.js
// Asking a happy player for a Play Store review: after a server-confirmed new
// claim or a contest win, once the player has left the win, at most once per
// app version. Every failure is silent and nothing here is ever awaited by
// navigation.
//
// The store never tells the app whether its sheet was actually shown, so a
// successful request only means "asked".
//
// CJS so jest can require it without a transform. The real dependencies are
// required lazily and tests inject fakes through `deps` (as in
// lib/claimCompletion.js). Screens use lib/useWinReview.js.

const { mobileStateFromOutcome } = require('./contestResultHelpers');
const { geojsonBboxCenter } = require('./territoryShape');

const STORAGE_KEY = 'dominia:storeReview:lastVersion';

// MapScreen's capture celebration clears after 3200 ms.
const MAP_CELEBRATION_WAIT_MS = 3500;

/** A new claim the server has just awarded (not a repeat of an old completion). */
function isClaimWin(envelope) {
  return envelope?.already_completed === false;
}

/** An attack won by the attacker, or a defence won by the defender. */
function isContestWin(outcome, role) {
  const state = mobileStateFromOutcome(outcome, role);
  return state === 'attack_won' || state === 'defend_won';
}

/**
 * Whether these navigation.navigate(name, params) arguments make MapScreen
 * play its capture celebration. Mirrors the map's own check: it needs a mode
 * and geometry it can centre on.
 */
function playsMapCelebration(navArgs) {
  const celebration = navArgs?.[1]?.params?.celebration;
  return !!celebration?.mode && geojsonBboxCenter(celebration.geojson) != null;
}

/**
 * Where the player is, from the root navigation state: the root screen, and
 * the open tab when that screen is MainTabs. A MainTabs that has only just
 * been pushed has no state of its own yet, so its target tab is used.
 */
function whereIs(rootState) {
  const route = rootState?.routes?.[rootState.index ?? 0];
  if (!route) return { screen: null, tab: null };
  if (route.name !== 'MainTabs') return { screen: route.name, tab: null };
  const tabs = route.state;
  const tab = tabs?.routes?.[tabs.index ?? 0]?.name ?? route.params?.screen ?? 'Map';
  return { screen: 'MainTabs', tab };
}

/**
 * Follows the player from the moment they leave a win. `stillThere()` turns
 * false for good once they open another screen, switch away from the Map tab
 * or leave the app, even if they come back before the wait ends.
 *
 * @param {object}   args
 * @param {string[]} args.landings   root screens the win may lead back to.
 * @param {boolean}  args.needsMap   the Map tab must be open when asked.
 * @param {object}   args.nav        { getRootState, addListener('state', fn) }
 * @param {object}   args.appState   React Native's AppState.
 */
function watchPlayer({ landings, needsMap, nav, appState }) {
  let left = false;
  let reachedMap = false;
  const check = () => {
    const here = whereIs(nav.getRootState());
    if (!landings.includes(here.screen)) left = true;
    // The tab switch to Map can land a moment after MainTabs itself.
    if (reachedMap && here.tab !== 'Map') left = true;
    if (here.tab === 'Map') reachedMap = true;
    if (appState.currentState !== 'active') left = true;
  };
  check();
  const unsubscribeNav = nav.addListener('state', check);
  const appSub = appState.addEventListener('change', (next) => {
    if (next !== 'active') left = true;
  });
  return {
    stillThere() {
      check();
      return !left && (!needsMap || reachedMap);
    },
    stop() {
      unsubscribeNav?.();
      appSub?.remove?.();
    },
  };
}

function defaultDeps() {
  /* eslint-disable global-require */
  const { requireOptionalNativeModule } = require('expo');
  // expo-store-review throws while loading if the app binary lacks its native
  // module, and Metro reports that as a fatal error instead of rethrowing it,
  // so a try/catch cannot help: look for the native module first.
  const storeReview = requireOptionalNativeModule('ExpoStoreReview')
    ? require('expo-store-review')
    : null;
  const Constants = require('expo-constants').default;
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { AppState } = require('react-native');
  const { navigationRef } = require('./navigation');
  /* eslint-enable global-require */
  return {
    isAvailable: async () => (storeReview ? storeReview.isAvailableAsync() : false),
    requestReview: () => storeReview.requestReview(),
    // The version string (1.0.0), never the build number.
    getVersion: () => Constants.expoConfig?.version ?? null,
    storage: AsyncStorage,
    nav: {
      // Undefined while there is no navigator, which reads as "moved on".
      getRootState: () => (navigationRef.isReady() ? navigationRef.getRootState() : undefined),
      addListener: (event, fn) => navigationRef.addListener(event, fn),
    },
    appState: AppState,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

let inFlight = false;

/**
 * Ask for a review now that the player has left a win. Never throws; resolves
 * to what happened, for tests:
 *   'asked' | 'busy' | 'already_asked' | 'moved_on' | 'unavailable' | 'failed'
 *
 * The version is saved just before asking and only when the ask will go
 * ahead, so 'moved_on' and 'unavailable' leave the next win free to ask. If
 * the version cannot be read or saved, nothing is asked: once per version
 * could not be guaranteed.
 *
 * @param {object}   [opts]
 * @param {boolean}  [opts.celebrating]  the map is about to play its capture celebration.
 * @param {string[]} [opts.landings]     see watchPlayer.
 * @param {object}   [opts.deps]         Test seam (see defaultDeps).
 */
async function requestReviewAfterWin({
  celebrating = false,
  landings = ['MainTabs'],
  deps: injected,
} = {}) {
  if (inFlight) return 'busy';
  inFlight = true;
  let player = null;
  try {
    const deps = injected ?? defaultDeps();
    // Before any await, so nothing the player does next is missed.
    player = watchPlayer({ landings, needsMap: celebrating, nav: deps.nav, appState: deps.appState });
    const version = deps.getVersion();
    if (!version) return 'failed';
    if ((await deps.storage.getItem(STORAGE_KEY)) === version) return 'already_asked';
    if (celebrating) await deps.sleep(MAP_CELEBRATION_WAIT_MS);
    if (!player.stillThere()) return 'moved_on';
    if (!(await deps.isAvailable())) return 'unavailable';
    if (!player.stillThere()) return 'moved_on';
    await deps.storage.setItem(STORAGE_KEY, version);
    await deps.requestReview();
    return 'asked';
  } catch (_) {
    return 'failed';
  } finally {
    player?.stop();
    inFlight = false;
  }
}

/**
 * One win screen's memory: is this a win, is the map about to celebrate, and
 * has this screen already used its one ask. Leaving is reported by focus, so
 * the on-screen buttons, the Android back button and gestures all count once.
 */
function createWinTracker({ landings, ask = requestReviewAfterWin } = {}) {
  let shown = false;
  let marked = false;
  let celebrating = false;
  let used = false;
  return {
    /** The result currently on screen. */
    setWin(isWin) { shown = isWin === true; },
    /** A win that goes straight to the map, with no result on screen. */
    markWin() { marked = true; },
    /** The navigate() arguments the player is about to leave with. */
    exitingTo(navArgs) { celebrating = playsMapCelebration(navArgs); },
    left() {
      if (used || !(shown || marked)) return;
      used = true;
      ask({ celebrating, landings });
    },
  };
}

module.exports = {
  STORAGE_KEY,
  MAP_CELEBRATION_WAIT_MS,
  isClaimWin,
  isContestWin,
  playsMapCelebration,
  whereIs,
  requestReviewAfterWin,
  createWinTracker,
};
