// FTUE welcome + core-loop explainer deck over the map (plan U4).
//
// Mounted once in App.js (like NotificationCard) so MapScreen needs no change.
// Shows only when all of these hold:
//   - Figma onboarding is on (legacy_tabs off),
//   - this player finished Figma onboarding on this device
//     (TUTORIAL_PENDING_FLAG, set by FigmaOnboardingScreen),
//   - the deck has not been finished or skipped (last card's name unset),
//   - the root route is MainTabs (so never over Daily Rewards or a challenge).
//
// Order (lib/onboardingFlow): FTUE welcome "WALK IT TO OWN IT." → five
// core-loop cards. SKIP anywhere, or NEXT on the last card, marks all five
// cards seen. The one-off demo claim
// (screens/DemoClaimScreen) follows only when skip_demo_claim is off and this
// player hasn't been through it on this device (DEMO_CLAIM_FLAG).
//
// While a card is up its id goes to lib/tutorialMapStore; MapScreen marks
// that card's real parcels behind the sheet and recentres when it clears.

import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Modal } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { FtueWelcome } from './WelcomeOverlay';
import TutorialCards from './TutorialCards';
import { useFlag } from '../lib/flags';
import { getMe } from '../lib/meApi';
import { navigationRef } from '../lib/navigation';
import { hasFired, markFired, onWalkthroughFired } from '../lib/walkthroughFlags';
import {
  clearFtuePrime,
  clearTutorialCard,
  getFtuePrime,
  setTutorialCard,
  setTutorialDeckActive,
} from '../lib/tutorialMapStore';
import {
  DEMO_CLAIM_FLAG,
  STEPS,
  TUTORIAL_CARDS,
  TUTORIAL_NAMES,
  TUTORIAL_PENDING_FLAG,
  initialState,
  onboardingReducer,
} from '../lib/onboardingFlow';

function onMainTabs() {
  if (!navigationRef.isReady()) return false;
  const state = navigationRef.getRootState();
  return state?.routes?.[state.index]?.name === 'MainTabs';
}

export default function OnboardingTutorialLifecycle() {
  const { isSignedIn, userId, getToken } = useAuth();
  // Clerk's getToken is not referentially stable: keep it behind a ref.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const stableGetToken = useCallback((...args) => getTokenRef.current(...args), []);

  const legacyTabs = useFlag('legacy_tabs');
  // The demo claim is hidden unless skip_demo_claim is turned off.
  const skipDemoClaim = useFlag('skip_demo_claim');
  const [eligible, setEligible] = useState(false);
  const [atMap, setAtMap] = useState(onMainTabs());
  const [me, setMe] = useState({ name: null, city: null });
  const [state, dispatch] = useReducer(onboardingReducer, undefined, () => initialState({ entry: STEPS.FTUE }));
  const ranSeq = useRef(state.seq);

  const checkEligible = useCallback(async () => {
    if (legacyTabs || !isSignedIn || !userId) {
      setEligible(false);
      return;
    }
    const [pending, done] = await Promise.all([
      hasFired(userId, TUTORIAL_PENDING_FLAG),
      hasFired(userId, TUTORIAL_NAMES[TUTORIAL_NAMES.length - 1]),
    ]);
    const ok = pending && !done;
    // A city-intro prime with no deck to show: let the map have its chrome.
    if (!ok && getFtuePrime()) {
      clearFtuePrime();
      setTutorialDeckActive(false);
    }
    setEligible(ok);
  }, [legacyTabs, isSignedIn, userId]);

  useEffect(() => {
    checkEligible();
    return onWalkthroughFired(({ userId: who, name }) => {
      if (who === userId && name === TUTORIAL_PENDING_FLAG) checkEligible();
    });
  }, [checkEligible, userId]);

  // The FTUE welcome names the player and their home city.
  useEffect(() => {
    if (!eligible) return undefined;
    let cancelled = false;
    getMe({ clerkGetToken: stableGetToken }).then((res) => {
      if (cancelled || !res.ok) return;
      const player = res.data?.player;
      setMe({ name: player?.username ?? null, city: player?.home_city ?? null });
    });
    return () => {
      cancelled = true;
    };
  }, [eligible, stableGetToken]);

  useEffect(() => {
    const listener = () => setAtMap(onMainTabs());
    const unsubscribe = navigationRef.addListener('state', listener);
    listener();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      else navigationRef.removeListener('state', listener);
    };
  }, []);

  useEffect(() => {
    if (state.seq === ranSeq.current) return;
    ranSeq.current = state.seq;
    for (const fx of state.effects) {
      if (fx.type === 'markSeen') {
        fx.names.forEach((name) => markFired(userId, name));
        setEligible(false);
        if (!skipDemoClaim) {
          hasFired(userId, DEMO_CLAIM_FLAG).then((seen) => {
            if (!seen && navigationRef.isReady()) navigationRef.navigate('DemoClaim');
          });
        }
      }
    }
  }, [state.seq, state.effects, userId, skipDemoClaim]);

  const showing = state.step === STEPS.FTUE || state.step === STEPS.TUTORIAL;
  const visible = eligible && atMap && showing;

  // The city intro already played the welcome panel's rise and knows the
  // name and city (lib/tutorialMapStore primeFtueWelcome): take over in
  // place — no second rise, no Modal fade, no blank name while getMe runs.
  const primeRef = useRef(null);
  if (visible && primeRef.current == null) {
    primeRef.current = getFtuePrime() ?? false;
    clearFtuePrime();
  }
  const prime = primeRef.current || null;

  // Tell the map which core-loop card is up so it marks that card's real
  // parcels (plan 2026-11-30-001 U4). Null on the FTUE step, once
  // the deck ends, while the Modal is hidden (off MainTabs) and on unmount.
  const cardId = visible && state.step === STEPS.TUTORIAL
    ? (TUTORIAL_CARDS[state.tutorialIndex] ?? TUTORIAL_CARDS[0]).id
    : null;
  useEffect(() => {
    if (cardId) setTutorialCard(cardId);
    else clearTutorialCard();
  }, [cardId]);
  // Any FTUE screen up → the map behind drops its buttons and search.
  useEffect(() => {
    setTutorialDeckActive(visible);
  }, [visible]);
  useEffect(() => () => {
    clearTutorialCard();
    setTutorialDeckActive(false);
  }, []);

  if (!visible) return null;

  const skip = () => dispatch({ type: 'TUTORIAL_SKIP' });

  let content;
  if (state.step === STEPS.FTUE) {
    content = (
      <FtueWelcome
        name={me.name ?? prime?.name}
        city={me.city ?? prime?.city}
        risen={prime != null}
        onGo={() => dispatch({ type: 'FTUE_GO' })}
        onSkip={skip}
      />
    );
  } else {
    content = (
      <TutorialCards index={state.tutorialIndex} onNext={() => dispatch({ type: 'TUTORIAL_NEXT' })} onSkip={skip} />
    );
  }

  return (
    <Modal visible transparent animationType={prime ? 'none' : 'fade'} statusBarTranslucent onRequestClose={skip}>
      {content}
    </Modal>
  );
}
