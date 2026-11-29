// Daily Rewards (Dominia-Temp 60:64): the DAILY REWARDS title, the
// gold-biscuit art on a blue glow, "Day n: amount" and a lime TAP TO COLLECT,
// over the tilted tile-grid backdrop. Positions follow the 440×956 frame as
// fractions of the screen; tapping anywhere collects. Day and amount come from lib/dailyReward (GET ladder → economy
// daily_reward_ladder → flat daily_reward_gold).
//
// Two uses:
//   - DailyRewardView: a step inside FigmaOnboardingScreen. Collect claims at
//     once (lib/onboardingFlow); the collect moment plays on the answer.
//   - default export: the 'DailyReward' route, a modal over the map that
//     AuthGate opens for a returning player whose reward for today is
//     unclaimed — only with flag daily_reward_onboarding_only off (default on:
//     Daily Rewards is onboarding-only). Collect claims at once.
// Failures show retry / skip and never block the player.
//
// Collect moment (Figma #refinement): on `claimed` the biscuits pop and the
// glow flares, and a lime "+N GOLD" counts up from 0. Reduce Motion shows
// the final amount without movement.

import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop, SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@clerk/clerk-expo';
import { claimDailyReward, isAlreadyClaimed } from '../lib/dailyRewardApi';
import { dailyRewardView } from '../lib/dailyReward';
import { getEconomy } from '../lib/flags';
import { colors, fonts } from '../lib/theme';
import { useReduceMotion } from '../components/ui/shared';
import { DAILY_REWARD_BACKDROP_XML } from '../assets/figma/dailyRewardBackdrop';

const CLOSE_AFTER_CLAIM_MS = 1200;

const BISCUITS = require('../assets/figma/gold-biscuits.png');

// Figma 60:64 geometry, as fractions of the 440×956 frame.
const FRAME_W = 440;
const GLOW_W = 302 / FRAME_W; // coinglow box
const ART_W = 200 / FRAME_W; // gold biscuits
const TOP = { title: '28.29%', glow: '30.54%', day: '59.26%', gained: '64.6%', cta: '70.55%' };

// Soft Dominia-blue glow behind the biscuits.
function Glow({ size }) {
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="dailyRewardGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.action} stopOpacity="0.75" />
          <Stop offset="0.55" stopColor={colors.action} stopOpacity="0.25" />
          <Stop offset="1" stopColor={colors.action} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#dailyRewardGlow)" />
    </Svg>
  );
}

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'|'claiming'|'claimed'|'claimFailed'} props.status
 * @param {{day:number, amount:number, ladder?:number[]|null}|null} props.reward
 * @param {number|null} [props.claimedAmount]
 * @param {string} [props.background] ignored; kept for callers (the board is plain black)
 */
// eslint-disable-next-line no-unused-vars
export function DailyRewardView({ status, reward, claimedAmount = null, onCollect, onRetry, onSkip, background }) {
  const { t } = useTranslation();
  const view = dailyRewardView({ reward, economy: getEconomy() });
  const { day, amount } = view;

  useEffect(() => {
    if (status === 'claimed') {
      AccessibilityInfo.announceForAccessibility?.(
        t('dailyReward.collected', { amount: claimedAmount ?? amount, defaultValue: '+{{amount}} Gold collected' }),
      );
    }
  }, [status, claimedAmount, amount, t]);

  const reduceMotion = useReduceMotion();
  const pop = useRef(new Animated.Value(0)).current;
  const count = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  const collectedAmount = claimedAmount ?? amount;

  useEffect(() => {
    if (status !== 'claimed') {
      pop.setValue(0);
      count.setValue(0);
      setShown(0);
      return undefined;
    }
    if (reduceMotion) {
      pop.setValue(1);
      setShown(collectedAmount);
      return undefined;
    }
    const id = count.addListener(({ value }) => setShown(Math.round(value)));
    Animated.parallel([
      Animated.timing(pop, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(3)), useNativeDriver: true }),
      Animated.timing(count, {
        toValue: collectedAmount,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
    return () => count.removeListener(id);
  }, [status, collectedAmount, reduceMotion, pop, count]);

  // The back-ease overshoots to ~1.15 before settling at 1.08; the second
  // glow flares in behind it.
  const artScale = pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const flare = pop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] });

  const canCollect = status === 'ready' || status === 'claimFailed';
  const ctaLabel =
    status === 'claiming'
      ? t('dailyReward.collecting', { defaultValue: 'Collecting…' })
      : status === 'claimFailed'
        ? t('dailyReward.tryAgain', { defaultValue: 'Try again' })
        : t('dailyReward.tapToCollect', { defaultValue: 'Tap to Collect' });

  const { width } = useWindowDimensions();
  const glow = Math.round(width * GLOW_W);
  const art = Math.round(width * ART_W);

  return (
    <Pressable
      style={styles.screen}
      onPress={canCollect ? onCollect : undefined}
      disabled={!canCollect}
      accessible={false}
      testID="daily-reward-screen"
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <SvgXml xml={DAILY_REWARD_BACKDROP_XML} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
      </View>

      <View
        style={[styles.art, { top: TOP.glow, width: glow, height: glow, marginLeft: -glow / 2 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        pointerEvents="none"
      >
        <Glow size={glow} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: flare, transform: [{ scale: artScale }] }]}>
          <Glow size={glow} />
        </Animated.View>
        <Animated.Image
          source={BISCUITS}
          style={{ width: art, height: art, transform: [{ scale: artScale }] }}
          resizeMode="contain"
        />
      </View>

      <Text
        style={[styles.title, styles.band, { top: TOP.title }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {t('dailyReward.title', { defaultValue: 'DAILY REWARDS' })}
      </Text>

      {status === 'loading' ? (
        <ActivityIndicator color={colors.white} style={[styles.band, { top: TOP.day }]} />
      ) : status === 'error' ? (
        <View style={[styles.band, styles.errorBox, { top: TOP.day }]}>
          <Text style={styles.errorText}>
            {t('dailyReward.loadFailed', { defaultValue: "Couldn't load today's reward." })}
          </Text>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" onPress={onRetry} style={styles.textButton} hitSlop={8}>
              <Text style={styles.textButtonLabel}>{t('common.retry')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onSkip} style={styles.textButton} hitSlop={8}>
              <Text style={styles.textButtonLabel}>{t('dailyReward.skip', { defaultValue: 'Skip' })}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <Text style={[styles.dayAmount, styles.band, { top: TOP.day }]} maxFontSizeMultiplier={1.3}>
            {t('dailyReward.dayAmount', { day, amount, defaultValue: 'Day {{day}}: {{amount}}' })}
          </Text>
          {status === 'claimed' ? (
            <Text style={[styles.gained, styles.band, { top: TOP.gained }]} maxFontSizeMultiplier={1.3} testID="daily-reward-gained">
              {t('dailyReward.gained', { amount: shown, defaultValue: '+{{amount}} GOLD' })}
            </Text>
          ) : null}
          {status === 'claimFailed' ? (
            <Text style={[styles.failedText, styles.band, { top: TOP.gained }]}>
              {t('dailyReward.claimFailed', { defaultValue: "Couldn't collect your Gold." })}
            </Text>
          ) : null}
          {status === 'claimed' ? null : (
            <View style={[styles.band, styles.ctaBand, { top: TOP.cta }]}>
              <Pressable
                accessibilityRole="button"
                testID="daily-reward-collect"
                accessibilityLabel={t('dailyReward.collectA11y', {
                  day,
                  amount,
                  defaultValue: 'Day {{day}}: {{amount}} Gold. Tap to collect',
                })}
                accessibilityState={{ disabled: !canCollect, busy: status === 'claiming' }}
                disabled={!canCollect}
                onPress={onCollect}
                hitSlop={12}
                style={({ pressed }) => [styles.collect, pressed && canCollect && styles.collectPressed]}
              >
                <Text style={[styles.collectText, !canCollect && styles.collectDim]} maxFontSizeMultiplier={1.3}>
                  {ctaLabel}
                </Text>
              </Pressable>
              {status === 'claimFailed' ? (
                <Pressable accessibilityRole="button" onPress={onSkip} style={styles.textButton} hitSlop={8}>
                  <Text style={styles.textButtonLabel}>{t('dailyReward.skip', { defaultValue: 'Skip' })}</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

// Route: returning player, opened by AuthGate with { reward } when today's
// reward is unclaimed. Claims immediately on tap.
export default function DailyRewardScreen({ navigation, route }) {
  const { getToken } = useAuth();
  const [status, setStatus] = useState('ready');
  const [claimedAmount, setClaimedAmount] = useState(null);
  const closeTimer = useRef(null);
  const reward = route?.params?.reward ?? null;

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const close = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MainTabs');
  };

  const collect = async () => {
    if (status !== 'ready' && status !== 'claimFailed') return;
    setStatus('claiming');
    const res = await claimDailyReward({ clerkGetToken: getToken });
    if (res.ok || isAlreadyClaimed(res)) {
      setClaimedAmount(res.ok ? res.data.gold_awarded : null);
      setStatus('claimed');
      closeTimer.current = setTimeout(close, CLOSE_AFTER_CLAIM_MS);
      return;
    }
    setStatus('claimFailed');
  };

  return (
    <DailyRewardView
      status={status}
      reward={reward}
      claimedAmount={claimedAmount}
      background="scrim"
      onCollect={collect}
      onRetry={() => setStatus('ready')}
      onSkip={close}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000', overflow: 'hidden' },
  // A full-width row whose top is a fraction of the screen (Figma frame %).
  band: { position: 'absolute', left: 24, right: 24, textAlign: 'center' },
  art: { position: 'absolute', left: '50%', alignItems: 'center', justifyContent: 'center' },
  title: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 44,
    color: colors.white,
    textTransform: 'uppercase',
  },
  dayAmount: { fontFamily: fonts.mono, fontSize: 30, lineHeight: 38, letterSpacing: -0.3, color: colors.white },
  ctaBand: { alignItems: 'center' },
  collect: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, marginTop: -14 },
  collectPressed: { opacity: 0.7 },
  collectText: {
    fontFamily: fonts.action,
    fontSize: 16,
    letterSpacing: 0.64,
    color: colors.lime,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  collectDim: { opacity: 0.6 },
  gained: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    color: colors.lime,
    fontVariant: ['tabular-nums'],
  },
  failedText: { fontFamily: fonts.body, fontSize: 13, color: colors.white },
  errorBox: { alignItems: 'center' },
  errorText: { fontFamily: fonts.body, fontSize: 13, color: colors.white, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 24, marginTop: 16 },
  textButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  textButtonLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1.6,
    color: colors.white,
    textTransform: 'uppercase',
    textDecorationLine: 'underline',
  },
});
