// screens/DemoClaimScreen.js
// The post-onboarding demo claim (Figma #refinement on "Challenge flow · iOS";
// plan 2026-11-28-004 U6). Opened once by OnboardingTutorialLifecycle when the
// core-loop deck ends (NEXT on the last card, or SKIP).
//
// Runs the real challenge screens in order over a made-up square ~25 m north
// of the player: territory pop-up → Ready (59 s countdown) → claiming with a
// live % → Securing the Claim → Territory claimed, plus the cancel path
// (Cancel claim? → Cancelling the Claim) and a timed-out end.
//
// App-only: no claimApi, no backend, no Gold spent or awarded (the 10 on the
// CTA is shown, never charged). Distance is max(GPS path, steps × stride)
// from a foreground location watch and the pedometer. State lives in the
// pure reducer lib/demoClaim.js; this screen renders it and feeds it ticks
// and distance.
//
// Every exit marks DEMO_CLAIM_FLAG and resets to the map with a fresh
// recenterNonce, which MapScreen turns into a centre on the player.

import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@clerk/clerk-expo';
import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import ChallengeMap from '../components/ChallengeMap';
import ChallengeTerritoryTile from '../components/ChallengeTerritoryTile';
import CountdownSweep from '../components/CountdownSweep';
import ChallengeStatusScreen from '../components/ChallengeStatusScreen';
import ChallengeResultOverlay from '../components/ChallengeResultOverlay';
import CancelChallengeDialog from '../components/CancelChallengeDialog';
import { CostSegment, PopupEyebrow, PopupSurface, TerritorySwatch } from '../components/TerritoryCard';
import { CutCard, SlantButton, SlantTile } from '../components/ui';
import {
  DEMO_ARM_S,
  DEMO_DISTANCE_M,
  DEMO_GOLD_SHOWN,
  DEMO_WINDOW_MIN,
  STRIDE_M,
  demoProgress,
  demoReducer,
  demoTerritory,
  initialDemoState,
  pathStep,
  stepDistance,
} from '../lib/demoClaim';
import { challengeHeaderModel, formatClock, progressCaption, readyScreenModel } from '../lib/challengeScreen';
import { challengeResultModel } from '../lib/challengeResult';
import { DEMO_CLAIM_FLAG, fallbackCentreForLocale } from '../lib/onboardingFlow';
import { loadHomePin, peekHomePin } from '../lib/homePinCache';
import { markFired } from '../lib/walkthroughFlags';
import { colors, fonts } from '../lib/theme';

const INK = colors.ink;
const LOCATION_FIX_TIMEOUT_MS = 4000;
const PROCESSING_MS = 600; // the CTA's PROCESSING….. beat (Figma frame 02)
const STATUS_MS = 1500; // Securing / Cancelling the Claim…
const CLAIMED_MS = 1800; // the lime moment, before the map

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

function toCentre(coords) {
  const lat = Number(coords?.latitude);
  const lng = Number(coords?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

// Best centre we can name quickly: the device's fix (last known, else a short
// fresh one), then the home pin cached on this device, then the locale city.
async function resolveCentre(userId, language) {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm?.granted) {
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      const fromLast = toCentre(last?.coords);
      if (fromLast) return fromLast;
      const fresh = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null),
        LOCATION_FIX_TIMEOUT_MS,
      );
      const fromFresh = toCentre(fresh?.coords);
      if (fromFresh) return fromFresh;
    }
  } catch {
    // Fall through to the pin / locale centre.
  }
  const pin = peekHomePin(userId) ?? (await loadHomePin(userId).catch(() => null));
  if (pin) return { lat: pin[1], lng: pin[0] };
  return fallbackCentreForLocale(language);
}

export default function DemoClaimScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { t, i18n } = useTranslation();
  const { userId } = useAuth();

  const [state, dispatch] = useReducer(demoReducer, undefined, initialDemoState);
  const phase = state.phase;
  const [centre, setCentre] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [processing, setProcessing] = useState(false);
  const [pedoSteps, setPedoSteps] = useState(0);
  const [chromeInsets, setChromeInsets] = useState({ top: 0, bottom: 0 });
  const [cardHeight, setCardHeight] = useState(0);
  const exitedRef = useRef(false);

  const tr = (copy) => t(copy.key, { defaultValue: copy.defaultValue, ...(copy.params || {}) });
  const name = t('demoClaim.name', { defaultValue: 'TRAINING GROUND' });
  const header = challengeHeaderModel('claim');

  // ── Where the demo square sits ─────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    resolveCentre(userId, i18n.language).then((c) => {
      if (!cancelled) setCentre(c);
    });
    return () => {
      cancelled = true;
    };
    // Resolved once per mount; a language change mid-demo should not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const geometry = useMemo(() => demoTerritory(centre), [centre]);

  // ── Clocks: the arm countdown on Ready, TIME LEFT while walking ────────
  useEffect(() => {
    if (phase !== 'ready' && phase !== 'walking' && phase !== 'confirmCancel') return undefined;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      dispatch({ type: phase === 'ready' ? 'ARM_TICK' : 'WINDOW_TICK', now: n });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // ── Distance: GPS path and pedometer, the larger wins ──────────────────
  // One subscription pair for the whole walk (walking ⇄ confirmCancel keeps
  // it alive, so the dialog never loses ground the player covers meanwhile).
  const tracking = phase === 'walking' || phase === 'confirmCancel';
  useEffect(() => {
    if (!tracking) return undefined;
    let cancelled = false;
    let gpsSub = null;
    let pedoSub = null;
    let prev = null;
    let gpsM = 0;
    let stepM = 0;
    const push = () => dispatch({ type: 'DISTANCE', metres: Math.max(gpsM, stepM) });

    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!perm?.granted || cancelled) return;
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0.5 },
          (pos) => {
            const next = toCentre(pos?.coords);
            if (!next) return;
            gpsM += pathStep(prev, next);
            prev = next;
            push();
          },
        );
        if (cancelled) sub.remove();
        else gpsSub = sub;
      } catch (err) {
        console.warn('[demoClaim] location watch unavailable:', err?.message);
      }
    })();

    (async () => {
      try {
        const available = await Pedometer.isAvailableAsync();
        if (!available || cancelled) return;
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm?.granted || cancelled) return;
        const sub = Pedometer.watchStepCount(({ steps }) => {
          if (!Number.isFinite(steps)) return;
          setPedoSteps((s) => Math.max(s, Math.floor(steps)));
          stepM = Math.max(stepM, stepDistance(steps));
          push();
        });
        if (cancelled) sub.remove();
        else pedoSub = sub;
      } catch (err) {
        console.warn('[demoClaim] pedometer unavailable:', err?.message);
      }
    })();

    return () => {
      cancelled = true;
      gpsSub?.remove();
      pedoSub?.remove();
    };
  }, [tracking]);

  // ── Status screens advance on their own ────────────────────────────────
  useEffect(() => {
    const ms = phase === 'securing' || phase === 'cancelling' ? STATUS_MS : phase === 'claimed' ? CLAIMED_MS : null;
    if (ms == null) return undefined;
    const id = setTimeout(() => dispatch({ type: 'STATUS_DONE' }), ms);
    return () => clearTimeout(id);
  }, [phase]);

  // The CTA's PROCESSING beat, then Ready.
  useEffect(() => {
    if (!processing) return undefined;
    const id = setTimeout(() => {
      setProcessing(false);
      dispatch({ type: 'START_CLAIMING', now: Date.now() });
    }, PROCESSING_MS);
    return () => clearTimeout(id);
  }, [processing]);

  // ── Exit: once, to the map centred on the player ───────────────────────
  useEffect(() => {
    if (phase !== 'done' || exitedRef.current) return;
    exitedRef.current = true;
    markFired(userId, DEMO_CLAIM_FLAG);
    navigation.reset({
      index: 0,
      routes: [{ name: 'MainTabs', params: { screen: 'Map', params: { recenterNonce: Date.now() } } }],
    });
  }, [phase, userId, navigation]);

  // Hardware back = CLOSE (walking opens the cancel dialog; the dialog's own
  // Modal handles back as KEEP). Released once the exit starts.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exitedRef.current) return false;
      dispatch({ type: 'CLOSE' });
      return true;
    });
    return () => sub.remove();
  }, []);

  const close = () => dispatch({ type: 'CLOSE' });

  // ── Ready ──────────────────────────────────────────────────────────────
  if (phase === 'ready') {
    const secondsLeft = state.armExpiresAt != null ? Math.ceil((state.armExpiresAt - now) / 1000) : DEMO_ARM_S;
    const ready = readyScreenModel({
      secondsLeft,
      perimeterM: DEMO_DISTANCE_M,
      walkWindowMinutes: DEMO_WINDOW_MIN,
      goldPaid: 0,
      freeClaim: true,
    });
    const tileSize = Math.min(300, Math.round(windowWidth * 0.66));
    const countdownLabel = tr(ready.countdownLabel);
    return (
      <View style={[styles.readyScreen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <DemoHeader eyebrow={tr(header.eyebrow)} name={name} />
        <View style={styles.readyTileWrap}>
          <ChallengeTerritoryTile
            size={tileSize}
            variant="blue"
            sweepUntil={state.armExpiresAt}
            sweepWindowMs={DEMO_ARM_S * 1000}
          >
            <View
              style={styles.readyTileInner}
              accessible
              accessibilityRole="timer"
              accessibilityLabel={`${ready.countdown} ${countdownLabel}`}
            >
              <Text style={styles.readyCount} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
                {ready.countdown}
              </Text>
              <Text style={styles.readyCountLabel} maxFontSizeMultiplier={1.2}>{countdownLabel}</Text>
            </View>
          </ChallengeTerritoryTile>
        </View>
        <Text style={styles.readyTitle} accessibilityRole="header">{tr(ready.title)}</Text>
        <Text style={styles.readyBody}>{tr(ready.body)}</Text>
        <SlantButton
          label={tr(ready.start)}
          variant="primary"
          size="lg"
          onPress={() => dispatch({ type: 'START_WALK', now: Date.now() })}
          style={styles.readyStart}
          testID="demo-start-walk"
        />
        <SlantButton
          label={tr(ready.notYet)}
          variant="ghost"
          size="lg"
          onPress={close}
          style={styles.readyNotYet}
          testID="demo-close"
        />
      </View>
    );
  }

  // One blank frame while the reset to the map lands.
  if (phase === 'done') return <View style={styles.screen} />;

  // ── Pop-up ─────────────────────────────────────────────────────────────
  if (phase === 'popup') {
    const ctaLabel = processing
      ? t('demoClaim.processing', { defaultValue: 'PROCESSING.....' })
      : t('demoClaim.startClaiming', { defaultValue: 'START CLAIMING' });
    return (
      <View style={styles.screen}>
        {geometry ? (
          <ChallengeMap trace geometry={geometry} progress={0} topInset={insets.top} bottomInset={cardHeight} />
        ) : null}
        <View
          style={[styles.popupWrap, { bottom: insets.bottom + 12 }]}
          onLayout={(e) => setCardHeight(e.nativeEvent.layout.height + insets.bottom + 12)}
        >
          <PopupSurface>
            <View style={styles.popupHeader}>
              <TerritorySwatch tone="blue" geojson={geometry} ownership="unclaimed" />
              <View style={styles.popupHeaderText}>
                <PopupEyebrow text={t('demoClaim.unclaimed', { defaultValue: 'UNCLAIMED' })} color={colors.muted2} />
                <Text style={styles.popupName} numberOfLines={2} maxFontSizeMultiplier={1.3} accessibilityRole="header">
                  {name}
                </Text>
              </View>
              <SlantTile
                size={32}
                square
                tone="raised"
                onPress={close}
                accessibilityLabel={t('map.card.closeA11y', { defaultValue: 'Close territory card' })}
                testID="demo-close"
              >
                <Text style={styles.popupCloseText}>×</Text>
              </SlantTile>
            </View>

            <View style={styles.popupStats}>
              <PopupStat
                label={t('demoClaim.distance', { defaultValue: 'DISTANCE' })}
                value={t('demoClaim.distanceValue', { defaultValue: '{{metres}} m', metres: DEMO_DISTANCE_M })}
              />
              <PopupStat
                divided
                label={t('demoClaim.timeLimit', { defaultValue: 'TIME LIMIT' })}
                value={t('demoClaim.timeLimitValue', { defaultValue: '{{minutes}} min', minutes: DEMO_WINDOW_MIN })}
              />
            </View>

            <Text style={styles.popupNote} maxFontSizeMultiplier={1.3}>
              {t('demoClaim.note', {
                defaultValue: "This is a demo challenge, so completing it won't claim the territory.",
              })}
            </Text>

            <SlantButton
              label={ctaLabel}
              size="md"
              loading={processing}
              onPress={() => {
                if (!processing && phase === 'popup') setProcessing(true);
              }}
              leading={<CostSegment price={DEMO_GOLD_SHOWN} currency="gold" />}
              accessibilityLabel={ctaLabel}
              testID="demo-start-claiming"
            />
          </PopupSurface>
        </View>
      </View>
    );
  }

  // ── Claiming (and every screen layered over it) ────────────────────────
  const pct = Math.round(demoProgress(state) * 100);
  const caption = progressCaption('claim', { walkedM: state.metres, requiredM: DEMO_DISTANCE_M });
  const stepsShown = Math.max(pedoSteps, Math.round(state.metres / STRIDE_M));
  const timeLeftMs = state.windowExpiresAt != null ? Math.max(0, state.windowExpiresAt - now) : null;
  const claimedMoment = phase === 'claimed'
    ? {
        ...challengeResultModel({ kind: 'claim', territoryName: name }),
        body: {
          key: 'demoClaim.claimedBody',
          defaultValue: "Demo complete — this one isn't added to your territories.",
        },
        emphasis: [],
      }
    : null;

  return (
    <View style={styles.screen}>
      {geometry ? (
        <ChallengeMap
          trace
          geometry={geometry}
          progress={demoProgress(state)}
          topInset={chromeInsets.top}
          bottomInset={chromeInsets.bottom}
        />
      ) : null}

      <View
        pointerEvents="none"
        style={[styles.tracePctWrap, { top: chromeInsets.top, bottom: chromeInsets.bottom }]}
        accessible
        accessibilityLabel={caption ? `${pct}%, ${tr(caption)}` : `${pct}%`}
      >
        <Text style={styles.tracePct} maxFontSizeMultiplier={1.2}>{`${pct}%`}</Text>
        {caption ? <Text style={styles.traceCaption}>{tr(caption)}</Text> : null}
      </View>

      <View
        style={styles.headerWrap}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setChromeInsets((c) => (c.top === h ? c : { ...c, top: h }));
        }}
      >
        <View style={[styles.traceHeader, { paddingTop: insets.top + 12 }]}>
          <DemoHeader eyebrow={tr(header.eyebrow)} name={name} chip={tr(header.chip)} />
        </View>
      </View>

      <View
        style={[styles.traceFooter, { paddingBottom: insets.bottom + 16 }]}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setChromeInsets((c) => (c.bottom === h ? c : { ...c, bottom: h }));
        }}
      >
        <Svg style={styles.traceFade} pointerEvents="none">
          <Defs>
            <SvgLinearGradient id="demoTraceFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={1} />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#demoTraceFade)" />
        </Svg>

        <Text style={styles.traceInstruction}>{tr(header.fillHint)}</Text>

        {timeLeftMs != null ? (
          <View
            style={styles.traceTimeRow}
            accessible
            accessibilityLabel={`${t('activeClaim.statTimeLeft')} ${formatClock(timeLeftMs)}`}
          >
            <Text style={styles.traceTimeLabel}>{t('activeClaim.statTimeLeft')}</Text>
            {/* Same decorative ring as the live claim (plan 2026-11-30-001 U6). */}
            <CountdownSweep
              shape="ring"
              size={22}
              until={state.windowExpiresAt}
              windowMs={DEMO_WINDOW_MIN * 60000}
              color={colors.lime}
            />
            <Text style={styles.traceTimeValue}>{formatClock(timeLeftMs)}</Text>
          </View>
        ) : null}

        <CutCard
          padding={0}
          style={styles.traceSteps}
          accessibilityLabel={`${t('activeClaim.statSteps')} ${stepsShown}`}
        >
          <View style={styles.traceStepsRow}>
            <Text style={styles.traceStepsLabel}>{t('activeClaim.statSteps')}</Text>
            <Text style={styles.traceStepsValue}>{stepsShown}</Text>
          </View>
        </CutCard>

        <SlantButton
          label={tr(header.cancel)}
          variant="ghost"
          size="lg"
          onPress={() => dispatch({ type: 'CANCEL' })}
          style={styles.traceCancel}
          testID="demo-cancel"
        />
      </View>

      {phase === 'securing' ? (
        <ChallengeStatusScreen name={name} geojson={geometry} caption={tr(header.securing)} bottomInset={insets.bottom} />
      ) : null}

      {phase === 'cancelling' ? (
        <ChallengeStatusScreen name={name} geojson={geometry} caption={tr(header.cancelling)} bottomInset={insets.bottom} />
      ) : null}

      {phase === 'failed' ? (
        <ChallengeStatusScreen
          geojson={geometry}
          name={name}
          alert={t('demoClaim.failedTitle', { defaultValue: "TIME'S UP" })}
          caption={t('demoClaim.failedBody', {
            defaultValue: 'The demo window ran out. Real claims work the same way.',
          })}
          pulse={false}
          bottomInset={insets.bottom}
        >
          <SlantButton
            label={t('demoClaim.ok', { defaultValue: 'OK' })}
            variant="primary"
            size="lg"
            trailingChevron={false}
            onPress={close}
            testID="demo-close"
          />
        </ChallengeStatusScreen>
      ) : null}

      {claimedMoment ? (
        <ChallengeResultOverlay
          moment={claimedMoment}
          geojson={geometry}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onContinue={() => dispatch({ type: 'STATUS_DONE' })}
        />
      ) : null}

      <CancelChallengeDialog
        visible={phase === 'confirmCancel'}
        dialog={header.dialog}
        onKeep={() => dispatch({ type: 'KEEP' })}
        onConfirm={() => dispatch({ type: 'CONFIRM_CANCEL' })}
      />
    </View>
  );
}

// Same layout as ActiveClaimScreen's ChallengeHeader (which is file-local):
// blue dash + eyebrow, the name in the display face, optional chip, hairline.
function DemoHeader({ eyebrow, name, chip }) {
  return (
    <View>
      <View style={styles.chEyebrowRow}>
        <View style={styles.chDash} />
        <Text style={styles.chEyebrow} numberOfLines={1}>{eyebrow}</Text>
      </View>
      <View style={styles.chNameRow}>
        <Text style={styles.chName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65} accessibilityRole="header">
          {name}
        </Text>
        {chip ? (
          <SlantTile size={26} tone="raised" paddingHorizontal={14} accessibilityLabel={chip}>
            <Text style={styles.chChip} maxFontSizeMultiplier={1.3}>{chip}</Text>
          </SlantTile>
        ) : null}
      </View>
      <View style={styles.chRule} />
    </View>
  );
}

function PopupStat({ label, value, divided = false }) {
  return (
    <View style={[styles.popupStat, divided && styles.popupStatDivided]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.popupStatLabel} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
      <Text style={styles.popupStatValue} numberOfLines={1} maxFontSizeMultiplier={1.2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: INK },

  // Pop-up: TerritoryCard's language (components/TerritoryCard.js).
  popupWrap: { position: 'absolute', left: 16, right: 16, zIndex: 30 },
  popupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  popupHeaderText: { flex: 1, gap: 4 },
  popupName: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.white, textTransform: 'uppercase' },
  popupCloseText: { fontFamily: fonts.mono, fontSize: 18, lineHeight: 20, color: colors.white },
  popupStats: { flexDirection: 'row' },
  popupStat: { flex: 1, gap: 4 },
  popupStatDivided: { borderLeftWidth: 1, borderLeftColor: colors.hairlineStrong, paddingLeft: 14 },
  popupStatLabel: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: colors.muted2 },
  popupStatValue: { fontFamily: fonts.bodyMedium, fontSize: 22, lineHeight: 28, color: colors.white },
  popupNote: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.muted2 },

  // Header: ActiveClaimScreen's ch* styles.
  chEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chDash: { width: 18, height: 3, backgroundColor: colors.action },
  chEyebrow: { flex: 1, fontFamily: fonts.mono, color: colors.muted2, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  chNameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  chName: { flex: 1, fontFamily: fonts.display, color: colors.white, fontSize: 24, lineHeight: 30, textTransform: 'uppercase' },
  chChip: { fontFamily: fonts.action, color: colors.white, fontSize: 12, letterSpacing: 0.4, textTransform: 'uppercase' },
  chRule: { height: 1, backgroundColor: colors.surfaceLine, marginTop: 12 },

  // Ready: ActiveClaimScreen's ready* styles.
  readyScreen: { flex: 1, backgroundColor: INK, paddingHorizontal: 18 },
  readyTileWrap: { flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center' },
  readyTileInner: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  readyCount: { fontFamily: fonts.display, color: colors.white, fontSize: 88, lineHeight: 100, letterSpacing: -1 },
  readyCountLabel: { fontFamily: fonts.mono, color: colors.white, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase', marginTop: 2 },
  readyTitle: { fontFamily: fonts.display, color: colors.white, fontSize: 24, lineHeight: 30, textTransform: 'uppercase' },
  readyBody: { fontFamily: fonts.body, color: colors.muted2, fontSize: 14, lineHeight: 20, marginTop: 8 },
  readyStart: { marginTop: 18 },
  readyNotYet: { marginTop: 10 },

  // Claiming: ActiveClaimScreen's trace* styles.
  headerWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  traceHeader: { paddingHorizontal: 18, paddingBottom: 4, backgroundColor: INK },
  tracePctWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  tracePct: {
    fontFamily: fonts.display,
    color: colors.white,
    fontSize: 46,
    lineHeight: 54,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 8,
  },
  traceCaption: { fontFamily: fonts.monoMedium, color: colors.white, fontSize: 13, marginTop: 2 },
  traceFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 18, paddingTop: 8, backgroundColor: INK },
  traceFade: { position: 'absolute', left: 0, right: 0, top: -64, height: 64 },
  traceInstruction: { fontFamily: fonts.body, color: colors.white, fontSize: 15, lineHeight: 22, textAlign: 'center', paddingHorizontal: 12 },
  traceTimeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 12 },
  traceTimeLabel: { fontFamily: fonts.mono, color: colors.muted2, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  traceTimeValue: { fontFamily: fonts.monoMedium, color: colors.white, fontSize: 22, letterSpacing: 0.5 },
  traceSteps: { marginTop: 14 },
  traceStepsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 },
  traceStepsLabel: { fontFamily: fonts.mono, color: colors.white, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  traceStepsValue: { fontFamily: fonts.monoMedium, color: colors.white, fontSize: 17 },
  traceCancel: { marginTop: 18 },
});
