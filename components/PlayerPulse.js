// PlayerPulse — the player's position on the Dominia-Temp challenge map
// (plan 2026-11-28-003 U2; Figma `progress-dot` + `progress-dot-pulse` on the
// claim, walking, cancel, attack and defend boards). A 20pt lime dot with an
// ink stroke over a 36pt lime halo that breathes on the ambient 2000 ms
// cadence. Mount it in a MapboxGL.MarkerView; it is display-only (taps fall
// through). Reduce Motion holds the halo at rest.

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors } from '../lib/theme';
import { PLAYER_DOT, PULSE_MS } from '../lib/mapPulse';
import { useReduceMotion } from './ui/shared';

// Room for the halo at its largest without clipping inside the marker view.
const BOX = Math.ceil(PLAYER_DOT.halo * 1.6);

export default function PlayerPulse({ testID }) {
  const reduceMotion = useReduceMotion();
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

  // At rest (and under Reduce Motion) the halo matches the Figma frame:
  // 36pt at 25%. Pulsing, it swells to 1.6× while fading out, then restarts.
  const haloStyle = reduceMotion
    ? { opacity: 0 } // the resting halo below already shows the Figma frame
    : {
        opacity: pulse.interpolate({
          inputRange: [0, 1],
          outputRange: [PLAYER_DOT.haloOpacity * 1.8, 0],
        }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
      };

  return (
    <View pointerEvents="none" style={styles.box} testID={testID}>
      <View style={[styles.halo, styles.haloRest]} />
      <Animated.View style={[styles.halo, haloStyle]} />
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    width: PLAYER_DOT.halo,
    height: PLAYER_DOT.halo,
    borderRadius: PLAYER_DOT.halo / 2,
    backgroundColor: colors.lime,
  },
  // A steady 25% halo stays under the pulse so the dot never loses its seat.
  haloRest: { opacity: PLAYER_DOT.haloOpacity },
  dot: {
    width: PLAYER_DOT.size,
    height: PLAYER_DOT.size,
    borderRadius: PLAYER_DOT.size / 2,
    backgroundColor: colors.lime,
    borderWidth: PLAYER_DOT.stroke,
    borderColor: colors.ink,
  },
});
