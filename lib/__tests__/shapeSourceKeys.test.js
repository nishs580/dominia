/**
 * Guard for a Fabric crash (Nothing phone, 2026-11-30):
 *
 *   JSApplicationIllegalArgumentException: Error while updating property
 *   'minZoomLevel' of a view managed by: RNMBXSymbolLayer
 *   … ClassCastException: Dynamic value from Object is not a number
 *
 * @rnmapbox/maps ShapeSource drops null children BEFORE React.Children.map
 * gives them positional keys (.0, .1, …). A conditional layer that mounts
 * mid-session (e.g. the contested-parcel pulse when an attacked territory
 * loads) shifts every later layer by one key, so React reuses one
 * SymbolLayer's native view for its neighbour. territories-labels inherited
 * territories-emblems' view, minZoomLevel went 11 → undefined, Fabric sent
 * null, and the native setter's asDouble() threw.
 *
 * Explicit keys make React match layers by identity, not position. Every
 * layer inside a ShapeSource that has any conditional child must carry one.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const FILES = [
  'screens/MapScreen.js',
  'components/ChallengeMap.js',
  'components/map/TutorialMapMarks.js',
  'components/map/PerimeterTraceLayer.js',
  'components/map/CaptureFillLayer.js',
  'components/map/ParcelPulseLayer.js',
];

// Opening tags of layer elements: MapboxGL.*Layer or our own *Layer components.
const LAYER_TAG = /<((?:MapboxGL\.)?[A-Z]\w*Layer)\b([^>]*?)\/?>/gs;

function shapeSourceBlocks(src) {
  const blocks = [];
  const open = /<MapboxGL\.ShapeSource\b/g;
  let m;
  while ((m = open.exec(src))) {
    const end = src.indexOf('</MapboxGL.ShapeSource>', m.index);
    if (end === -1) continue;
    blocks.push({ start: m.index, body: src.slice(m.index, end) });
  }
  return blocks;
}

function lineOf(src, index) {
  return src.slice(0, index).split('\n').length;
}

describe('every layer in a ShapeSource with conditional children has an explicit key', () => {
  test.each(FILES)('%s', (file) => {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const missing = [];
    for (const block of shapeSourceBlocks(src)) {
      // Skip the opening tag's name; an arrow `=>` inside its props may end
      // the skip early, which only widens the scan, never narrows it.
      const afterOpen = block.body.indexOf('>');
      const children = block.body.slice(afterOpen + 1);
      const hasConditional = /\)\s*:\s*null\s*\}|&&\s*\(?\s*</.test(children);
      if (!hasConditional) continue;
      let t;
      LAYER_TAG.lastIndex = 0;
      while ((t = LAYER_TAG.exec(children))) {
        if (!/\bkey=/.test(t[2])) {
          missing.push(`${file}:${lineOf(src, block.start + afterOpen + 1 + t.index)} <${t[1]}>`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
