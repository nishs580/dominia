import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '@clerk/clerk-expo';
import { useTranslation } from 'react-i18next';
import {
  secureClaim,
  completeErrorShowsRetry,
  claimCompleteErrorMessage,
} from '../lib/claimCompletion';
import * as claimWalkSamples from '../lib/claimWalkSamples';
import { fetchFirstClaimObjective } from '../lib/firstClaimApi';
import { markFired } from '../lib/walkthroughFlags';
import { maybeExplainResources } from '../lib/resourceIntro';
import { claimHaptic } from '../lib/haptics';
import { levelUpMilestone } from '../lib/milestones';
import { territorySvgPath } from '../lib/territoryShape';
import { isClaimWin } from '../lib/storeReview';
import { useWinReview } from '../lib/useWinReview';
import { shareTerritory } from '../lib/shareTerritory';
import CountUpText from '../components/CountUpText';
import MilestoneTakeover from '../components/MilestoneTakeover';
import TerritorySilhouette from '../components/TerritorySilhouette';
import { colors } from '../lib/theme';

const INK = colors.ink;
const INK2 = colors.ink2;
const BONE = colors.bone;
const SLATE2 = colors.slate2;
const CLAIM = colors.claim;
const CLAIM_BUTTON = colors.claimButton; // AA-safe button fill under Bone text
const HAIRLINE_STRONG = colors.hairlineStrong;

// Set to true to show buttons that open ContestResultScreen with canned
// payloads, for iterating on that screen without walking a real contest.
const DEV_SHOW_CONTEST_TEST_BUTTONS = false;

function formatMeters(m) {
  const v = Math.max(0, Math.round(Number(m) || 0));
  return `${v}m`;
}

// Completion (flush, auto-retry on walk_not_verified, producer release) and
// its error copy live in lib/claimCompletion.js, shared with ActiveClaim's
// "Securing the claim…" state (claim_celebration off).

export default function ClaimSuccessScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { userId, getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  useEffect(() => { getTokenRef.current = getToken; }, [getToken]);
  const [isFirstClaim, setIsFirstClaim] = useState(false);

  const {
    territoryName = t('common.territoryFallback'),
    perimeterDistance = 0,
    territoryId,
    territoryGeojson = null,
    playerId,
    goldPaid = 0,
    freeClaim = false,
    walkedM = null,
  } = route?.params ?? {};

  const fade = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0.96)).current;
  const [envelope, setEnvelope] = useState(null);
  const [completeError, setCompleteError] = useState(null);
  const [isRetrying, setIsRetrying] = useState(false);
  // Server-confirmed distance so far, from a walk_not_verified response —
  // shown during the securing beat so the wait reads as progress, not a hang.
  const [verifyProgress, setVerifyProgress] = useState(null);
  const [milestones, setMilestones] = useState([]);
  const hasSilhouette = useMemo(() => territorySvgPath(territoryGeojson) != null, [territoryGeojson]);

  // The screen opens in a neutral "securing" beat; the ceremony (haptic,
  // claim-red silhouette, "is yours") waits for the server to actually award
  // the territory, so a win can never be felt and then revoked.
  const phase = completeError ? 'error' : envelope ? 'confirmed' : 'securing';

  // Android back returns to the finished claim screen, not to the map.
  const winReview = useWinReview(
    phase === 'confirmed' && isClaimWin(envelope),
    ['MainTabs', 'ActiveClaim'],
  );

  // Territory claim success: single firm haptic (brand: three moments only) —
  // fired only once the claim is confirmed server-side.
  useEffect(() => {
    if (phase === 'confirmed') claimHaptic();
  }, [phase]);

  // The securing wait must read as working, not stalled: the brand's ambient
  // 2000ms pulse on the securing block, cut to static under reduce-motion.
  const securingPulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (phase !== 'securing') return undefined;
    let loop = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled || reduced) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(securingPulse, {
            toValue: 0.4,
            duration: 2000,
            easing: Easing.bezier(0.2, 0, 0, 1),
            useNativeDriver: true,
          }),
          Animated.timing(securingPulse, {
            toValue: 1,
            duration: 2000,
            easing: Easing.bezier(0.2, 0, 0, 1),
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      if (loop) loop.stop();
      securingPulse.setValue(1);
    };
  }, [phase, securingPulse]);

  useEffect(() => {
    if (!territoryId || !playerId) return;
    let cancelled = false;
    (async () => {
      const result = await secureClaim({
        clerkGetToken: () => getTokenRef.current(),
        territoryId,
        isCancelled: () => cancelled,
        onVerifyProgress: setVerifyProgress,
      });
      if (cancelled) return;
      if (result.ok) {
        setEnvelope(result.data);
        if (result.data?.already_completed === false) {
          if (result.data?.leveled_up === true && result.data?.level_after) {
            setMilestones((q) => [...q, levelUpMilestone(t, result.data.level_after)]);
          }
          // First-earn education: gold + XP land on every claim; one lesson max.
          maybeExplainResources(userId, {
            xp: result.data?.xp_awarded,
            gold: result.data?.resources_awarded?.gold,
          });
          // held_count === 1 right after completion means this was the first
          // claim ever — switch the screen to its first-claim variant.
          const objective = await fetchFirstClaimObjective({
            clerkGetToken: () => getTokenRef.current(),
          });
          if (!cancelled && objective.ok && objective.data?.held_count === 1) {
            setIsFirstClaim(true);
            // The first-claim copy already teaches Influence — flag it so the
            // earn-moment toast never repeats the lesson (shared fires-once).
            markFired(userId, 'resource:influence');
          }
        }
      } else {
        setCompleteError({ code: result.code, context: result.context, status: result.status });
      }
    })();
    return () => { cancelled = true; };
  }, [territoryId, playerId, userId]);

  const handleRetry = async () => {
    setCompleteError(null);
    setEnvelope(null);
    setIsRetrying(true);
    try {
      const result = await secureClaim({
        clerkGetToken: () => getTokenRef.current(),
        territoryId,
        maxVerifyRetries: 0,
      });
      if (result.ok) {
        setEnvelope(result.data);
      } else {
        setCompleteError({ code: result.code, context: result.context, status: result.status });
      }
    } finally {
      setIsRetrying(false);
    }
  };

  useEffect(() => {
    // 280ms — sanctioned UI-transition duration, cubic-bezier(0.2,0,0,1).
    // Re-runs on each phase change (securing → confirmed / error) so the
    // ceremony gets its own entrance rather than inheriting the securing one.
    fade.setValue(0);
    pop.setValue(0.96);
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 280,
        easing: Easing.bezier(0.2, 0, 0, 1),
        useNativeDriver: true,
      }),
      Animated.timing(pop, {
        toValue: 1,
        duration: 280,
        easing: Easing.bezier(0.2, 0, 0, 1),
        useNativeDriver: true,
      }),
    ]).start();
  }, [phase, fade, pop]);

  const animatedStyle = useMemo(
    () => ({
      opacity: fade,
      transform: [{ scale: pop }],
    }),
    [fade, pop],
  );

  const showRewardBeats = envelope != null && envelope.already_completed === false;

  // Back to the board: a fresh completed claim with geometry plays the map
  // capture celebration (camera flight + claim-red flood) on arrival.
  const goToMap = () => {
    // Whatever way the player leaves, the walk is over — release the producer.
    claimWalkSamples.stop();
    if (!completeError && envelope?.already_completed === false && territoryGeojson) {
      const toMap = ['MainTabs', {
        screen: 'Map',
        params: { celebration: { geojson: territoryGeojson, mode: 'captured' } },
      }];
      winReview.exitingTo(toMap);
      navigation.navigate(...toMap);
    } else {
      navigation.navigate('MainTabs');
    }
  };

  const completeErrorMessage = claimCompleteErrorMessage(t, completeError, { freeClaim, goldPaid });

  const completeErrorRetry = completeError && completeErrorShowsRetry(completeError.code);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: INK }}
      contentContainerStyle={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ flex: 1 }} />

      {phase === 'securing' ? (
        <Animated.View style={[styles.center, animatedStyle]}>
          <Animated.View style={{ opacity: securingPulse, alignItems: 'center' }}>
            {hasSilhouette ? (
              <View style={styles.silhouetteWrap}>
                <TerritorySilhouette geojson={territoryGeojson} size={120} color={SLATE2} variant="fill" />
              </View>
            ) : null}
            <Text style={styles.territory} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65}>{territoryName}</Text>
            <Text style={styles.securingLabel}>{t('claimSuccess.securing')}</Text>
            {verifyProgress?.walkedM != null && verifyProgress?.requiredM != null ? (
              <Text style={styles.securingProgress}>
                {t('claimSuccess.securingProgress', {
                  walked: Math.min(verifyProgress.walkedM, verifyProgress.requiredM),
                  required: verifyProgress.requiredM,
                })}
              </Text>
            ) : null}
          </Animated.View>
        </Animated.View>
      ) : completeError ? (
        <Animated.View style={[styles.center, animatedStyle]}>
          <Text style={styles.errorMessage}>{completeErrorMessage}</Text>
          {completeErrorRetry ? (
            <Pressable
              accessibilityRole="button"
              disabled={isRetrying}
              onPress={handleRetry}
              style={({ pressed }) => [
                styles.retryBtn,
                pressed && { opacity: 0.9 },
                isRetrying && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.retryBtnText}>{isRetrying ? t('claimSuccess.retrying') : t('common.retry')}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : (
        <Animated.View style={[styles.center, animatedStyle]}>
          {hasSilhouette ? (
            <View style={styles.silhouetteWrap}>
              <TerritorySilhouette geojson={territoryGeojson} size={120} color={CLAIM} variant="fill" />
            </View>
          ) : (
            <View style={styles.iconSquare} />
          )}

          {isFirstClaim ? (
            <Text style={styles.firstClaimKicker}>{t('firstClaim.successKicker')}</Text>
          ) : null}
          <Text style={styles.territory} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65}>{territoryName}</Text>
          <Text style={styles.territoryCaption}>{t('claimSuccess.isYours')}</Text>
          {showRewardBeats ? (
            <View style={styles.rewardRow}>
              <View style={styles.rewardCell}>
                <CountUpText
                  value={envelope.xp_awarded}
                  prefix="+"
                  countOnMount
                  style={styles.rewardValue}
                  maxFontSizeMultiplier={1.2}
                />
                <Text style={styles.rewardLabel}>{t('claimSuccess.siegeXpLabel')}</Text>
              </View>
              <View style={styles.rewardCell}>
                <CountUpText
                  value={envelope.resources_awarded.gold}
                  prefix="+"
                  countOnMount
                  style={styles.rewardValue}
                  maxFontSizeMultiplier={1.2}
                />
                <Text style={styles.rewardLabel}>{t('claimSuccess.goldLabel')}</Text>
              </View>
            </View>
          ) : null}
          <Text style={styles.message}>
            {isFirstClaim ? t('firstClaim.successBody') : t('claimSuccess.defendIt')}
          </Text>

          <View style={styles.cardsRow}>
            {walkedM != null ? (
              // The number that honours the effort: the distance actually walked.
              <View style={styles.card}>
                <Text style={styles.cardLabel}>{t('claimSuccess.walkedLabel')}</Text>
                <Text style={styles.cardValue}>{formatMeters(walkedM)}</Text>
              </View>
            ) : null}
            <View style={styles.card}>
              <Text style={styles.cardLabel}>{t('claimSuccess.perimeterLabel')}</Text>
              <Text style={styles.cardValue}>{formatMeters(perimeterDistance)}</Text>
            </View>
            {walkedM == null ? (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>{t('claimSuccess.statusLabel')}</Text>
                <Text style={styles.cardValue}>{t('claimSuccess.owned')}</Text>
              </View>
            ) : null}
          </View>
        </Animated.View>
      )}

      <View style={{ flex: 1 }} />

      {DEV_SHOW_CONTEST_TEST_BUTTONS && (
      <View style={styles.testSection}>
        <Text style={styles.testTitle}>Test contest result</Text>
        <View style={styles.testButtonsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('ContestResultScreen', {
                outcome: 'attacker_won',
                role: 'attacker',
                territoryName: 'Test Territory',
                territoryId: 'test-id',
                playerId: 'test-player',
                opponentName: 'Test Opponent',
                attackerAlliance: null,
                myDistance: 1000,
                opponentDistance: 0,
                resourcesAwarded: { iron: 15, stone: 0, gold: 25, morale: 8 },
                xpGained: 300,
                balances: {
                  iron_after: 100,
                  stone_after: 50,
                  gold_after: 200,
                  morale_after: 50,
                  xp_after: 1500,
                  level_after: 5,
                },
                leveledUp: false,
                firstContestWin: false,
              })
            }
            style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.testBtnText}>attack_won</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('ContestResultScreen', {
                outcome: 'defender_won',
                role: 'attacker',
                territoryName: 'Test Territory',
                territoryId: 'test-id',
                playerId: 'test-player',
                opponentName: 'Test Opponent',
                attackerAlliance: null,
                myDistance: 890,
                opponentDistance: 1240,
                resourcesAwarded: { iron: 0, stone: 0, gold: 0, morale: 0 },
                xpGained: 0,
                balances: {
                  iron_after: 100,
                  stone_after: 50,
                  gold_after: 200,
                  morale_after: 50,
                  xp_after: 1500,
                  level_after: 5,
                },
                leveledUp: false,
                firstContestWin: false,
              })
            }
            style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.testBtnText}>attack_lost</Text>
          </Pressable>
        </View>

        <View style={styles.testButtonsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('ContestResultScreen', {
                outcome: 'defender_won',
                role: 'defender',
                territoryName: 'Test Territory',
                territoryId: 'test-id',
                playerId: 'test-player',
                opponentName: 'Test Opponent',
                attackerAlliance: null,
                myDistance: 1240,
                opponentDistance: 890,
                resourcesAwarded: { iron: 0, stone: 20, gold: 15, morale: 8 },
                xpGained: 200,
                balances: {
                  iron_after: 100,
                  stone_after: 50,
                  gold_after: 200,
                  morale_after: 50,
                  xp_after: 1500,
                  level_after: 5,
                },
                leveledUp: false,
                firstContestWin: false,
              })
            }
            style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.testBtnText}>defend_won</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('ContestResultScreen', {
                outcome: 'attacker_won',
                role: 'defender',
                territoryName: 'Test Territory',
                territoryId: 'test-id',
                playerId: 'test-player',
                opponentName: 'Test Opponent',
                attackerAlliance: null,
                myDistance: 890,
                opponentDistance: 1240,
                resourcesAwarded: { iron: 0, stone: 0, gold: 0, morale: 0 },
                xpGained: 0,
                balances: {
                  iron_after: 100,
                  stone_after: 50,
                  gold_after: 200,
                  morale_after: 50,
                  xp_after: 1500,
                  level_after: 5,
                },
                leveledUp: false,
                firstContestWin: false,
              })
            }
            style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.testBtnText}>defend_lost</Text>
          </Pressable>
        </View>
      </View>
      )}

      {phase === 'confirmed' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => shareTerritory({ t, territoryName })}
          style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.ctaText}>{t('shareTerritory.button')}</Text>
        </Pressable>
      ) : null}

      {phase === 'securing' ? null : isFirstClaim && !completeError ? (
        // Expansion nudge (spec step 9): claims 2 and 3 stay optional.
        <View style={styles.nudgeCard}>
          <Text style={styles.nudgeTitle}>{t('firstClaim.nudgeTitle')}</Text>
          <View style={styles.nudgeButtonsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={goToMap}
              style={({ pressed }) => [styles.nudgePrimary, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.ctaText}>{t('firstClaim.claimAnother')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={goToMap}
              style={({ pressed }) => [styles.nudgeSecondary, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.nudgeSecondaryText}>{t('firstClaim.enough')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('claimSuccess.backToMap')}
          onPress={goToMap}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.ctaText}>{t('claimSuccess.backToMap')}</Text>
        </Pressable>
      )}

      <MilestoneTakeover
        item={milestones[0] ?? null}
        onDismiss={() => setMilestones((q) => q.slice(1))}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    backgroundColor: INK,
    paddingHorizontal: 18,
    paddingTop: 48,
    paddingBottom: 24,
  },

  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Neutral fallback mark when no silhouette geometry exists — the red budget
  // belongs to the semantic silhouette or, failing that, the CTA alone.
  iconSquare: {
    width: 64,
    height: 64,
    backgroundColor: BONE,
    marginBottom: 24,
  },

  silhouetteWrap: {
    marginBottom: 24,
  },

  rewardRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 40,
    marginTop: 12,
    marginBottom: 4,
  },

  rewardCell: {
    alignItems: 'center',
  },

  rewardValue: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -0.5,
    textAlign: 'center',
    textTransform: 'uppercase',
  },

  rewardLabel: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: SLATE2,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 4,
  },

  territory: {
    fontFamily: 'Archivo_900Black_Italic',
    color: BONE,
    fontSize: 22,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    textAlign: 'center',
    lineHeight: 26,
  },

  // Bone — the claim-red silhouette above is the ceremony's semantic red;
  // the CTA below is the screen's one red accent.
  territoryCaption: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: BONE,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 12,
  },

  securingLabel: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: SLATE2,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 6,
  },
  securingProgress: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: BONE,
    fontSize: 11,
    letterSpacing: 0.8,
    textAlign: 'center',
    marginTop: 10,
  },

  message: {
    fontFamily: 'IBMPlexSans_500Medium',
    marginTop: 8,
    color: SLATE2,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 18,
  },
  errorMessage: {
    fontFamily: 'IBMPlexSans_500Medium',
    color: BONE,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 18,
    marginBottom: 20,
  },

  retryBtn: {
    backgroundColor: CLAIM_BUTTON,
    borderRadius: 0,
    paddingVertical: 14,
    paddingHorizontal: 24,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  retryBtnText: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  cardsRow: {
    marginTop: 24,
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },

  card: {
    flex: 1,
    backgroundColor: INK2,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
    borderRadius: 0,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },

  cardLabel: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: SLATE2,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  cardValue: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 20,
    letterSpacing: -0.2,
    marginTop: 8,
  },
  cta: {
    backgroundColor: CLAIM_BUTTON,
    borderRadius: 0,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Secondary to the return-to-map CTA below it.
  shareBtn: {
    backgroundColor: INK2,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
    borderRadius: 0,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    marginBottom: 12,
  },

  firstClaimKicker: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },

  nudgeCard: {
    backgroundColor: INK2,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
    borderRadius: 0,
    padding: 14,
  },

  nudgeTitle: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 12,
  },

  nudgeButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },

  nudgePrimary: {
    flex: 1,
    backgroundColor: CLAIM_BUTTON,
    borderRadius: 0,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  nudgeSecondary: {
    flex: 1,
    backgroundColor: INK,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
    borderRadius: 0,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  nudgeSecondaryText: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: SLATE2,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  ctaText: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    color: BONE,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  testSection: {
    marginBottom: 12,
    backgroundColor: INK2,
    borderRadius: 0,
    padding: 12,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
  },

  testTitle: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: SLATE2,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  testButtonsRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 10,
  },

  testBtn: {
    flex: 1,
    backgroundColor: INK,
    borderRadius: 0,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: HAIRLINE_STRONG,
    alignItems: 'center',
    justifyContent: 'center',
  },

  testBtnText: {
    fontFamily: 'IBMPlexSans_700Bold',
    color: SLATE2,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});
