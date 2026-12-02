// lib/tutorialMapStore.js
// The card → map channel for the core-loop deck (plan 2026-11-30-001 U2).
// The deck lives in a Modal mounted from App.js; MapScreen sits underneath and
// owns the parcels, camera and layers. The deck says which card is up; the map
// listens. Same listener pattern as lib/walkthroughFlags onWalkthroughFired.
//
// CommonJS, no React, so the plain-node jest suite can load it.

let current = null;
const listeners = new Set();

function notify() {
  for (const fn of [...listeners]) {
    try {
      fn(current);
    } catch (err) {
      console.warn('[tutorialMapStore] listener failed', err?.message ?? err);
    }
  }
}

function getTutorialCard() {
  return current;
}

function setTutorialCard(id) {
  const next = id ?? null;
  if (next === current) return;
  current = next;
  notify();
}

function clearTutorialCard() {
  setTutorialCard(null);
}

/** Subscribe; returns the unsubscribe function. */
function onTutorialCard(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

module.exports = { getTutorialCard, setTutorialCard, clearTutorialCard, onTutorialCard };
