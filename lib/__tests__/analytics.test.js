/**
 * lib/__tests__/analytics.test.js
 *
 * Behaviour of the consent-gated analytics core. The app's jest config has no
 * Babel transform, so (like crashReporting.test.js) the ESM sources are loaded
 * as text. analyticsCore.js has no imports by design: the SDK and storage are
 * injected, so the real gating logic runs here against recording fakes.
 */

const fs = require('fs');
const path = require('path');

function loadModule(file, names, deps = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  if (/^import /m.test(source)) {
    throw new Error(`${file} must stay import-free so it can be tested without a transform`);
  }
  const body = source.replace(/^export (async function|function|const)/gm, '$1');
  // eslint-disable-next-line no-new-func
  return new Function(...Object.keys(deps), `${body}\nreturn { ${names.join(', ')} };`)(
    ...Object.values(deps),
  );
}

const { ANALYTICS_EVENTS, CLAIM_FAIL_REASONS, claimFailReason } = loadModule('analyticsEvents.js', [
  'ANALYTICS_EVENTS',
  'CLAIM_FAIL_REASONS',
  'claimFailReason',
]);
const core = loadModule('analyticsCore.js', [
  'createAnalytics',
  'activeRouteName',
  'cleanParams',
  'CONSENT_KEY',
  'CONSENT_GRANTED',
  'CONSENT_DENIED',
]);

function makeSdk() {
  const calls = [];
  const rec = (name) => jest.fn(async (...args) => { calls.push([name, ...args]); });
  return {
    calls,
    setCollectionEnabled: rec('setCollectionEnabled'),
    setConsentMode: rec('setConsentMode'),
    setPerfEnabled: rec('setPerfEnabled'),
    logEvent: rec('logEvent'),
    logScreenView: rec('logScreenView'),
    setUserId: rec('setUserId'),
    resetData: rec('resetData'),
  };
}

function makeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: jest.fn(async (k) => (k in data ? data[k] : null)),
    setItem: jest.fn(async (k, v) => { data[k] = v; }),
  };
}

function make({ stored, sdk = makeSdk(), storage, testConsent } = {}) {
  const store = storage ?? makeStorage(stored === undefined ? {} : { [core.CONSENT_KEY]: stored });
  const warn = jest.fn();
  const a = core.createAnalytics({ sdk, storage: store, events: ANALYTICS_EVENTS, warn, testConsent });
  return { a, sdk, store, warn };
}

const flush = () => new Promise((r) => setImmediate(r));
const sent = (sdk, name) => sdk.calls.filter((c) => c[0] === name);

describe('startup with no recorded choice', () => {
  test('forces Analytics and Performance collection off and reports no choice', async () => {
    const { a, sdk } = make();
    await expect(a.init()).resolves.toBeNull();
    expect(a.getConsent()).toBeNull();
    expect(sdk.setCollectionEnabled).toHaveBeenCalledWith(false);
    expect(sdk.setPerfEnabled).toHaveBeenCalledWith(false);
    expect(sdk.setCollectionEnabled).not.toHaveBeenCalledWith(true);
  });

  test('sends no event, screen view or user id', async () => {
    const { a, sdk } = make();
    await a.init();
    a.setUser('user_2abc');
    a.trackScreen('Map');
    a.logEvent('claim_start');
    await flush();
    expect(sdk.logEvent).not.toHaveBeenCalled();
    expect(sdk.logScreenView).not.toHaveBeenCalled();
    expect(sdk.setUserId).not.toHaveBeenCalledWith('user_2abc');
  });

  test('drops events logged before the stored choice has been read', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    a.logEvent('claim_start'); // init not called yet
    await a.init();
    expect(sdk.logEvent).not.toHaveBeenCalled();
  });
});

describe('a stored denial', () => {
  test('keeps everything off across a restart', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_DENIED });
    await expect(a.init()).resolves.toBe(core.CONSENT_DENIED);
    a.logEvent('claim_start');
    a.trackScreen('Map');
    await flush();
    expect(sdk.setCollectionEnabled).toHaveBeenCalledWith(false);
    expect(sdk.setPerfEnabled).toHaveBeenCalledWith(false);
    expect(sdk.logEvent).not.toHaveBeenCalled();
    expect(sdk.logScreenView).not.toHaveBeenCalled();
  });
});

describe('a stored grant', () => {
  test('turns collection on with analytics storage granted and every ad signal denied', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await expect(a.init()).resolves.toBe(core.CONSENT_GRANTED);
    expect(sdk.setConsentMode).toHaveBeenCalledWith({
      analytics_storage: true,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
    });
    expect(sdk.setCollectionEnabled).toHaveBeenCalledWith(true);
    expect(sdk.setPerfEnabled).toHaveBeenCalledWith(true);
  });

  test('ignores an unknown stored value as if no choice was made', async () => {
    const { a, sdk } = make({ stored: 'yes' });
    await expect(a.init()).resolves.toBeNull();
    expect(sdk.setCollectionEnabled).not.toHaveBeenCalledWith(true);
  });
});

describe('granting consent', () => {
  test('persists the choice and survives a restart', async () => {
    const first = make();
    await first.a.init();
    await first.a.setConsent(true);
    expect(first.store.data[core.CONSENT_KEY]).toBe(core.CONSENT_GRANTED);

    const second = make({ storage: first.store });
    await expect(second.a.init()).resolves.toBe(core.CONSENT_GRANTED);
  });

  test('applies the signed-in user and the screen already on display', async () => {
    const { a, sdk } = make();
    await a.init();
    a.setUser('user_2abc');
    a.trackScreen('Profile');
    await a.setConsent(true);
    expect(sdk.setUserId).toHaveBeenCalledWith('user_2abc');
    expect(sdk.logScreenView).toHaveBeenCalledWith('Profile');
  });

  test('turns collection on before anything is sent', async () => {
    const { a, sdk } = make();
    await a.init();
    a.setUser('user_2abc');
    a.trackScreen('Map');
    await a.setConsent(true);
    const order = sdk.calls.map((c) => c[0]);
    expect(order.lastIndexOf('setCollectionEnabled')).toBeLessThan(order.indexOf('setUserId'));
    expect(order.lastIndexOf('setCollectionEnabled')).toBeLessThan(order.indexOf('logScreenView'));
  });

  test('notifies subscribers with the new choice', async () => {
    const { a } = make();
    await a.init();
    const seen = [];
    const unsubscribe = a.subscribe((c) => seen.push(c));
    await a.setConsent(true);
    unsubscribe();
    await a.setConsent(false);
    expect(seen).toEqual([core.CONSENT_GRANTED]);
  });

  test('still applies the choice for this session when storage fails', async () => {
    const storage = makeStorage();
    storage.setItem.mockRejectedValue(new Error('disk full'));
    const { a, sdk, warn } = make({ storage });
    await a.init();
    await a.setConsent(true);
    expect(a.getConsent()).toBe(core.CONSENT_GRANTED);
    expect(sdk.setCollectionEnabled).toHaveBeenLastCalledWith(true);
    expect(warn).toHaveBeenCalled();
  });
});

describe('withdrawing consent', () => {
  test('clears the user id, turns everything off and deletes local analytics data', async () => {
    const { a, sdk, store } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.setUser('user_2abc');
    await a.setConsent(false);
    expect(store.data[core.CONSENT_KEY]).toBe(core.CONSENT_DENIED);
    expect(sdk.setUserId).toHaveBeenLastCalledWith(null);
    expect(sdk.setCollectionEnabled).toHaveBeenLastCalledWith(false);
    expect(sdk.setPerfEnabled).toHaveBeenLastCalledWith(false);
    expect(sdk.resetData).toHaveBeenCalledTimes(1);
    expect(sdk.setConsentMode).toHaveBeenLastCalledWith({
      analytics_storage: false,
      ad_storage: false,
      ad_user_data: false,
      ad_personalization: false,
    });
  });

  test('stops later events', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    await a.setConsent(false);
    a.logEvent('claim_start');
    a.trackScreen('Map');
    await flush();
    expect(sdk.logEvent).not.toHaveBeenCalled();
    expect(sdk.logScreenView).not.toHaveBeenCalled();
  });
});

describe('user id', () => {
  test('is set on sign-in and cleared on sign-out', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.setUser('user_2abc');
    a.setUser(null);
    await flush();
    expect(sent(sdk, 'setUserId').map((c) => c[1])).toEqual(['user_2abc', null]);
  });

  test('is not sent again when it has not changed', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.setUser('user_2abc');
    a.setUser('user_2abc');
    await flush();
    expect(sdk.setUserId).toHaveBeenCalledTimes(1);
  });

  test('a user signed in before the choice was read is applied once it is', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    a.setUser('user_2abc');
    await a.init();
    expect(sdk.setUserId).toHaveBeenCalledWith('user_2abc');
  });
});

describe('screen views', () => {
  test('are sent only when the screen changes', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    ['Map', 'Map', 'Activity', 'Activity', 'Map'].forEach((s) => a.trackScreen(s));
    await flush();
    expect(sent(sdk, 'logScreenView').map((c) => c[1])).toEqual(['Map', 'Activity', 'Map']);
  });

  test('ignore an empty route name', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.trackScreen(undefined);
    a.trackScreen('');
    await flush();
    expect(sdk.logScreenView).not.toHaveBeenCalled();
  });
});

describe('activeRouteName', () => {
  test('returns the deepest focused route of a nested tab inside a stack', () => {
    const state = {
      index: 1,
      routes: [
        { name: 'AuthGate' },
        {
          name: 'MainTabs',
          state: {
            index: 2,
            routes: [{ name: 'Map' }, { name: 'Activity' }, { name: 'Alliance' }, { name: 'Profile' }],
          },
        },
      ],
    };
    expect(core.activeRouteName(state)).toBe('Alliance');
  });

  test('follows a partial nested state that has no index (initial params from navigate)', () => {
    const state = {
      index: 0,
      routes: [{ name: 'MainTabs', state: { routes: [{ name: 'Profile' }] } }],
    };
    expect(core.activeRouteName(state)).toBe('Profile');
  });

  test('returns the parent route when the child navigator has not mounted yet', () => {
    expect(core.activeRouteName({ index: 0, routes: [{ name: 'MainTabs' }] })).toBe('MainTabs');
  });

  test('returns undefined for a missing or empty state', () => {
    expect(core.activeRouteName(undefined)).toBeUndefined();
    expect(core.activeRouteName({ index: 0, routes: [] })).toBeUndefined();
  });
});

describe('events', () => {
  test('a catalog event is sent with its allowed parameters', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.logEvent('contest_result', { role: 'attacker', outcome: 'won' });
    await flush();
    expect(sdk.logEvent).toHaveBeenCalledWith('contest_result', { role: 'attacker', outcome: 'won' });
  });

  test('an event missing from the catalog is dropped with a warning', async () => {
    const { a, sdk, warn } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.logEvent('daily_reward_claimed');
    await flush();
    expect(sdk.logEvent).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  test('parameters outside the catalog are stripped, so player data cannot leak in', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.logEvent('claim_complete', {
      free_claim: true,
      territory_name: 'Nevsky Prospekt',
      lat: 59.93,
    });
    await flush();
    // Analytics documents only string and number values, so booleans go as strings.
    expect(sdk.logEvent).toHaveBeenCalledWith('claim_complete', { free_claim: 'true' });
  });

  test('a push kind from the payload is sent only when it is a short code', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.logEvent('push_open', { kind: 'contest_started', launch: 'cold' });
    a.logEvent('push_open', { kind: 'Alice attacked Nevsky Prospekt', launch: 'background' });
    a.logEvent('push_open', { kind: undefined, launch: 'cold' });
    a.logEvent('push_open', { kind: { nested: true }, launch: 'cold' });
    await flush();
    expect(sent(sdk, 'logEvent').map((c) => c[2])).toEqual([
      { kind: 'contest_started', launch: 'cold' },
      { kind: 'other', launch: 'background' },
      { launch: 'cold' },
      { launch: 'cold' },
    ]);
  });

  test('an SDK failure is swallowed', async () => {
    const sdk = makeSdk();
    sdk.logEvent.mockRejectedValue(new Error('native boom'));
    const { a, warn } = make({ stored: core.CONSENT_GRANTED, sdk });
    await a.init();
    expect(() => a.logEvent('claim_start')).not.toThrow();
    await flush();
    expect(warn).toHaveBeenCalled();
  });

  test('a synchronous SDK throw is swallowed too', async () => {
    const sdk = makeSdk();
    sdk.logEvent.mockImplementation(() => { throw new Error('module missing'); });
    const { a, warn } = make({ stored: core.CONSENT_GRANTED, sdk });
    await a.init();
    expect(() => a.logEvent('claim_start')).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });
});

describe('parameter values (cleanParams)', () => {
  const clean = (value) => core.cleanParams({ v: value }, ['v']);

  test.each([
    ['google', 'google'],
    ['week_in_review', 'week_in_review'],
    ['a1', 'a1'],
    ['x'.repeat(40), 'x'.repeat(40)],
  ])('keeps the short code %p', (value, expected) => {
    expect(clean(value)).toEqual({ v: expected });
  });

  test.each([
    ['x'.repeat(41)],
    [''],
    ['Google'],
    ['has space'],
    ['user@example.com'],
    ['59.9343'],
    ['kebab-case'],
    ['nevsky_prospekt\n'],
  ])('sends %p as other', (value) => {
    expect(clean(value)).toEqual({ v: 'other' });
  });

  test('keeps booleans, as the strings Analytics accepts', () => {
    expect(clean(true)).toEqual({ v: 'true' });
    expect(clean(false)).toEqual({ v: 'false' });
  });

  test.each([[42], [NaN], [null], [undefined], [{}], [['a']], [() => 'a']])('drops %p', (value) => {
    expect(clean(value)).toEqual({});
  });
});

describe('claim_fail reason', () => {
  test('a known server code is sent as itself', () => {
    for (const code of CLAIM_FAIL_REASONS) expect(claimFailReason(code)).toBe(code);
  });

  test("anything else, including a raw message, is 'unknown'", () => {
    for (const code of ['unknown_error', 'Internal server error', undefined, null, 500, { error: 'x' }]) {
      expect(claimFailReason(code)).toBe('unknown');
    }
  });

  test('every reason passes the parameter rule, so none is turned into other', () => {
    for (const code of CLAIM_FAIL_REASONS) expect(code).toMatch(/^[a-z0-9_]{1,40}$/);
  });
});

describe('the consent screen decision', () => {
  test('asks while no choice is stored', async () => {
    const { a } = make();
    await expect(a.shouldAsk()).resolves.toBe(true);
  });

  test.each([['granted'], ['denied']])('does not ask once %s is stored', async (stored) => {
    const { a } = make({ stored });
    await expect(a.shouldAsk()).resolves.toBe(false);
  });

  test('Allow and Don\'t allow are both stored, and neither asks again after a restart', async () => {
    for (const allow of [true, false]) {
      const first = make();
      await first.a.init();
      await first.a.setConsent(allow);
      expect(first.store.data[core.CONSENT_KEY]).toBe(allow ? core.CONSENT_GRANTED : core.CONSENT_DENIED);
      const next = make({ storage: first.store });
      await expect(next.a.shouldAsk()).resolves.toBe(false);
    }
  });

  test('Back stores nothing, keeps collection off, and asks again on the next launch', async () => {
    const first = make();
    await first.a.init();
    first.a.dismissPrompt();
    await expect(first.a.shouldAsk()).resolves.toBe(false); // not again this launch
    expect(first.store.setItem).not.toHaveBeenCalled();
    expect(first.a.getConsent()).toBeNull();
    expect(first.sdk.setCollectionEnabled).not.toHaveBeenCalledWith(true);

    const next = make({ storage: first.store });
    await expect(next.a.shouldAsk()).resolves.toBe(true);
  });
});

describe('the analytics-test build flag', () => {
  test('grants consent at startup without the prompt and without storing it', async () => {
    const { a, sdk, store } = make({ testConsent: true });
    await expect(a.init()).resolves.toBe(core.CONSENT_GRANTED);
    expect(sdk.setCollectionEnabled).toHaveBeenLastCalledWith(true);
    expect(sdk.setPerfEnabled).toHaveBeenLastCalledWith(true);
    await expect(a.shouldAsk()).resolves.toBe(false);
    expect(store.setItem).not.toHaveBeenCalled();
  });

  test('is off unless passed: a normal build starts with nothing collected', async () => {
    const { a, sdk } = make();
    await expect(a.init()).resolves.toBeNull();
    expect(sdk.setCollectionEnabled).not.toHaveBeenCalledWith(true);
  });
});

describe('syncSignedInUser (Clerk changes)', () => {
  test('never sets an id on its own', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.syncSignedInUser('user_2abc');
    await flush();
    expect(sdk.setUserId).not.toHaveBeenCalled();
  });

  test('clears the id on sign-out and on a different account, and keeps it for the same one', async () => {
    const { a, sdk } = make({ stored: core.CONSENT_GRANTED });
    await a.init();
    a.setUser('user_2abc');
    a.syncSignedInUser('user_2abc');
    a.syncSignedInUser(null);
    a.setUser('user_9xyz');
    a.syncSignedInUser('user_other');
    await flush();
    expect(sent(sdk, 'setUserId').map((c) => c[1])).toEqual(['user_2abc', null, 'user_9xyz', null]);
  });
});
