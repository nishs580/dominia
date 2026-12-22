// Figma onboarding host (plan U10): runs the post-auth steps of
// lib/onboardingFlow — age → daily rewards → permissions → city
// intro (silent home pin, or set-your-base with home_bases on) — then marks
// the player onboarded and opens the map, where OnboardingTutorialLifecycle
// shows the FTUE welcome and the core-loop cards.
//
// Mounted by the 'Onboarding' route when legacy_tabs is off (App.js
// OnboardingRoute); with it on, today's OnboardingScreen mounts unchanged.
// The permissions step (main's "Two things we need") asks for location, the
// step counter and Health Connect / Apple Health steps; none of them block.
// ActiveClaimScreen still asks again before a claim if steps were refused.

import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { useTranslation } from 'react-i18next';
import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import {
  SdkAvailabilityStatus,
  getSdkStatus,
  initialize as initializeHealth,
  requestPermission as requestHealthPermission,
} from '../lib/health';
import { ACTIVITY_READ_PERMS } from '../lib/healthConnect';
import AgeScreen from './AgeScreen';
import AgeBlockedScreen from './AgeBlockedScreen';
import CityIntroScreen from './CityIntroScreen';
import PermissionsScreen from './PermissionsScreen';
import { DailyRewardView } from './DailyRewardScreen';
import { getDailyReward, claimDailyReward, isAlreadyClaimed } from '../lib/dailyRewardApi';
import { logEvent, setAnalyticsUser } from '../lib/analytics';
import { getFlag } from '../lib/flags';
import { setHomePin } from '../lib/homePinApi';
import { saveHomePin as saveHomePinToDevice } from '../lib/homePinCache';
import { getMe, patchMe, setAgeBand } from '../lib/meApi';
import { markFired } from '../lib/walkthroughFlags';
import {
  STEPS,
  TUTORIAL_PENDING_FLAG,
  fallbackCentreForLocale,
  initialState,
  onboardingReducer,
} from '../lib/onboardingFlow';
import { logDebug } from '../lib/debug';
import { colors, fonts } from '../lib/theme';

const LOCATION_FIX_TIMEOUT_MS = 10000;

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

async function currentCoords() {
  try {
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      LOCATION_FIX_TIMEOUT_MS,
    );
    const c = pos?.coords ?? (await Location.getLastKnownPositionAsync().catch(() => null))?.coords;
    if (c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)) {
      return { lat: c.latitude, lng: c.longitude };
    }
  } catch (err) {
    console.log('[figmaOnboarding] location fix unavailable', err?.message ?? err);
  }
  return null;
}

// Health Connect (Android) / Apple Health (iOS) read access in one sheet: the
// same set the Activity screen asks for, so it doesn't prompt again. Skipped
// when the health app isn't available (e.g. Health Connect not installed);
// never throws.
async function requestHealthSteps() {
  try {
    const status = await getSdkStatus();
    if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) return;
    await initializeHealth();
    await requestHealthPermission(ACTIVITY_READ_PERMS);
  } catch (err) {
    console.log('[figmaOnboarding] health permission request failed', err?.message ?? err);
  }
}

export default function FigmaOnboardingScreen({ navigation, route }) {
  const { t, i18n } = useTranslation();
  const { userId, getToken, signOut } = useAuth();
  // Clerk's getToken is not referentially stable: keep it out of effect deps.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const stableGetToken = useCallback((...args) => getTokenRef.current(...args), []);
  const [state, dispatch] = useReducer(
    onboardingReducer,
    undefined,
    () => initialState({ entry: STEPS.AGE, homeBases: getFlag('home_bases') }),
  );

  // Daily reward shown during onboarding: { status, reward }.
  const [reward, setReward] = useState({ status: 'loading', reward: null });
  const [rewardNonce, setRewardNonce] = useState(0);
  const ranSeq = useRef(0);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
  }, []);

  const safeDispatch = useCallback((ev) => {
    if (mounted.current) dispatch(ev);
  }, []);

  // Load today's reward when the step opens. Not deployed yet (404) or
  // nothing available skips the step; any other failure offers retry / skip.
  useEffect(() => {
    if (state.step !== STEPS.DAILY_REWARD) return undefined;
    let cancelled = false;
    setReward({ status: 'loading', reward: null });
    getDailyReward({ clerkGetToken: stableGetToken }).then((res) => {
      if (cancelled) return;
      if (res.ok && res.data.available) {
        setReward({ status: 'ready', reward: res.data });
      } else if ((res.ok && !res.data.available) || res.status === 404) {
        safeDispatch({ type: 'REWARD_UNAVAILABLE' });
      } else {
        setReward({ status: 'error', reward: null });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [state.step, rewardNonce, stableGetToken, safeDispatch]);

  // Hold the collect moment (biscuits pop, Gold counts up), then move on.
  useEffect(() => {
    if (state.step !== STEPS.DAILY_REWARD || state.rewardStatus !== 'claimed') return undefined;
    const timer = setTimeout(() => safeDispatch({ type: 'REWARD_DONE' }), REWARD_HOLD_MS);
    return () => clearTimeout(timer);
  }, [state.step, state.rewardStatus, safeDispatch]);

  // Age's ← goes back to choose-name (Updated UX A5), which is its own route.
  useEffect(() => {
    if (state.step === STEPS.USERNAME) navigation.replace('Username', { playerId: route?.params?.playerId, editing: true });
  }, [state.step, navigation, route]);

  // Run the effects of the latest transition exactly once.
  useEffect(() => {
    if (state.seq === ranSeq.current) return;
    ranSeq.current = state.seq;
    for (const fx of state.effects) {
      switch (fx.type) {
        case 'patchAge':
          // Never blocks onboarding; the band is re-askable later if lost.
          setAgeBand({ clerkGetToken: stableGetToken, ageBand: fx.ageBand }).then((res) => {
            if (!res.ok) console.log('[figmaOnboarding] age band not saved', res.status);
          });
          break;

        case 'requestPermissions':
          // main's order, one system dialog at a time: location, step
          // counter, then Health Connect / Apple Health. Nothing here blocks:
          // a refusal or a missing health app just moves on (the first
          // challenge asks again). The location result goes last so the city
          // intro never appears under a pending dialog.
          (async () => {
            const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
            const granted = Boolean(perm?.granted);
            const coords = granted ? await currentCoords() : null;
            await Pedometer.requestPermissionsAsync().catch(() => null);
            await requestHealthSteps();
            safeDispatch({
              type: 'LOCATION_RESULT',
              granted,
              coords,
              fallback: fallbackCentreForLocale(i18n.language),
            });
          })();
          break;

        case 'saveHomePin':
          setHomePin({ clerkGetToken: stableGetToken, lat: fx.lat, lng: fx.lng }).then((res) => {
            if (!res.ok) {
              console.log('[figmaOnboarding] home pin save failed', res.status, res.error);
              safeDispatch({ type: 'PIN_SAVE_FAILED' });
              return;
            }
            saveHomePinToDevice(userId, fx.lng, fx.lat);
            safeDispatch({ type: 'PIN_SAVED', homeCity: res.data?.home_city ?? null });
          });
          break;

        case 'claimReward':
          // Sent on tap: the collect moment plays on the claim's answer.
          // Already-claimed (409) counts as collected.
          claimDailyReward({ clerkGetToken: stableGetToken }).then((res) => {
            if (res.ok || isAlreadyClaimed(res)) {
              // The Gold lands on the Daily Rewards screen itself; the city
              // map no longer repeats it (Figma 505:81 item 4).
              const amount = res.ok ? res.data.gold_awarded : reward.reward?.amount ?? null;
              safeDispatch({ type: 'REWARD_CLAIMED', amount });
            } else {
              console.log('[figmaOnboarding] daily reward claim failed', res.status, res.code);
              safeDispatch({ type: 'REWARD_CLAIM_FAILED' });
            }
          });
          break;

        case 'finishOnboarding':
          patchMe({ clerkGetToken: stableGetToken, fields: { has_onboarded: true } }).then(async (res) => {
            if (!res.ok) {
              console.log('[figmaOnboarding] finish failed', res.status);
              safeDispatch({ type: 'FINISH_FAILED' });
              return;
            }
            // As in OnboardingScreen: a new player reaches the map without
            // passing AuthGate, so tag Analytics here (opaque Clerk id only).
            setAnalyticsUser(userId);
            logEvent('onboarding_complete');
            logDebug(stableGetToken, 'onboarding_completed', { flow: 'figma' });
            await markFired(userId, TUTORIAL_PENDING_FLAG);
            safeDispatch({ type: 'FINISHED' });
            navigation.replace('MainTabs');
          });
          break;

        default:
          break;
      }
    }
  }, [state.seq, state.effects, stableGetToken, userId, i18n.language, navigation, safeDispatch, t, reward.reward]);

  // The city intro previews the map's "WELCOME, <NAME>" panel during its NEXT
  // zoom (Figma 505:81 item 4), so fetch the name while the player reads it.
  const [playerName, setPlayerName] = useState(null);
  const atCityIntro = state.step === STEPS.CITY_INTRO;
  useEffect(() => {
    if (!atCityIntro || playerName) return undefined;
    let cancelled = false;
    getMe({ clerkGetToken: stableGetToken }).then((res) => {
      if (!cancelled && res.ok) setPlayerName(res.data?.player?.username ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [atCityIntro, playerName, stableGetToken]);

  switch (state.step) {
    case STEPS.AGE:
      return (
        <AgeScreen
          onNext={(age) => dispatch({ type: 'AGE_SUBMITTED', age })}
          onBack={() => dispatch({ type: 'BACK' })}
        />
      );

    case STEPS.AGE_BLOCKED:
      return (
        <AgeBlockedScreen
          onBack={() => dispatch({ type: 'AGE_BACK' })}
          onSignOut={async () => {
            try {
              await signOut();
            } finally {
              navigation.replace('AuthGate');
            }
          }}
        />
      );

    case STEPS.DAILY_REWARD:
      return (
        <DailyRewardView
          status={rewardViewStatus(reward.status, state.rewardStatus)}
          reward={reward.reward}
          claimedAmount={state.rewardAmount}
          onCollect={() => dispatch({ type: 'REWARD_COLLECT' })}
          onRetry={() =>
            state.rewardStatus === 'failed' ? dispatch({ type: 'REWARD_COLLECT' }) : setRewardNonce((n) => n + 1)
          }
          onSkip={() => dispatch({ type: 'REWARD_SKIP' })}
        />
      );

    case STEPS.SET_BASE:
    case STEPS.CITY_INTRO:
    case STEPS.FINISHING:
      return (
        <CityIntroScreen
          mode={state.step === STEPS.SET_BASE ? 'setBase' : 'cityIntro'}
          pin={state.pin}
          pinStatus={state.pinStatus}
          homeCity={state.homeCity}
          playerName={playerName}
          usedFallback={state.usedFallback}
          finishing={state.step === STEPS.FINISHING}
          finishError={state.finishError}
          suggestedCentre={state.suggestedCentre}
          onConfirmBase={(coords) => dispatch({ type: 'BASE_CONFIRMED', coords })}
          onRetryPin={() => dispatch({ type: 'PIN_RETRY' })}
          onNext={() => dispatch({ type: 'CITY_NEXT' })}
        />
      );

    case STEPS.USERNAME:
    case STEPS.FTUE:
    case STEPS.TUTORIAL:
    case STEPS.DONE:
      // Finished (the map is replacing this screen) or back to choose-name.
      return <View style={styles.blank} />;

    case STEPS.PERMISSIONS:
      return <PermissionsScreen requesting={state.requesting} onGrant={() => dispatch({ type: 'PERMISSIONS_GRANT' })} />;

    case STEPS.LOCATION:
    default:
      return (
        <View style={styles.waiting}>
          <ActivityIndicator color={colors.bone} />
          <Text style={styles.waitingText}>{t('cityIntro.locating', { defaultValue: 'Locating…' })}</Text>
        </View>
      );
  }
}

// How long the collected Gold stays on screen before permissions.
const REWARD_HOLD_MS = 1600;

// The GET's state until the player taps; the claim's state after.
function rewardViewStatus(loadStatus, claimStatus) {
  if (claimStatus === 'claiming') return 'claiming';
  if (claimStatus === 'claimed') return 'claimed';
  if (claimStatus === 'failed') return 'claimFailed';
  return loadStatus;
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.ink },
  waiting: { flex: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', gap: 12 },
  waitingText: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.slate2,
    textTransform: 'uppercase',
  },
});
