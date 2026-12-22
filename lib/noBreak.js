// lib/noBreak.js
// Labels that must stay on one line (links, slanted buttons). Some Android
// phones measure italic, letter-spaced labels a little too narrow; the text
// then wraps at a space and, with numberOfLines={1}, everything after the
// first word is clipped ("SIGN", "FORGOT" — Figma 1273:2 items 1–3). With
// non-breaking spaces the line cannot break, so a mis-measure costs a few
// pixels at the end (covered by padding) instead of whole words.
//
// CommonJS, no React, so the plain-node jest suite can load it.

const NBSP = ' ';

/** `text` with every ordinary space as a non-breaking one; non-strings pass through. */
function noBreak(text) {
  return typeof text === 'string' ? text.replace(/ /g, NBSP) : text;
}

module.exports = { NBSP, noBreak };
