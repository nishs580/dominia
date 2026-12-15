// lib/localeOverlay.js
// Deep-merges a platform locale overlay (e.g. locales/en.ios.json) over a
// base locale resource. Used by i18n/index.js on iOS so screens keep asking
// for the same keys while iOS gets Apple Health wording instead of Health
// Connect wording. Pure, non-mutating: the base resources Android uses are
// never touched.
//
// CommonJS like every Jest-covered lib module (plain-node Jest, no Babel).

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function applyLocaleOverlay(base, overlay) {
  const out = {};
  for (const [k, v] of Object.entries(base ?? {})) {
    out[k] = isPlainObject(v) ? applyLocaleOverlay(v, undefined) : v;
  }
  for (const [k, v] of Object.entries(overlay ?? {})) {
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? applyLocaleOverlay(out[k], v) : v;
  }
  return out;
}

module.exports = { applyLocaleOverlay };
