// CaptureFillLayer — parcels turning green one after another (plan
// 2026-11-30-001 U3; R5, R12). Given ordered parcels, each fills lime with a
// lime outline in turn, `FILL_STEP_MS` apart (lib/tutorialMotion.js `fillStep`),
// and the set holds full for `FILL_HOLD_MS`. Then it either clears and starts
// over (`loop`, the end-goal card) or stays full and calls `onDone` once (a
// real claim success on the main map).
//
// The fade itself is Mapbox's own opacity transition, so the JS clock only has
// to say how many parcels are filled; it re-renders only when that count
// moves and stops on unmount (and, without `loop`, once done). One ShapeSource
// per parcel (the callers pass at most six). Reduce Motion rests: every
// parcel filled at once; `onDone` still fires after the same total time so
// callers sequence the same way.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import MapboxGL from '@rnmapbox/maps';
import { FILL_HOLD_MS, FILL_STEP_MS, fillStep } from '../../lib/tutorialMotion';
import { TERRITORY_PALETTE } from '../../lib/territoryPalette';
import { useReduceMotion } from '../ui/shared';

// The count only changes every FILL_STEP_MS; ~20 fps keeps it on the beat.
const FRAME_MS = 50;
const FILL_OPACITY = 0.55;
const LINE_WIDTH = 2.5;
const FADE = { duration: Math.round(FILL_STEP_MS * 0.8), delay: 0 };

function feature(geometry) {
  return { type: 'Feature', properties: {}, geometry };
}

function fillStyle(on) {
  return {
    fillColor: TERRITORY_PALETTE.yours,
    fillOpacity: on ? FILL_OPACITY : 0,
    fillOpacityTransition: FADE,
    fillEmissiveStrength: 1.0,
  };
}

function lineStyle(on) {
  return {
    lineColor: TERRITORY_PALETTE.yours,
    lineWidth: LINE_WIDTH,
    lineOpacity: on ? 1 : 0,
    lineOpacityTransition: FADE,
    lineJoin: 'round',
    lineEmissiveStrength: 1.0,
  };
}

/**
 * @param {object}   props
 * @param {Array<{id: string|number, geometry: object}>} props.parcels  Fill order.
 * @param {boolean}  [props.loop]      Clear and repeat after the hold.
 * @param {Function} [props.onDone]    Called once after the hold (not when looping).
 * @param {string}   [props.idPrefix]  Source/layer id prefix.
 */
export default function CaptureFillLayer({ parcels, loop = false, onDone, idPrefix = 'capture-fill' }) {
  const reduceMotion = useReduceMotion();
  const list = useMemo(() => (Array.isArray(parcels) ? parcels.filter((p) => p?.geometry) : []), [parcels]);
  const count = list.length;
  const [filled, setFilled] = useState(reduceMotion ? count : 0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (count === 0) return undefined;
    const cycle = count * FILL_STEP_MS + FILL_HOLD_MS;
    if (reduceMotion) {
      setFilled(count);
      if (loop) return undefined;
      const done = setTimeout(() => onDoneRef.current?.(), cycle);
      return () => clearTimeout(done);
    }
    setFilled(0);
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - started;
      if (!loop && elapsed >= cycle) {
        clearInterval(timer);
        setFilled(count);
        onDoneRef.current?.();
        return;
      }
      setFilled(fillStep(elapsed, count));
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [count, loop, reduceMotion]);

  const shapes = useMemo(() => list.map((p) => feature(p.geometry)), [list]);

  return (
    <>
      {list.map((p, i) => {
        const on = i < filled;
        const sourceID = `${idPrefix}-${p.id ?? i}`;
        return (
          <MapboxGL.ShapeSource key={sourceID} id={sourceID} shape={shapes[i]}>
            <MapboxGL.FillLayer id={`${sourceID}-fill`} style={fillStyle(on)} />
            <MapboxGL.LineLayer id={`${sourceID}-line`} style={lineStyle(on)} />
          </MapboxGL.ShapeSource>
        );
      })}
    </>
  );
}
