// ContestedPulseLayer — the Figma `alert-pulse` on an attacked territory
// (plan 2026-11-28-003 U3; 07 Solo defend / 08 Alliance defend boards): a red
// ring that leaves the territory's solid rim, grows outward and fades, every
// 2000 ms. It owns its own animation clock so only this layer re-renders per
// frame, not the whole map screen. Reduce Motion leaves the ring hidden.
//
// Render it inside the territories ShapeSource (or pass `sourceID`) with the
// contested filter; mount it only while a contested territory is loaded.

import React, { useEffect, useMemo, useState } from 'react';
import MapboxGL from '@rnmapbox/maps';
import { PULSE_MS, ringFrame } from '../lib/mapPulse';
import { colors } from '../lib/theme';
import { useReduceMotion } from './ui/shared';

// ~12 fps: enough for an attention cue without flooding the style bridge.
const FRAME_MS = 80;

export default function ContestedPulseLayer({ id = 'territories-contested-pulse', sourceID, filter }) {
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

  const frame = ringFrame(t, { reduceMotion });
  const style = useMemo(
    () => ({
      lineColor: colors.enemy,
      lineWidth: frame.width,
      lineOpacity: frame.opacity,
      lineBlur: 1,
      lineJoin: 'round',
      lineEmissiveStrength: 1.0,
    }),
    [frame.width, frame.opacity],
  );

  return <MapboxGL.LineLayer id={id} sourceID={sourceID} filter={filter} style={style} />;
}
