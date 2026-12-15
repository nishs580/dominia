// ParcelPulseLayer — a parcel that calls for attention (plan 2026-11-30-001 U3;
// R4, R11): a soft glow, a ring that leaves the parcel's solid rim, grows
// outward and fades every 2000 ms (`ringFrame`, lib/mapPulse.js), and the rim
// itself on top. Figma `alert-pulse` on the 07 Solo / 08 Alliance defend
// boards. One implementation for the main map's under-attack territory (red)
// and the attack/defend card (red ATTACK, blue DEFEND).
//
// Two ways to feed it:
//   - `sourceID` + `filter`: sit on an existing source (the main map's
//     territories). Inside that ShapeSource the source passes `sourceID` in.
//   - `geometry`: the layer renders its own ShapeSource (`<idPrefix>-source`).
//
// Layer ids: `<idPrefix>-glow`, `<idPrefix>-pulse`, and `<idPrefix>` for the
// rim, so the main map keeps its long-standing `territories-contested` ids.
// It owns its own clock so only this layer re-renders per frame, and the
// clock stops on unmount. Reduce Motion rests: glow and rim, no ring.

import React, { useEffect, useMemo, useState } from 'react';
import MapboxGL from '@rnmapbox/maps';
import { PULSE_MS, RIM_WIDTH, ringFrame } from '../../lib/mapPulse';
import { colors } from '../../lib/theme';
import { useReduceMotion } from '../ui/shared';

// ~12 fps: enough for an attention cue without flooding the style bridge.
const FRAME_MS = 80;

function feature(geometry) {
  return { type: 'Feature', properties: {}, geometry };
}

/**
 * @param {object}  props
 * @param {string}  [props.idPrefix]  Layer (and own-source) id prefix.
 * @param {string}  [props.color]     Rim, glow and ring colour (default colors.enemy).
 * @param {string}  [props.sourceID]  Existing source to draw from.
 * @param {Array}   [props.filter]    Mapbox filter on that source.
 * @param {object}  [props.geometry]  Polygon/MultiPolygon; renders its own source.
 */
export default function ParcelPulseLayer({
  idPrefix = 'parcel-pulse',
  color = colors.enemy,
  sourceID,
  filter,
  geometry,
}) {
  const reduceMotion = useReduceMotion();
  const [t, setT] = useState(0);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const started = Date.now();
    const timer = setInterval(() => {
      setT(((Date.now() - started) % PULSE_MS) / PULSE_MS);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [reduceMotion]);

  const glowStyle = useMemo(
    () => ({ lineColor: color, lineWidth: 14, lineBlur: 10, lineOpacity: 0.45, lineEmissiveStrength: 1.0 }),
    [color],
  );
  const rimStyle = useMemo(
    () => ({ lineColor: color, lineWidth: RIM_WIDTH, lineOpacity: 1, lineJoin: 'round', lineEmissiveStrength: 1.0 }),
    [color],
  );
  const frame = ringFrame(t, { reduceMotion });
  const ringStyle = useMemo(
    () => ({
      lineColor: color,
      lineWidth: frame.width,
      lineOpacity: frame.opacity,
      lineBlur: 1,
      lineJoin: 'round',
      lineEmissiveStrength: 1.0,
    }),
    [color, frame.width, frame.opacity],
  );

  const shape = useMemo(() => (geometry ? feature(geometry) : null), [geometry]);
  // ShapeSource does not pass its id through a Fragment, so name it here.
  const ownSourceID = `${idPrefix}-source`;
  const layerSource = shape ? ownSourceID : sourceID;

  const layers = (
    <>
      <MapboxGL.LineLayer id={`${idPrefix}-glow`} sourceID={layerSource} filter={filter} style={glowStyle} />
      <MapboxGL.LineLayer id={`${idPrefix}-pulse`} sourceID={layerSource} filter={filter} style={ringStyle} />
      <MapboxGL.LineLayer id={idPrefix} sourceID={layerSource} filter={filter} style={rimStyle} />
    </>
  );

  if (shape) {
    return (
      <MapboxGL.ShapeSource id={ownSourceID} shape={shape}>
        {layers}
      </MapboxGL.ShapeSource>
    );
  }
  return layers;
}
