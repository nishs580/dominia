// PerimeterTraceLayer — the player's lime trace round a real parcel border
// with the pulsing player dot at its head (plan 2026-11-30-001 U3; R3, R10).
// One implementation for the live claim / attack / defend map (ChallengeMap,
// driven by walk progress) and the "Claiming territory" card on the main map
// (looping on its own clock).
//
//   fraction — 0..1 round the perimeter, driven by the caller. Quantised to
//              whole percent so geometry is only rebuilt when the number moves.
//   loop     — ignore `fraction`; the layer owns a clock and travels round the
//              border with `perimeterHead` (lib/tutorialMotion.js), forever.
//   blink    — the head's opacity cycles with `blinkOpacity`.
//   percentAt — [lng, lat]: show "NN% Completed" there, from the same step as
//              the line so the number and the trace never disagree (Figma
//              505:81 item 2, the Claiming territory card).
//
// The clock only runs while looping or blinking and stops on unmount. Reduce
// Motion rests: a looping trace shows the whole border, the head holds steady.
// Mount it as a MapView child; `idPrefix` keeps several instances apart.

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import MapboxGL from '@rnmapbox/maps';
import { perimeterTrace } from '../../lib/challengeScreen';
import { blinkOpacity, perimeterHead } from '../../lib/tutorialMotion';
import { colors, fonts } from '../../lib/theme';
import { useReduceMotion } from '../ui/shared';
import PlayerPulse from '../PlayerPulse';

// ~30 fps: the head should glide, not tick.
const FRAME_MS = 33;

// Dominia-Temp trace boards: a 4pt lime line, round caps, mitred corners.
const TRACE_LINE_STYLE = {
  lineColor: colors.lime,
  lineWidth: 4,
  lineCap: 'round',
  lineJoin: 'miter',
  lineEmissiveStrength: 1.0,
};

function feature(geometry) {
  return { type: 'Feature', properties: {}, geometry };
}

/**
 * @param {object}  props
 * @param {object}  props.geometry       Parcel Polygon/MultiPolygon.
 * @param {number}  [props.fraction]     0..1 progress round the border (ignored when `loop`).
 * @param {boolean} [props.loop]         Own a clock and loop the trace.
 * @param {boolean} [props.blink]        Pulse the head's opacity.
 * @param {string}  [props.idPrefix]     Source/layer id prefix (`<p>` source, `<p>-line` layer).
 * @param {string}  [props.headTestID]   testID on the head's PlayerPulse.
 * @param {number[]} [props.percentAt]   [lng, lat] of the "NN% Completed" chip.
 */
export default function PerimeterTraceLayer({
  geometry,
  fraction = 0,
  loop = false,
  blink = false,
  idPrefix = 'perimeter-trace',
  headTestID,
  percentAt = null,
}) {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const ticking = (loop || blink) && !reduceMotion;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!ticking) {
      setElapsed(0);
      return undefined;
    }
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), FRAME_MS);
    return () => clearInterval(timer);
  }, [ticking]);

  // Looping: the clock drives the head (whole border at rest). Driven: the
  // caller's fraction, stepped to whole percent like the on-screen number.
  const step = loop
    ? (reduceMotion ? 1 : perimeterHead(elapsed))
    : Math.round(Math.max(0, Math.min(1, Number(fraction) || 0)) * 100) / 100;
  const trace = useMemo(() => (geometry ? perimeterTrace(geometry, step) : null), [geometry, step]);
  const lineShape = useMemo(() => (trace?.line ? feature(trace.line) : null), [trace]);

  const headOpacity = blink && !reduceMotion ? blinkOpacity(elapsed) : 1;

  return (
    <>
      {lineShape ? (
        <MapboxGL.ShapeSource id={idPrefix} shape={lineShape}>
          <MapboxGL.LineLayer id={`${idPrefix}-line`} style={TRACE_LINE_STYLE} />
        </MapboxGL.ShapeSource>
      ) : null}
      {trace?.head ? (
        <MapboxGL.MarkerView coordinate={trace.head} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
          <View pointerEvents="none" style={headOpacity === 1 ? null : { opacity: headOpacity }}>
            <PlayerPulse testID={headTestID} />
          </View>
        </MapboxGL.MarkerView>
      ) : null}
      {Array.isArray(percentAt) ? (
        <MapboxGL.MarkerView coordinate={percentAt} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
          <View pointerEvents="none" style={styles.percent}>
            <Text style={styles.percentText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {t('tutorialMap.percentCompleted', {
                defaultValue: '{{percent}}% Completed',
                percent: Math.round(step * 100),
              })}
            </Text>
          </View>
        </MapboxGL.MarkerView>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  percent: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(1,4,15,0.72)',
  },
  percentText: { fontFamily: fonts.display, fontSize: 13, lineHeight: 16, color: '#FDFDFD' },
});
