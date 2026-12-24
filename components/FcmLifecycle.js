import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { bootstrapPlayer } from '../lib/meApi';
import { hasFired, onWalkthroughFired } from '../lib/walkthroughFlags';
import Toast from 'react-native-toast-message';
import {
  registerFcmToken,
  onForegroundMessage,
  onBackgroundTap,
  getInitialPushPayload,
} from '../lib/fcm';
import { routeForPush, SURFACES } from '../lib/notifications/route';
import { showCard } from '../lib/notifications/cardController';
import { showBanner, hideBanner } from '../lib/notifications/bannerController';
import { isChatRoomVisible } from '../lib/notifications/chatPresence';
import { contestHaptic } from '../lib/haptics';
import { navigateTo, navigateToAfterAuthGate } from '../lib/navigation';
import { initAnalytics, logEvent } from '../lib/analytics';
import { patchMe } from '../lib/meApi';
import i18n from '../i18n';

export default function FcmLifecycle() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const [hasOnboarded, setHasOnboarded] = useState(null);
  // First-run sequencing: on Android 13+ fresh installs, hold FCM registration
  // (whose side effect is the OS notification prompt) until the player answers
  // the in-app prime that follows the map walkthrough. Anyone who already
  // granted the permission registers immediately — no change for existing users.
  const [notifReady, setNotifReady] = useState(false);

  useEffect(() => {
    if (!userId) {
      setNotifReady(false);
      return undefined;
    }
    if (Platform.OS !== 'android' || Platform.Version < 33) {
      setNotifReady(true);
      return undefined;
    }

    let cancelled = false;

    (async () => {
      try {
        const granted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        if (!cancelled && granted) {
          setNotifReady(true);
          return;
        }
      } catch {
        // Treat a failed check as not granted and wait for the prime.
      }
      if (!cancelled && (await hasFired(userId, 'notifAllow'))) {
        setNotifReady(true);
      }
    })();

    const unsubscribe = onWalkthroughFired(({ name }) => {
      if (name === 'notifAllow') setNotifReady(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId]);

  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    let cancelled = false;

    if (!isLoaded || !isSignedIn || !userId) {
      setHasOnboarded(null);
      return;
    }

    (async () => {
      // Gate on the authoritative backend (idempotent /me/bootstrap) rather than
      // a direct Supabase read, which can fail under the RLS lockdown and would
      // silently disable push registration for a legitimate onboarded player.
      const res = await bootstrapPlayer({ clerkGetToken: () => getTokenRef.current() });

      if (cancelled) return;

      if (!res.ok) {
        console.error('FcmLifecycle onboarding check failed:', res.status, res.error);
        setHasOnboarded(false);
        return;
      }

      setHasOnboarded(res.data?.player?.has_onboarded === true);
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId || hasOnboarded !== true || !notifReady) {
      return;
    }

    let unsubscribe = () => {};

    registerFcmToken({ clerkGetToken: () => getTokenRef.current() })
      .then((unsub) => {
        unsubscribe = unsub;
      })
      .catch((err) => {
        console.warn('[fcm] lifecycle register failed:', err?.message);
      });

    // Sync the device language to the backend so server-composed push
    // notifications are translated to the player's locale. Fire-and-forget —
    // patchMe never throws and resolves to an { ok } discriminant we ignore.
    patchMe({
      clerkGetToken: () => getTokenRef.current(),
      fields: { locale: i18n.language },
    });

    return () => {
      unsubscribe();
    };
  }, [isLoaded, isSignedIn, userId, hasOnboarded, notifReady]);

  // Effect 3 — foreground push (app open).
  useEffect(() => {
    const unsubscribe = onForegroundMessage((remoteMessage) => {
      const kind = remoteMessage?.data?.kind;
      const route = routeForPush(kind, remoteMessage?.data);
      const title = remoteMessage?.notification?.title || remoteMessage?.data?.title || '';
      const body = remoteMessage?.notification?.body || remoteMessage?.data?.body || '';
      const cardData = { ...(remoteMessage?.data || {}), title, body };

      // A chat push for the room already on screen is a duplicate of the live
      // Ably message — drop it rather than toasting over the message itself.
      if (
        kind === 'chat_alliance_message' &&
        isChatRoomVisible(remoteMessage?.data?.room_id)
      ) {
        return;
      }

      if (route.surface === SURFACES.CARD) {
        showCard({ kind, data: cardData, target: route.target, params: route.params });
      } else if (route.surface === SURFACES.TOAST) {
        Toast.show({
          type: 'info',
          text1: title,
          text2: body,
          position: 'top',
          onPress: () => navigateTo(route.target, route.params),
        });
      } else if (route.surface === SURFACES.BANNER_ROUTE) {
        // Time-critical: holds until acted on or dismissed, never auto-fades.
        contestHaptic();
        showBanner({
          kind,
          title,
          body,
          target: route.target,
          params: route.params,
        });
      }
    });
    return unsubscribe;
  }, []);

  // Effect 4 — background tap (app backgrounded, user taps the OS notification).
  useEffect(() => {
    const unsubscribe = onBackgroundTap((remoteMessage) => {
      const kind = remoteMessage?.data?.kind;
      const route = routeForPush(kind, remoteMessage?.data);
      logEvent('push_open', { kind, launch: 'background' });
      // A banner raised before the app was backgrounded would otherwise still
      // be standing over the screen we're navigating to.
      hideBanner();
      navigateTo(route.target, route.params);
    });
    return unsubscribe;
  }, []);

  // Effect 5 — killed-state cold-start (app launched by tapping notification).
  useEffect(() => {
    let cancelled = false;
    getInitialPushPayload().then((remoteMessage) => {
      if (cancelled || !remoteMessage) return;
      const kind = remoteMessage?.data?.kind;
      const route = routeForPush(kind, remoteMessage?.data);
      // A cold start can get here before the stored consent has been read, and
      // events logged before that are dropped, so wait for it.
      initAnalytics().then(() => logEvent('push_open', { kind, launch: 'cold' }));
      navigateToAfterAuthGate(route.target, route.params); // navigateToAfterAuthGate defers until current route is MainTabs (race-safe vs AuthGate.replace)
    });
    return () => { cancelled = true; };
  }, []);

  return null;
}
