// components/CountdownSweep.js
// The one clockwise countdown sweep (plan 2026-11-30-001 U6; R13). Two shapes:
//
//   square  the Ready tile's lighter wedge, turning clockwise from 12 o'clock
//           over the arm window, clipped to the tile's rotated square. Covers
//           the tile when the deadline passes. Drawn as an overlay Svg the
//           size of the tile, so ChallengeTerritoryTile looks as it did when
//           it drew the wedge itself.
//   ring    a small round timer beside TIME LEFT: a faint full track and a
//           filled pie of the time REMAINING. The pie's leading edge moves
//           clockwise from 12 o'clock and eats it, so it drains clockwise
//           and is empty at the deadline (reads like a clock hand, and
//           "less colour = less time" matches the falling number beside it).
//
// Owns its ~10 fps clock (useCountdownSweep), which only runs while there is
// a deadline and a window. Not gated on Reduce Motion: the sweep conveys
// time, it is not decoration for its own sake. Always hidden from screen
// readers; the TIME LEFT text beside it carries the value.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon } from 'react-native-svg';
import { colors } from '../lib/theme';
import { useSvgId } from './ui/shared';
import { sweepFraction, wedgePath } from '../lib/tutorialMotion';

const SWEEP_FRAME_MS = 100;

/**
 * Elapsed fraction (0..1) of the window ending at `until`, re-rendered at
 * ~10 fps while active. 0 when there is no deadline or no window.
 * @param {number|string|null} until  Deadline, ms epoch or ISO string.
 * @param {number} windowMs           Length of the swept window.
 */
export function useCountdownSweep(until, windowMs) {
  const [now, setNow] = useState(() => Date.now());
  const active = until != null && windowMs > 0;
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), SWEEP_FRAME_MS);
    return () => clearInterval(id);
  }, [active]);
  return active ? sweepFraction({ now, armExpiresAt: until, windowMs }) : 0;
}

/**
 * @param {object} props
 * @param {number|string|null} props.until  Deadline (ms or ISO).
 * @param {number} props.windowMs           Length of the window that ends at `until`.
 * @param {'square'|'ring'} [props.shape]
 * @param {number} [props.size]             Box side in pt (square: the tile's box).
 * @param {string} [props.points]           Square only: the polygon to clip to.
 * @param {string} [props.clipD]            Square only: an SVG path to clip to
 *   instead of `points` (the parcel's real outline on the Ready tile).
 * @param {string} [props.color]            Wedge colour (square default #6F8FFF, ring lime).
 * @param {number} [props.opacity]          Square only: wedge opacity (default 0.45).
 * @param {object} [props.style]
 */
export default function CountdownSweep({
  until,
  windowMs,
  shape = 'ring',
  size = 22,
  points = null,
  clipD = null,
  color,
  opacity = 0.45,
  style,
}) {
  const clipId = useSvgId('cdclip');
  const elapsed = useCountdownSweep(until, windowMs);
  const active = until != null && windowMs > 0;
  const c = size / 2;

  if (shape === 'square') {
    if (!(elapsed > 0) || (!points && !clipD)) return null;
    return (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, style]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Svg width={size} height={size}>
          <Defs>
            <ClipPath id={clipId}>
              {clipD ? <Path d={clipD} /> : <Polygon points={points} />}
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clipId})`}>
            <Path d={wedgePath(c, c, size, elapsed)} fill={color ?? '#6F8FFF'} fillOpacity={opacity} />
          </G>
        </Svg>
      </View>
    );
  }

  if (!active) return null;
  const tone = color ?? colors.lime;
  const track = 1.5;
  const trackR = c - track / 2;
  const pieR = Math.max(0, c - track - 1.5);
  const remaining = 1 - elapsed;
  // wedgePath draws 0 → f clockwise from 12; rotating the remaining pie by
  // the elapsed angle puts it at elapsed → 360, so it drains clockwise.
  const pie = wedgePath(c, c, pieR, remaining);
  return (
    <View
      pointerEvents="none"
      style={[{ width: size, height: size }, style]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={trackR} fill="none" stroke={tone} strokeOpacity={0.3} strokeWidth={track} />
        {pie ? (
          <Path d={pie} fill={tone} transform={`rotate(${(elapsed * 360).toFixed(2)} ${c} ${c})`} />
        ) : null}
      </Svg>
    </View>
  );
}
