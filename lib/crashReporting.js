import { getCrashlytics, log, recordError as nativeRecordError, setUserId } from '@react-native-firebase/crashlytics';

// Crash reporting (Firebase Crashlytics). The single owner of every Crashlytics
// call in the app — screens and lifecycles import from here, never from the
// SDK directly.
//
// Fatal native crashes, uncaught JS exceptions and unhandled promise
// rejections need no code: the SDK installs its global handlers (chaining to
// React Native's default red-box/exit behaviour) the first time the Crashlytics
// module is instantiated, which initCrashReporting() does from index.js.
//
// Collection follows the SDK defaults: on in release builds, off in __DEV__
// builds (no firebase.json `crashlytics_debug_enabled` override).
//
// Every function here swallows its own failures. Crash reporting is
// diagnostics — it must never be the thing that crashes the app.

// Crashlytics keeps a 64 KB rolling log per session; one breadcrumb should not
// be able to evict the rest of it.
const MAX_BREADCRUMB_LENGTH = 4000;

let instance = null;

function crashlytics() {
  if (instance) return instance;
  try {
    instance = getCrashlytics();
  } catch (err) {
    console.warn('[crash] Crashlytics unavailable:', err?.message);
    return null;
  }
  return instance;
}

function truncate(message) {
  return message.length > MAX_BREADCRUMB_LENGTH ? message.slice(0, MAX_BREADCRUMB_LENGTH) : message;
}

/**
 * Instantiates Crashlytics, which installs its global JS error and
 * unhandled-rejection handlers. Call once, as early as possible.
 * @returns {boolean} whether Crashlytics is available.
 */
export function initCrashReporting() {
  return crashlytics() !== null;
}

/**
 * Crashlytics needs a real Error (it reads the stack). JS can throw anything.
 * @param {unknown} value
 * @returns {Error}
 */
export function toError(value) {
  if (value instanceof Error) return value;
  if (typeof value === 'string') return new Error(value);
  let message;
  try {
    message = JSON.stringify(value);
  } catch {
    message = undefined;
  }
  return new Error(message ?? String(value));
}

/**
 * Adds a line to the Crashlytics log attached to the next report.
 * @param {string} message
 */
export function logBreadcrumb(message) {
  const c = crashlytics();
  if (!c) return;
  try {
    log(c, truncate(String(message)));
  } catch (err) {
    console.warn('[crash] log failed:', err?.message);
  }
}

/**
 * Records a caught error as a non-fatal report.
 * @param {unknown} error
 * @param {string} [context] short identifier of where it was caught, e.g. 'claim.submit'
 */
export function recordError(error, context) {
  const c = crashlytics();
  if (!c) return;
  const err = toError(error);
  try {
    if (context) log(c, truncate(`${context}: ${err.message}`));
    nativeRecordError(c, err);
  } catch (e) {
    console.warn('[crash] recordError failed:', e?.message);
  }
}

/**
 * Records an error caught by a React error boundary, with the component stack
 * as a breadcrumb (the JS stack alone does not say which screen broke).
 * @param {unknown} error
 * @param {string} [componentStack] errorInfo.componentStack from componentDidCatch
 */
export function recordRenderError(error, componentStack) {
  if (componentStack) logBreadcrumb(`componentStack:${componentStack}`);
  recordError(error, 'render');
}

/**
 * Associates subsequent reports with a player. Pass the opaque Clerk user id
 * only — never email, username or location. Pass null on sign-out.
 * @param {string|null} userId
 */
export function setCrashUser(userId) {
  const c = crashlytics();
  if (!c) return;
  try {
    Promise.resolve(setUserId(c, userId ?? '')).catch((err) => {
      console.warn('[crash] setUserId failed:', err?.message);
    });
  } catch (err) {
    console.warn('[crash] setUserId failed:', err?.message);
  }
}
