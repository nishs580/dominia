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

// Whether any FTUE screen is up over the map (the "Walk it to own it"
// welcome or a core-loop card). MapScreen hides its buttons and search while
// it is, so the map behind is bare (Figma 505:81 item 8). Separate from the
// card id: the welcome has no card but still wants a bare map.
let deckActive = false;
const deckListeners = new Set();

function getTutorialDeckActive() {
  return deckActive;
}

function setTutorialDeckActive(active) {
  const next = Boolean(active);
  if (next === deckActive) return;
  deckActive = next;
  for (const fn of [...deckListeners]) {
    try {
      fn(deckActive);
    } catch (err) {
      console.warn('[tutorialMapStore] deck listener failed', err?.message ?? err);
    }
  }
}

/** Subscribe to deck-active changes; returns the unsubscribe function. */
function onTutorialDeckActive(fn) {
  deckListeners.add(fn);
  return () => deckListeners.delete(fn);
}

// The city intro plays the "Walk it to own it" panel's rise itself, during
// its zoom (Figma 505:81 item 4), and primes the map's FtueWelcome with the
// name and city so it takes over in place: no second rise, no blank name.
// Also keeps the map bare (deck active) from the moment the map mounts.
let ftuePrime = null;

function primeFtueWelcome(info) {
  ftuePrime = { name: info?.name ?? null, city: info?.city ?? null };
  setTutorialDeckActive(true);
}

function getFtuePrime() {
  return ftuePrime;
}

function clearFtuePrime() {
  ftuePrime = null;
}

module.exports = {
  primeFtueWelcome,
  getFtuePrime,
  clearFtuePrime,
  getTutorialCard,
  setTutorialCard,
  clearTutorialCard,
  onTutorialCard,
  getTutorialDeckActive,
  setTutorialDeckActive,
  onTutorialDeckActive,
};
