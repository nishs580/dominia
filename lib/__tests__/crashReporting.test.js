/**
 * lib/__tests__/crashReporting.test.js
 *
 * The app's jest config has no Babel transform, so (like the other lib tests)
 * the ESM source is loaded as text and its single import is swapped for an
 * injected fake of the @react-native-firebase/crashlytics modular API.
 */

const fs = require('fs');
const path = require('path');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'crashReporting.js'), 'utf8');
const IMPORT_RE = /import \{[^}]*\} from '@react-native-firebase\/crashlytics';/;

function loadCrashReporting(native) {
  if (!IMPORT_RE.test(SOURCE)) {
    throw new Error('crashReporting.js no longer imports @react-native-firebase/crashlytics in the expected form');
  }
  const body = SOURCE
    .replace(
      IMPORT_RE,
      'const { getCrashlytics, log, recordError: nativeRecordError, setUserId } = native;',
    )
    .replace(/^export (function|const)/gm, '$1');
  // eslint-disable-next-line no-new-func
  return new Function(
    'native',
    `${body}\nreturn { initCrashReporting, recordError, recordRenderError, logBreadcrumb, setCrashUser, toError };`,
  )(native);
}

const INSTANCE = { __fake: 'crashlytics-instance' };

function makeNative(overrides = {}) {
  return {
    getCrashlytics: jest.fn(() => INSTANCE),
    log: jest.fn(),
    recordError: jest.fn(),
    setUserId: jest.fn(async () => null),
    ...overrides,
  };
}

let warnSpy;
beforeEach(() => {
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warnSpy.mockRestore();
});

describe('initCrashReporting', () => {
  test('instantiates Crashlytics once (this is what installs the global JS handlers) and reports success', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    expect(cr.initCrashReporting()).toBe(true);
    cr.recordError(new Error('later'));
    cr.logBreadcrumb('later');

    expect(native.getCrashlytics).toHaveBeenCalledTimes(1);
  });

  test('returns false and does not throw when the native module is unavailable', () => {
    const native = makeNative({
      getCrashlytics: jest.fn(() => {
        throw new Error('Native module RNFBCrashlyticsModule not found');
      }),
    });
    const cr = loadCrashReporting(native);

    expect(cr.initCrashReporting()).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
  });
});

describe('toError', () => {
  test('returns Error instances (including subclasses) unchanged', () => {
    const cr = loadCrashReporting(makeNative());
    const err = new TypeError('bad type');
    expect(cr.toError(err)).toBe(err);
  });

  test('wraps a thrown string as an Error with that message', () => {
    const cr = loadCrashReporting(makeNative());
    const out = cr.toError('boom');
    expect(out).toBeInstanceOf(Error);
    expect(out.message).toBe('boom');
  });

  test('wraps a thrown plain object using its JSON form', () => {
    const cr = loadCrashReporting(makeNative());
    const out = cr.toError({ code: 'E_FAIL', status: 500 });
    expect(out).toBeInstanceOf(Error);
    expect(out.message).toBe('{"code":"E_FAIL","status":500}');
  });

  test('falls back to String() for values JSON cannot serialise', () => {
    const cr = loadCrashReporting(makeNative());
    const circular = {};
    circular.self = circular;
    expect(cr.toError(circular).message).toBe('[object Object]');
    expect(cr.toError(undefined).message).toBe('undefined');
  });
});

describe('recordError', () => {
  test('records the error as a non-fatal and logs the context breadcrumb first', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);
    const err = new Error('claim submit failed');

    cr.recordError(err, 'claim.submit');

    expect(native.log).toHaveBeenCalledWith(INSTANCE, 'claim.submit: claim submit failed');
    expect(native.recordError).toHaveBeenCalledWith(INSTANCE, err);
    expect(native.log.mock.invocationCallOrder[0]).toBeLessThan(
      native.recordError.mock.invocationCallOrder[0],
    );
  });

  test('without context, records the error and writes no breadcrumb', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.recordError(new Error('x'));

    expect(native.log).not.toHaveBeenCalled();
    expect(native.recordError).toHaveBeenCalledTimes(1);
  });

  test('normalises a non-Error value before handing it to Crashlytics', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.recordError('plain string failure');

    const recorded = native.recordError.mock.calls[0][1];
    expect(recorded).toBeInstanceOf(Error);
    expect(recorded.message).toBe('plain string failure');
  });

  test('never throws when Crashlytics itself throws', () => {
    const native = makeNative({
      recordError: jest.fn(() => {
        throw new Error('native bridge exploded');
      }),
    });
    const cr = loadCrashReporting(native);

    expect(() => cr.recordError(new Error('original'), 'ctx')).not.toThrow();
    expect(warnSpy).toHaveBeenCalled();
  });

  test('is a no-op when the native module is unavailable', () => {
    const native = makeNative({
      getCrashlytics: jest.fn(() => {
        throw new Error('not linked');
      }),
    });
    const cr = loadCrashReporting(native);

    expect(() => cr.recordError(new Error('x'), 'ctx')).not.toThrow();
    expect(native.recordError).not.toHaveBeenCalled();
    expect(native.log).not.toHaveBeenCalled();
  });
});

describe('recordRenderError', () => {
  test('logs the React component stack, then records the render error', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);
    const err = new Error('Cannot read properties of undefined');
    const componentStack = '\n    in MapScreen\n    in TabNavigator\n    in App';

    cr.recordRenderError(err, componentStack);

    const breadcrumbs = native.log.mock.calls.map((c) => c[1]);
    expect(breadcrumbs).toContain(`componentStack:${componentStack}`);
    expect(native.recordError).toHaveBeenCalledWith(INSTANCE, err);
  });

  test('truncates very long component stacks so the breadcrumb stays bounded', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);
    const componentStack = '\n    in Deep'.repeat(2000); // ~22k chars

    cr.recordRenderError(new Error('deep'), componentStack);

    const stackCrumb = native.log.mock.calls.map((c) => c[1]).find((m) => m.startsWith('componentStack:'));
    expect(stackCrumb.length).toBeLessThanOrEqual(4000);
  });

  test('still records when no component stack is provided', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.recordRenderError(new Error('no stack'));

    expect(native.recordError).toHaveBeenCalledTimes(1);
  });
});

describe('setCrashUser', () => {
  test('binds the Clerk user id to crash reports', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.setCrashUser('user_2abcDEF');

    expect(native.setUserId).toHaveBeenCalledWith(INSTANCE, 'user_2abcDEF');
  });

  test('clears the user id on sign-out (null -> empty string)', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.setCrashUser(null);

    expect(native.setUserId).toHaveBeenCalledWith(INSTANCE, '');
  });

  test('swallows a rejected setUserId promise instead of leaving it unhandled', async () => {
    const native = makeNative({
      setUserId: jest.fn(() => Promise.reject(new Error('native rejected'))),
    });
    const cr = loadCrashReporting(native);

    expect(() => cr.setCrashUser('user_x')).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));

    expect(warnSpy).toHaveBeenCalled();
  });
});

describe('logBreadcrumb', () => {
  test('writes the message to the Crashlytics log', () => {
    const native = makeNative();
    const cr = loadCrashReporting(native);

    cr.logBreadcrumb('nav: MapScreen');

    expect(native.log).toHaveBeenCalledWith(INSTANCE, 'nav: MapScreen');
  });

  test('never throws when the native log call throws', () => {
    const native = makeNative({
      log: jest.fn(() => {
        throw new Error('log failed');
      }),
    });
    const cr = loadCrashReporting(native);

    expect(() => cr.logBreadcrumb('x')).not.toThrow();
  });
});
