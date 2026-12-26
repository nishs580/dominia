/**
 * lib/__tests__/storeReview.test.js — asking for a store review after a win.
 */

const {
  STORAGE_KEY,
  isClaimWin,
  isContestWin,
  playsMapCelebration,
  whereIs,
  requestReviewAfterWin,
  createWinTracker,
} = require('../storeReview');
const { continueToMap, securedClaimToMap } = require('../challengeScreen');

const GEO = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };

const onTab = (tab) => ({
  index: 0,
  routes: [{ name: 'MainTabs', state: { index: 0, routes: [{ name: tab }] } }],
});
const onScreen = (name) => ({ index: 1, routes: [{ name: 'MainTabs' }, { name }] });

// A phone with controllable storage, navigation, app state and clock. The
// sleep stays pending until wake(), so tests can act during the wait.
function makePhone({ version = '1.0.0', available = true, state = onTab('Map') } = {}) {
  const saved = new Map();
  const log = [];
  const navListeners = new Set();
  const appListeners = new Set();
  const sleeps = [];
  const phone = {
    saved,
    log,
    sleeps,
    navListeners,
    appListeners,
    goTo(next) { state = next; navListeners.forEach((fn) => fn()); },
    setApp(next) {
      phone.deps.appState.currentState = next;
      appListeners.forEach((fn) => fn(next));
    },
    setVersion(next) { version = next; },
    async wake() {
      while (!sleeps.length) await Promise.resolve();
      sleeps.shift().resolve();
    },
    deps: {
      isAvailable: jest.fn(async () => available),
      requestReview: jest.fn(async () => { log.push('request'); }),
      getVersion: () => version,
      storage: {
        getItem: jest.fn(async (k) => (saved.has(k) ? saved.get(k) : null)),
        setItem: jest.fn(async (k, v) => { log.push(`save ${v}`); saved.set(k, v); }),
      },
      nav: {
        getRootState: () => state,
        addListener: (_, fn) => { navListeners.add(fn); return () => navListeners.delete(fn); },
      },
      appState: {
        currentState: 'active',
        addEventListener: (_, fn) => { appListeners.add(fn); return { remove: () => appListeners.delete(fn) }; },
      },
      sleep: jest.fn((ms) => new Promise((resolve) => sleeps.push({ ms, resolve }))),
    },
  };
  return phone;
}

const ask = (phone, opts) => requestReviewAfterWin({ ...opts, deps: phone.deps });

describe('what counts as a win', () => {
  test('a claim the server has just awarded', () => {
    expect(isClaimWin({ already_completed: false })).toBe(true);
  });

  test('not a repeat completion, a missing field, or no answer', () => {
    expect(isClaimWin({ already_completed: true })).toBe(false);
    expect(isClaimWin({})).toBe(false);
    expect(isClaimWin(null)).toBe(false);
  });

  test('attack won and defend won, never the losing side', () => {
    expect(isContestWin('attacker_won', 'attacker')).toBe(true);
    expect(isContestWin('defender_won', 'defender')).toBe(true);
    expect(isContestWin('defender_won', 'attacker')).toBe(false);
    expect(isContestWin('attacker_won', 'defender')).toBe(false);
  });
});

describe('will the map celebrate', () => {
  test('yes for a fresh claim and a won contest with geometry', () => {
    expect(playsMapCelebration(securedClaimToMap({ envelope: { already_completed: false }, geojson: GEO }))).toBe(true);
    expect(playsMapCelebration(continueToMap({ state: 'defend_won', geojson: GEO }))).toBe(true);
  });

  test('no without geometry, or with geometry the map cannot centre on', () => {
    expect(playsMapCelebration(continueToMap({ state: 'attack_won', geojson: null }))).toBe(false);
    expect(playsMapCelebration(continueToMap({ state: 'attack_won', geojson: { type: 'Point' } }))).toBe(false);
    expect(playsMapCelebration(['MainTabs'])).toBe(false);
    expect(playsMapCelebration(undefined)).toBe(false);
  });
});

describe('whereIs', () => {
  test('reads the open tab, and the target tab of a MainTabs just pushed', () => {
    expect(whereIs(onTab('Alliance'))).toEqual({ screen: 'MainTabs', tab: 'Alliance' });
    expect(whereIs({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Map' } }] }).tab).toBe('Map');
    expect(whereIs({ index: 0, routes: [{ name: 'MainTabs' }] }).tab).toBe('Map');
    expect(whereIs(onScreen('Chat'))).toEqual({ screen: 'Chat', tab: null });
    expect(whereIs(undefined)).toEqual({ screen: null, tab: null });
  });
});

describe('asking', () => {
  test('no animation: asks right away, saving the version first', async () => {
    const phone = makePhone();
    await expect(ask(phone)).resolves.toBe('asked');
    expect(phone.deps.sleep).not.toHaveBeenCalled();
    expect(phone.log).toEqual(['save 1.0.0', 'request']);
    expect(phone.saved.get(STORAGE_KEY)).toBe('1.0.0');
  });

  test('second win on the same version does not ask again', async () => {
    const phone = makePhone();
    await ask(phone);
    await expect(ask(phone)).resolves.toBe('already_asked');
    expect(phone.deps.requestReview).toHaveBeenCalledTimes(1);
  });

  test('a new app version asks again', async () => {
    const phone = makePhone();
    await ask(phone);
    phone.setVersion('1.1.0');
    await expect(ask(phone)).resolves.toBe('asked');
    expect(phone.log).toEqual(['save 1.0.0', 'request', 'save 1.1.0', 'request']);
  });

  test('API unavailable: nothing asked, nothing saved, the next win can ask', async () => {
    const phone = makePhone({ available: false });
    await expect(ask(phone)).resolves.toBe('unavailable');
    expect(phone.log).toEqual([]);
    phone.deps.isAvailable.mockResolvedValue(true);
    await expect(ask(phone)).resolves.toBe('asked');
  });

  test('API failures are swallowed', async () => {
    const phone = makePhone();
    phone.deps.isAvailable.mockRejectedValueOnce(new Error('no module'));
    await expect(ask(phone)).resolves.toBe('failed');
    phone.deps.requestReview.mockRejectedValueOnce(new Error('task failed'));
    await expect(ask(phone)).resolves.toBe('failed');
  });

  test('no ask when once per version cannot be guaranteed', async () => {
    const cannotSave = makePhone();
    cannotSave.deps.storage.setItem.mockRejectedValue(new Error('disk full'));
    await expect(ask(cannotSave)).resolves.toBe('failed');
    const cannotRead = makePhone();
    cannotRead.deps.storage.getItem.mockRejectedValue(new Error('locked'));
    await expect(ask(cannotRead)).resolves.toBe('failed');
    const noVersion = makePhone({ version: null });
    await expect(ask(noVersion)).resolves.toBe('failed');
    for (const p of [cannotSave, cannotRead, noVersion]) {
      expect(p.deps.requestReview).not.toHaveBeenCalled();
    }
  });

  test('a build without the native module never loads expo-store-review and saves nothing', async () => {
    // Metro reports an error thrown while a module loads as fatal instead of
    // rethrowing it, so no try/catch can hide it: the package must not load.
    const phone = makePhone();
    const fatal = jest.fn();
    const requireOptionalNativeModule = jest.fn(() => null);
    const fakes = {
      expo: () => ({ requireOptionalNativeModule }),
      'expo-store-review': () => { fatal("Cannot find native module 'ExpoStoreReview'"); },
      'expo-constants': () => ({ default: { expoConfig: { version: '1.0.0' } } }),
      '@react-native-async-storage/async-storage': () => ({ default: phone.deps.storage }),
      'react-native': () => ({ AppState: phone.deps.appState }),
      '../navigation': () => ({
        navigationRef: { ...phone.deps.nav, isReady: () => true },
      }),
    };
    Object.entries(fakes).forEach(([name, factory]) => jest.doMock(name, factory));
    try {
      const result = await requestReviewAfterWin();
      expect(fatal).not.toHaveBeenCalled();
      expect(result).toBe('unavailable');
      expect(requireOptionalNativeModule).toHaveBeenCalledWith('ExpoStoreReview');
      expect(phone.deps.storage.setItem).not.toHaveBeenCalled();
    } finally {
      Object.keys(fakes).forEach((name) => jest.dontMock(name));
      jest.resetModules();
    }
  });

  test('two wins left at the same moment ask once', async () => {
    const phone = makePhone();
    const results = await Promise.all([ask(phone), ask(phone)]);
    expect(results.sort()).toEqual(['asked', 'busy']);
    expect(phone.deps.requestReview).toHaveBeenCalledTimes(1);
  });

  test('listeners are removed afterwards', async () => {
    const phone = makePhone();
    await ask(phone);
    expect(phone.navListeners.size + phone.appListeners.size).toBe(0);
  });
});

describe('waiting for the map celebration', () => {
  test('waits 3.5 s, then asks', async () => {
    const phone = makePhone();
    const result = ask(phone, { celebrating: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(phone.sleeps.map((s) => s.ms)).toEqual([3500]);
    expect(phone.log).toEqual([]);
    await phone.wake();
    await expect(result).resolves.toBe('asked');
  });

  test.each([
    ['opened another screen', (p) => p.goTo(onScreen('Chat'))],
    ['switched tab', (p) => p.goTo(onTab('Alliance'))],
    ['left the app', (p) => p.setApp('background')],
    ['opened a screen and came back', (p) => { p.goTo(onScreen('Chat')); p.goTo(onTab('Map')); }],
    ['left the app and came back', (p) => { p.setApp('background'); p.setApp('active'); }],
  ])('%s during the wait: skipped, not saved, the next win asks', async (_, act) => {
    const phone = makePhone();
    const result = ask(phone, { celebrating: true });
    act(phone);
    await phone.wake();
    await expect(result).resolves.toBe('moved_on');
    expect(phone.log).toEqual([]);

    phone.setApp('active');
    phone.goTo(onTab('Map'));
    await expect(ask(phone)).resolves.toBe('asked');
  });

  test('the tab switch to Map may land just after MainTabs', async () => {
    const phone = makePhone({ state: onTab('Alliance') });
    const result = ask(phone, { celebrating: true });
    phone.goTo(onTab('Map'));
    await phone.wake();
    await expect(result).resolves.toBe('asked');
  });
});

describe('leaving without an animation', () => {
  test('back to whichever tab was open still asks', async () => {
    await expect(ask(makePhone({ state: onTab('Alliance') }))).resolves.toBe('asked');
  });

  test('straight to another screen does not', async () => {
    const phone = makePhone({ state: onScreen('Chat') });
    await expect(ask(phone)).resolves.toBe('moved_on');
    expect(phone.saved.size).toBe(0);
  });

  test('a claim walk only counts as a landing when the screen says so', async () => {
    const walk = onScreen('ActiveClaim');
    await expect(ask(makePhone({ state: walk }))).resolves.toBe('moved_on');
    await expect(ask(makePhone({ state: walk }), { landings: ['MainTabs', 'ActiveClaim'] })).resolves.toBe('asked');
  });
});

describe('createWinTracker', () => {
  const setup = () => {
    const spy = jest.fn();
    return { spy, tracker: createWinTracker({ ask: spy }) };
  };

  test('asks once per win screen, however often it is left', () => {
    const { spy, tracker } = setup();
    tracker.setWin(true);
    tracker.exitingTo(continueToMap({ state: 'attack_won', geojson: GEO }));
    tracker.left();
    tracker.left();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].celebrating).toBe(true);
  });

  test('never asks for a loss, or for a win a loss has replaced on screen', () => {
    const { spy, tracker } = setup();
    tracker.setWin(false);
    tracker.left();
    tracker.setWin(true);
    tracker.setWin(false);
    tracker.left();
    expect(spy).not.toHaveBeenCalled();
  });
});
