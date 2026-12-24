import { initAnalytics } from './analytics';

// Side-effect module, imported from index.js before
// App. Reads the stored consent and switches native collection on or off
// before the first screen renders. firebase.json already keeps collection off
// natively, so nothing is sent while this read is in flight.
initAnalytics();
