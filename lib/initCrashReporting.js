import { initCrashReporting } from './crashReporting';

// Side-effect module, imported first in index.js. Imports are hoisted above
// statements, so calling initCrashReporting() inline in index.js would run only
// after App and its whole import graph had evaluated — any error thrown while
// loading those modules would be missed. Being the first import closes that gap.
initCrashReporting();
