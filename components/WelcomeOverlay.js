// The FTUE welcome over the map (Dominia-Temp boards), rendered by
// OnboardingTutorialLifecycle inside its Modal:
//
//   FtueWelcome — "WELCOME, <NAME> · FTUE 1 OF 4" / "WALK IT TO OWN IT." with
//                 the city body copy, progress dashes top-left, a lime SKIP
//                 top-right and LET'S GO » at the bottom, over a fade to black.
//
// The separate "WELCOME TO DOMINIA" tap-to-continue card that followed it was
// removed (Figma 505:81 item 5): LET'S GO opens the core-loop cards.
//
// The bottom panel rises from below as it mounts (505:81 item 4). The city
// intro mounts a `preview` copy (no touches, no announcement) the moment NEXT
// starts its zoom, so the rise and the zoom run together; the map's real
// panel then mounts `risen` (already in place) and takes over seamlessly.

import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { SlantButton } from './ui';
import { useReduceMotion } from './ui/shared';
import { colors, fonts } from '../lib/theme';

const FTUE_STEPS = 4;

// The bottom panel's rise on mount.
const RISE_FROM = 360;
const RISE_MS = 650;

function ProgressDashes({ active = 0, total = FTUE_STEPS }) {
  return (
    <View style={styles.dashes} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dash, i === active && styles.dashActive]} />
      ))}
    </View>
  );
}

// Map stays visible at the top and fades to black behind the copy.
function BottomFade() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="ftueFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0.15" />
            <Stop offset="0.45" stopColor="#000000" stopOpacity="0.55" />
            <Stop offset="0.68" stopColor="#000000" stopOpacity="1" />
            <Stop offset="1" stopColor="#000000" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ftueFade)" />
      </Svg>
    </View>
  );
}

export function FtueWelcome({ name, city, onGo, onSkip, risen = false, preview = false }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const who = name || t('ftue.nameFallback', { defaultValue: 'Commander' });
  const where = city || t('ftue.cityFallback', { defaultValue: 'your city' });
  const eyebrow = t('ftue.eyebrow', { name: who, defaultValue: 'Welcome, {{name}} · FTUE 1 of 4' });
  const title = t('ftue.title', { defaultValue: 'Walk it\nto own it.' });
  const body = t('ftue.body', {
    city: where,
    defaultValue:
      'Every block of {{city}} is territory. Walk its distance within the time window and the block is yours — until someone walks it back.',
  });

  useEffect(() => {
    if (preview) return;
    AccessibilityInfo.announceForAccessibility?.(`${title.replace('\n', ' ')}. ${body}`);
  }, [title, body, preview]);

  const reduceMotion = useReduceMotion();
  const rise = useRef(new Animated.Value(reduceMotion || risen ? 0 : RISE_FROM)).current;
  useEffect(() => {
    if (reduceMotion || risen) {
      rise.setValue(0);
      return;
    }
    Animated.timing(rise, {
      toValue: 0,
      duration: RISE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, risen, rise]);

  return (
    <View
      style={styles.fill}
      accessibilityViewIsModal={!preview}
      pointerEvents={preview ? 'none' : 'auto'}
      importantForAccessibility={preview ? 'no-hide-descendants' : 'auto'}
    >
      <BottomFade />
      <View style={[styles.topRow, { paddingTop: insets.top + 16 }]}>
        <ProgressDashes active={0} />
        <Pressable accessibilityRole="button" onPress={onSkip} hitSlop={12} style={styles.skipTop}>
          <Text style={styles.skipTopText} maxFontSizeMultiplier={1.3}>
            {t('ftue.skip', { defaultValue: 'Skip' })}
          </Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.ftueBottom, { paddingBottom: insets.bottom + 24, transform: [{ translateY: rise }] }]}>
        <View style={styles.eyebrowRow}>
          <View style={styles.eyebrowBar} />
          <Text style={styles.eyebrow} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {eyebrow}
          </Text>
        </View>
        <Text style={styles.ftueTitle} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
          {title}
        </Text>
        <Text style={styles.ftueBody} maxFontSizeMultiplier={1.4}>
          {body}
        </Text>
        <SlantButton label={t('ftue.letsGo', { defaultValue: 'Let’s go' })} onPress={onGo} style={styles.go} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  dashes: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dash: { width: 6, height: 3, backgroundColor: colors.muted2, transform: [{ skewX: '-20deg' }] },
  dashActive: { width: 20, backgroundColor: colors.action },
  skipTop: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipTopText: {
    fontFamily: fonts.action,
    fontSize: 14,
    letterSpacing: 0.6,
    color: colors.lime,
    textTransform: 'uppercase',
  },
  ftueBottom: { paddingHorizontal: 20 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  eyebrowBar: { width: 14, height: 3, backgroundColor: colors.action },
  eyebrow: {
    flexShrink: 1,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.54,
    color: colors.muted2,
    textTransform: 'uppercase',
  },
  ftueTitle: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    color: colors.white,
    textTransform: 'uppercase',
  },
  ftueBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted2, marginTop: 16, maxWidth: 300 },
  go: { marginTop: 24 },
});
