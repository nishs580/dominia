# Analytics events

Firebase Analytics events sent by the Dominia app. The code's list is `lib/analyticsEvents.js`. A test (`lib/__tests__/analyticsConfig.test.js`) fails if this table and that file disagree, if an event is listed but never sent, or if a name breaks the naming rules below.

## Consent model

Nothing in this document is sent until the player taps **Allow** on the consent screen, or turns on **Profile > Privacy > Usage and performance data**.

- **When the screen shows.** On app open, before any sign-in routing, whenever no choice is stored (`screens/AnalyticsConsentScreen.js`). That covers a fresh install and also an existing install, signed in or not, that has never answered. AuthGate (the first route) checks first: with no stored choice it opens the consent screen, and holds its own routing (Welcome, Username, Onboarding, the map) until then. Every way out of the consent screen returns to AuthGate, which continues the normal start flow. The email sign-in and password-reset screens go through AuthGate too, not straight to the map.
- **"Once"** means until the player taps **Allow** or **Don't allow**; both are stored. Android **Back** stores nothing: collection stays off, the normal start flow continues, and the screen shows again at the next launch.
- **One switch** controls Analytics and Performance Monitoring together. It is off from the first install: `firebase.json` keeps both off natively and defaults every consent-mode signal to denied, and the advertising ID and SSAID are never collected.
- **Allow** turns Analytics collection on, grants consent-mode `analytics_storage` and turns Performance collection on. The ad signals (`ad_storage`, `ad_user_data`, `ad_personalization`) stay denied, because Dominia shows no ads.
- **Switching off** in Profile > Privacy stops Analytics at once: the user id is cleared, consent mode is set to denied (`setConsent`), collection is turned off (`setAnalyticsCollectionEnabled(false)`), local Analytics data is deleted (`resetAnalyticsData`), and Performance collection is turned off.
- **Per phone.** The choice is stored on the device (AsyncStorage `dominia:analyticsConsent`), not on the account. A second player on the same phone inherits it.
- **Crashlytics is not covered** by this consent and is unchanged. It uses the SDK defaults: on in release builds, off in dev builds.
- **Test builds.** The `analytics-test` EAS profile sets `EXPO_PUBLIC_ANALYTICS_TEST_CONSENT=1`, which grants consent at startup without the screen (not stored), for checking events on a phone. A test fails if any other profile sets it.

### Performance: when switching off takes effect

On Android it takes effect immediately, for everything not yet sent. Checked against the native SDK the app ships (firebase-perf 22.0.4, from Firebase Android BoM 34.10.0 pinned by `node_modules/@react-native-firebase/app/package.json` `sdkVersions.android.firebase`):

- `perf().dataCollectionEnabled = false` (`node_modules/@react-native-firebase/perf/lib/index.js` lines 79-85) calls the native `setPerformanceCollectionEnabled` (`android/src/main/java/io/invertase/firebase/perf/UniversalFirebasePerfModule.java` lines 62-66), which calls `FirebasePerformance.setPerformanceCollectionEnabled`.
- In firebase-perf 22.0.4 that writes the flag to the SDK's device cache straight away (`ConfigResolver.setIsPerformanceCollectionEnabled` -> `DeviceCacheManager.setValue`). `TransportManager` checks `ConfigResolver.isPerformanceMonitoringEnabled()`, which reads that flag, before it dispatches each trace or network request, and drops it with the log line "Performance collection is not enabled, dropping %s". This was read from the compiled classes of the AAR in the local Gradle cache (`javap`), not from published docs.
- The device cache is persistent storage, so the setting also holds after a restart; `lib/analyticsCore.js` re-applies the stored choice at every launch as well.
- Turning it **on** cannot bring back the app-start trace of the launch in progress; the first full app-start trace may only come on the next launch.

This is not yet confirmed on a phone (logcat shows the "dropping" line when it works).

## User id

The opaque Clerk user id (`user_…`, the same id as `players.clerk_id`, from Clerk's `useAuth`) is set in two places, both once the player record exists: on AuthGate's success path, just before it opens onboarding or the map; and at the end of onboarding, after `has_onboarded: true` was saved and before the map (`screens/OnboardingScreen.js`, `screens/FigmaOnboardingScreen.js`). The second covers a new player, who goes SignIn -> (Username) -> Onboarding without passing AuthGate's success path in that session. The consent screen never sets it. It is not set when Clerk has merely loaded, on the SignIn, Username or onboarding steps, for a session mismatch, or when a check or the save fails. It is cleared on sign-out, and when a different Clerk account becomes active (`components/AnalyticsLifecycle.js`). It is sent only with consent. No email, username or location is ever set as a user id or user property.


## Screen views

`screen_view` is sent from React Navigation (`lib/navigation.js`): once when the container is ready, then on every change of the focused route. Nested routes are followed to the leaf, so the tabs report `Map`, `Activity`, `Alliance` or `Profile`, not `MainTabs`. A view is sent only when the route actually changes. `screen_name` and `screen_class` are both the route name from `App.js`. Firebase's automatic screen reporting is off; it would only see the single native Activity.

## Naming and parameter rules

- Event and parameter names are snake_case, at most 40 characters, and never a Firebase reserved event name or a `firebase_`, `google_` or `ga_` prefix.
- Parameters not listed for an event are stripped before sending.
- A string value must match `^[a-z0-9_]{1,40}$`; any other string is sent as `other`. This covers values taken from outside the app, such as a push payload's `kind`.
- Booleans are kept, sent as `'true'` / `'false'` (Analytics documents only string and number values).
- Any other value (numbers, objects, null) is dropped.

## Events

| Event | Parameters | Sent when | Source |
|---|---|---|---|
| `onboarding_signup_started` | `method` (`google` / `apple` / `email`) | The player started Google or Apple sign-in, or email sign-up | `screens/SignInScreen.js`, `screens/LandingScreen.js` |
| `onboarding_auth_completed` | `method` (`google` / `apple` / `email`) | Clerk created the session for that sign-in or sign-up | `screens/SignInScreen.js`, `screens/LandingScreen.js` |
| `onboarding_email_verification_sent` | `method` (`email`) | Clerk sent the email verification code | `screens/SignInScreen.js` |
| `onboarding_step` | `step` (`intro` / `how_it_works` / `permissions` / `home_pin` / `ready`) | An onboarding step came on screen (again, if the player went back). Legacy onboarding only (`legacy_tabs` on); the Figma flow's steps are not instrumented | `screens/OnboardingScreen.js` |
| `onboarding_complete` | none | The server saved `has_onboarded: true` at the end of onboarding | `screens/OnboardingScreen.js`, `screens/FigmaOnboardingScreen.js` |
| `claim_start` | `free_claim` | The server accepted a claim intent (gold paid, or a free claim) | `screens/MapScreen.js` |
| `claim_complete` | `free_claim` | The server verified the claim walk and completed the claim for the first time (`already_completed === false`) | `screens/ClaimSuccessScreen.js`, `screens/ActiveClaimScreen.js` |
| `claim_fail` | `stage` (`start` / `complete`), `reason` (a server code from `CLAIM_FAIL_REASONS` in `lib/analyticsEvents.js`, else `unknown`) | The server refused to start a claim, or to complete it (after the automatic verification retries, and on a manual retry) | `screens/MapScreen.js`, `screens/ClaimSuccessScreen.js`, `screens/ActiveClaimScreen.js` |
| `contest_start` | none | The server started a contest on another player's territory | `screens/MapScreen.js` |
| `defend_start` | `spend_stone` | The server accepted the defender's answer to a contest | `screens/DefenderAcceptScreen.js`, `screens/MapScreen.js` (defend pop-up) |
| `contest_result` | `role` (`attacker` / `defender`), `outcome` (the server's outcome code) | The server resolved the contest during the walk | `screens/ActiveClaimScreen.js` |
| `push_open` | `kind` (the push `data.kind`, else `other`), `launch` (`background` / `cold`) | The player opened the app by tapping a notification | `components/FcmLifecycle.js` |
| `share` | `content_type` (`week_in_review`) | The player shared the alliance Week in Review. On Android this counts opening the share sheet, because Android does not report whether the share was completed | `screens/CommandPostScreen.js` |

Every game event is sent at the point where the backend has confirmed (or refused) the action. The backend stays authoritative; these events are a record, never an input to rewards or outcomes.

The sign-up funnel events are sent directly to Analytics, independently of `logDebug` (which sends nothing before sign-in). Because the consent screen comes first, before sign-in, the funnel and onboarding events are measured for every player who taps **Allow**, including on a first install. For a player who taps **Don't allow** or Back they are dropped. Events from before a choice are never queued, so allowing later in Profile > Privacy does not send them.

### Not instrumented (open)

- **Figma onboarding steps:** `onboarding_step` is sent by the legacy onboarding only; the Figma steps (age, permissions, daily reward, city intro) have no codes yet.
- **Daily reward:** the daily reward (`screens/DailyRewardScreen.js`) has no event yet. Daily challenges with rewards do exist (`screens/ActivityScreen.js`, `lib/challengesTodayApi.js`). Instrumenting them is a separate decision.

## Performance Monitoring

Automatic traces only: app start, screen rendering, and HTTP/S network requests (instrumented by the Perf Gradle plugin applied through `app.config.js`). There are no custom traces, and a test fails if one is added.

## Privacy policy link

Both links ("Read our privacy policy" on the consent screen, "Privacy policy" in Profile > Privacy) open the address in the build setting `EXPO_PUBLIC_PRIVACY_POLICY_URL`, read only by `lib/privacyPolicy.js`. While it is not set, empty or not an `https://` address, both links are hidden. No address is set anywhere yet.

## Checking events on a device

1. Build the `analytics-test` profile (consent granted at startup) or a preview build and tap **Allow**. Analytics DebugView needs a real build; Expo Go has no native Firebase.
2. `adb shell setprop debug.firebase.analytics.app com.nish_s.dominia`
3. Use the app. The events appear in Firebase console > Analytics > DebugView within seconds.
4. `adb shell setprop debug.firebase.analytics.app .none.` turns debug mode off again.
