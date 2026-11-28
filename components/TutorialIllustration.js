// components/TutorialIllustration.js
// Board art above the core-loop "how it works" sheet (plan 2026-11-28-004 U3;
// Dominia-Temp core-loop boards 02–04 and their #refinement comments).
//
//   claiming      tilted navy territory with "43%" / "493 / 1145 steps"; a lime
//                 line runs clockwise round the perimeter to a blinking head
//                 ("the border green blinker should move around the perimeter").
//   attackDefend  red ATTACK tile with crossed swords, blue DEFEND tile with a
//                 shield; both pulse on the map's 2000 ms cadence ("The
//                 territories should pulsate").
//   endGoal       a diagonal staircase of six parcels that fill lime one by one
//                 ("fill up one by one in green ... being captured").
//
// Other card ids render nothing. Decorative only: hidden from screen readers
// and taps fall through. Reduce Motion shows a still resting frame.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Polyline } from 'react-native-svg';
import { colors, fonts } from '../lib/theme';
import { useReduceMotion } from './ui/shared';
import { FILL_HOLD_MS, FILL_STEP_MS, fillStep, perimeterHead } from '../lib/tutorialMotion';
import { PULSE_MS } from '../lib/mapPulse';

const ANGLE_DEG = -27; // same tilt as ChallengeTerritoryTile
const FRAME_MS = 33; // ~30 fps for the JS-timed parts
const RED = colors.enemy || '#E34234';

// ---- geometry -------------------------------------------------------------

function rotate(cx, cy, x, y) {
  const a = (ANGLE_DEG * Math.PI) / 180;
  return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
}

// Corners clockwise from top-left, in screen space, of a square of half-side h.
function corners(cx, cy, h) {
  return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => rotate(cx, cy, x, y));
}

const pts = (list) => list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

// Points from the first corner clockwise to `f` (0..1) of the way round.
function perimeterTo(cs, f) {
  const along = Math.min(1, Math.max(0, f)) * 4;
  const out = [cs[0]];
  for (let side = 0; side < 4; side += 1) {
    const a = cs[side];
    const b = cs[(side + 1) % 4];
    if (along >= side + 1) {
      out.push(b);
    } else {
      const t = along - side;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      break;
    }
  }
  return out;
}

// ---- clock ----------------------------------------------------------------

/** Elapsed ms since mount at ~30 fps while `active`; torn down on unmount. */
function useElapsed(active) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const start = Date.now();
    let last = 0;
    let raf = null;
    const tick = () => {
      const now = Date.now();
      if (now - last >= FRAME_MS) {
        last = now;
        setElapsed(now - start);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, [active]);
  return elapsed;
}

// ---- claiming -------------------------------------------------------------

const CLAIM_BOX = 280;
const CLAIM_HALF = 100; // ~200pt square
const CLAIM_REST = 0.43;

function Claiming({ reduceMotion }) {
  const elapsed = useElapsed(!reduceMotion);
  const head = reduceMotion ? CLAIM_REST : perimeterHead(elapsed);
  const c = CLAIM_BOX / 2;
  const cs = corners(c, c, CLAIM_HALF);
  const line = perimeterTo(cs, head);
  const [hx, hy] = line[line.length - 1];
  const blink = reduceMotion ? 1 : 0.6 + 0.4 * Math.cos((elapsed / 600) * Math.PI);

  return (
    <View style={{ width: CLAIM_BOX, height: CLAIM_BOX }}>
      <Svg width={CLAIM_BOX} height={CLAIM_BOX}>
        <Polygon points={pts(cs)} fill={colors.actionDeep} stroke={colors.action} strokeWidth={1.5} strokeOpacity={0.7} />
        {line.length > 1 ? (
          <Polyline
            points={pts(line)}
            fill="none"
            stroke={colors.lime}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        <Circle cx={hx} cy={hy} r={16} fill={colors.lime} opacity={0.18 * blink} />
        <Circle cx={hx} cy={hy} r={11} fill={colors.lime} opacity={0.25 * blink} />
        <Circle cx={hx} cy={hy} r={7} fill={colors.lime} opacity={blink} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <Text style={styles.percent} allowFontScaling={false}>43%</Text>
        <Text style={styles.steps} allowFontScaling={false}>493 / 1145 steps</Text>
      </View>
    </View>
  );
}

// ---- attack / defend ------------------------------------------------------

const TILE = 76;
const AD_W = 300;
const AD_H = 240;

function usePulse(reduceMotion) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: PULSE_MS,
          easing: Easing.bezier(0.2, 0, 0, 1),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);
  return pulse;
}

function SwordsGlyph() {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24">
      <Path
        d="M4 4 L15 15 M20 4 L9 15 M13 17 L17 13 M7 13 L11 17 M16 16 L20 20 M8 16 L4 20"
        fill="none"
        stroke={colors.white}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function ShieldGlyph() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24">
      <Path
        d="M12 3 L19 6 V11.5 C19 15.8 16 19.2 12 21 C8 19.2 5 15.8 5 11.5 V6 Z"
        fill="none"
        stroke={colors.white}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PulseTile({ pulse, reduceMotion, fill, stroke, children, style }) {
  const ring = reduceMotion
    ? { opacity: 0 }
    : {
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
        transform: [{ rotate: `${ANGLE_DEG}deg` }, { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
      };
  const breathe = reduceMotion
    ? null
    : {
        transform: [
          { scale: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.04, 1] }) },
        ],
      };
  return (
    <View style={[styles.tileSeat, style]}>
      <Animated.View style={[styles.tileShape, { borderColor: stroke }, ring]} />
      <Animated.View style={[styles.tileSeat, breathe]}>
        <View style={[styles.tileShape, styles.tileTilt, { backgroundColor: fill, borderColor: stroke }]} />
        {children}
      </Animated.View>
    </View>
  );
}

function AttackDefend({ reduceMotion }) {
  const pulse = usePulse(reduceMotion);
  return (
    <View style={{ width: AD_W, height: AD_H }}>
      <View style={[styles.row, { top: 14, left: 34 }]}>
        <PulseTile pulse={pulse} reduceMotion={reduceMotion} fill="rgba(227,66,52,0.35)" stroke={RED}>
          <SwordsGlyph />
        </PulseTile>
        <Text style={[styles.tag, { color: RED, marginLeft: 18 }]} allowFontScaling={false}>ATTACK</Text>
      </View>
      <View style={[styles.row, { top: 136, right: 34 }]}>
        <Text style={[styles.tag, { color: '#4D74FF', marginRight: 18 }]} allowFontScaling={false}>DEFEND</Text>
        <PulseTile pulse={pulse} reduceMotion={reduceMotion} fill={colors.action} stroke="#4D74FF">
          <ShieldGlyph />
        </PulseTile>
      </View>
    </View>
  );
}

// ---- end goal -------------------------------------------------------------

const GOAL_COUNT = 6;
const GOAL_W = 300;
const GOAL_H = 260;
const GOAL_HALF = 30;
const GOAL_PITCH = 66;
const POP_MS = 180;
// Staircase in the tilted grid's own frame (col, row), filled in this order.
const GOAL_CELLS = [[-1.5, -1], [-0.5, -1], [-0.5, 0], [0.5, 0], [0.5, 1], [1.5, 1]];

function EndGoal({ reduceMotion }) {
  const elapsed = useElapsed(!reduceMotion);
  const step = reduceMotion ? GOAL_COUNT : fillStep(elapsed, GOAL_COUNT);
  const cycle = GOAL_COUNT * FILL_STEP_MS + FILL_HOLD_MS;
  const inCycle = elapsed % cycle;
  const cx = GOAL_W / 2;
  const cy = GOAL_H / 2;

  return (
    <Svg width={GOAL_W} height={GOAL_H}>
      {GOAL_CELLS.map(([col, row], i) => {
        const [tx, ty] = rotate(cx, cy, col * GOAL_PITCH, row * GOAL_PITCH);
        const filled = i < step;
        // The tile filled on this step pops in; earlier ones sit at rest.
        const pop = !filled || reduceMotion || i !== step - 1
          ? 1
          : Math.min(1, Math.max(0, (inCycle - (i + 1) * FILL_STEP_MS) / POP_MS));
        const s = 0.85 + 0.15 * pop;
        return (
          <G key={i}>
            <Polygon points={pts(corners(tx, ty, GOAL_HALF))} fill={colors.action} stroke="#4D74FF" strokeWidth={1.5} />
            {filled ? (
              <Polygon
                points={pts(corners(tx, ty, GOAL_HALF * s))}
                fill={colors.lime}
                fillOpacity={0.85 * pop}
                stroke={colors.lime}
                strokeOpacity={pop}
                strokeWidth={2}
              />
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
}

// ---- entry ----------------------------------------------------------------

const SIZES = {
  claiming: [CLAIM_BOX, CLAIM_BOX],
  attackDefend: [AD_W, AD_H],
  endGoal: [GOAL_W, GOAL_H],
};

export default function TutorialIllustration({ id }) {
  const reduceMotion = useReduceMotion();
  const [box, setBox] = useState(null);
  const size = SIZES[id];
  if (!size) return null;

  // Shrink to fit the space above the sheet on short screens.
  const scale = box ? Math.min(1, box.width / size[0], box.height / size[1]) : 1;
  let art = null;
  if (id === 'claiming') art = <Claiming reduceMotion={reduceMotion} />;
  else if (id === 'attackDefend') art = <AttackDefend reduceMotion={reduceMotion} />;
  else art = <EndGoal reduceMotion={reduceMotion} />;

  return (
    <View
      style={styles.fill}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => setBox(e.nativeEvent.layout)}
    >
      {box && scale > 0 ? <View style={{ transform: [{ scale }] }}>{art}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  percent: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: colors.white },
  steps: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.white, marginTop: 2 },
  row: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  tag: { fontFamily: fonts.display, fontSize: 20, fontStyle: 'italic', textTransform: 'uppercase' },
  tileSeat: { width: TILE * 1.3, height: TILE * 1.3, alignItems: 'center', justifyContent: 'center' },
  tileShape: { position: 'absolute', width: TILE, height: TILE, borderWidth: 2 },
  tileTilt: { transform: [{ rotate: `${ANGLE_DEG}deg` }] },
});
