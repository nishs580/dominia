---
date: 2026-11-15
topic: ios-simulator-boot-healthkit
---

# iOS: Simulator Boot + HealthKit Activity

## Summary

A local `expo run:ios` build of Dominia boots on the iPhone simulator with real Firebase config. A test account signs in with email and password, sees the territory map, and moves through all four tabs. HealthKit replaces the inert iOS health layer, so the Activity tab shows real steps, distance and active calories, and the activity producer posts them to the backend.

---

## Problem Frame

Dominia has been Android-only in practice. `iOS_Plan.md` (Jul 7) planned an EAS-only port because the developer machine was Windows. Phase 1 config landed on Jul 17 (`ebbef47`, `a4986a1`): bundle ID, HealthKit entitlement, background location, static frameworks, the Mapbox token plugin option, and a `lib/health/` facade whose iOS side is inert stubs. Nothing has been built or run on iOS since.

Two things changed. The work now happens on a Mac with Xcode 27.2 and iPhone simulators, so first-boot build failures can be fixed in a local loop instead of through EAS builds. Google sign-in is also live in `screens/SignInScreen.js`, which makes Sign in with Apple an App Store requirement later.

---

## Key Decisions

- **Simulator boot is the destination; HealthKit is pulled in.** This round covers `iOS_Plan.md` Phase 1 plus the Phase 2 health port, verified on the simulator. Anything that needs a real iPhone or an Apple Developer account waits.
- **HealthKit is translated into Health Connect's shapes (approach A).** All iOS logic lives in `lib/health/index.ios.js` and returns the same result shapes the Android library does. `lib/activity.js`, `ActivityScreen` and `ActiveClaimScreen` keep their calls unchanged, and Android code is not touched. Android is waiting on one device rebuild for about nine workstreams, so any Android change is expensive right now. The neutral-contract design from `iOS_Plan.md` Phase 2 is deferred until both platforms are device-verified.
- **Read permission is reported as "granted" once it has been requested.** HealthKit never tells an app that read access was denied; denied and "no data" look identical. The iOS layer treats "authorization requested" as granted, and the UI never claims to know why steps are zero.
- **Simulator test data posts to production under a throwaway account.** `lib/api.js` hardcodes the production Railway URL and there is no staging. A dedicated Clerk test account keeps the data contained without building an environment override.
- **Real Firebase iOS app, not a placeholder.** The developer registers an iOS app with bundle ID `com.nishs.dominia` in the existing Firebase project and supplies the real `GoogleService-Info.plist`.

---

## Requirements

**Build and boot**

- R1. `npx expo prebuild` + `expo run:ios` produce a working simulator build from the committed config, with no hand edits to the generated `ios/` folder.
- R2. Any config fix needed to get the build through (pods, static frameworks with Firebase + Mapbox, the New Architecture) goes into `app.config.js` or a config plugin, never into generated native files.
- R3. The app boots without crashing at import time on iOS. No Android-only module is reachable from an iOS code path.
- R4. A test account signs in with email and password, sees the Mapbox map with territory polygons, and can open Map, Activity, Alliance and Profile.
- R5. Android behaviour and the Jest suite stay green. Every change in this round is iOS-only or platform-neutral.

**HealthKit activity data**

- R6. On iOS the health layer reports itself as available, and requesting permission shows the HealthKit sheet for Steps, Walking + Running Distance and Active Energy, read only.
- R7. The iOS layer returns one-minute buckets for Steps, Active Calories and Distance in exactly the shapes the activity producer already reads: ISO `startTime`/`endTime`, `result.COUNT_TOTAL`, `result.ACTIVE_CALORIES_TOTAL.inKilocalories`, `result.DISTANCE.inMeters`.
- R8. Reads use active energy only, never basal or total energy, which keeps the existing Android rule.
- R9. Totals use HealthKit's de-duplicated statistics, so iPhone and Watch samples don't double-count.
- R10. After the permission request, the iOS permission list contains entries shaped like the Android ones (`recordType` + `accessType: 'read'`) for all three metrics, so the existing grant checks pass.
- R11. The activity producer runs unchanged on iOS and posts minute samples that the backend accepts, with deterministic `source_id`s, so re-posting stays idempotent.
- R12. The Activity tab shows today's steps, distance and weekly steps from HealthKit data.
- R13. Every health call the screens make on iOS returns a safe empty result rather than throwing, including calls this round doesn't implement for real.

**iOS copy and surfaces**

- R14. The Activity tab never shows Health Connect wording on iOS. iOS has its own copy (en + ru) for "health access needed" and a zero-steps hint pointing to Settings → Health → Data Access.
- R15. The Health Connect debug screen entry, already limited to dev builds and the debug flag, is unreachable on iOS.

---

## Acceptance Examples

- AE1. **Covers R6, R10, R12.** Given a fresh install on the simulator and 2,000 steps entered for today in the Health app, when the player grants access from the Activity tab, then the tab shows about 2,000 steps today.
- AE2. **Covers R11.** Given AE1, when the producer flushes, then the backend's `daily_steps` for the test account matches the Health app total, and a second flush adds nothing.
- AE3. **Covers R14.** Given the player denied HealthKit access, when they open the Activity tab, then it shows zero steps with the Settings → Health hint and no Health Connect wording or dead Retry button.
- AE4. **Covers R5.** Given the finished branch, when the Android build and Jest run, then both pass with no Android code paths changed.

---

## Scope Boundaries

- Real-iPhone testing, EAS iOS builds, TestFlight, Apple Developer enrollment and signing.
- Claim and contest walks on iOS. The simulator has no pedometer, so live steps, locked-screen GPS and the location-task options (`showsBackgroundLocationIndicator`, `activityType`) wait for a device.
- Push on iOS: APNs key upload, the backend `apns` block in `send.ts`, and the iOS notification prime in `components/FcmLifecycle.js`.
- Sign in with Apple. It is required before any App Store release because Google sign-in is live.
- The neutral health contract from `iOS_Plan.md` Phase 2, and any refactor of Android health code.
- A staging backend or a base-URL override.
- A HealthKit debug screen.
- The full iOS UI pass (safe areas, swipe-back on mid-flow screens, keyboard, icon alpha).

---

## Dependencies / Assumptions

- The developer registers the Firebase iOS app and supplies `GoogleService-Info.plist` before the first prebuild.
- `MAPBOX_DOWNLOADS_TOKEN` is exported in the local shell so pod install can fetch the Mapbox SDK.
- CocoaPods gets installed locally; it is not installed today.
- A throwaway Clerk test account exists on the dev instance.
- Unverified: HealthKit reads and the HealthKit entitlement work in a simulator build signed to run locally, without a paid Apple Developer account.
- Unverified: the chosen HealthKit library supports the New Architecture and React Native 0.81 under static frameworks. `iOS_Plan.md` recommends `@kingstinct/react-native-healthkit`.

---

## Outstanding Questions

### Deferred to Planning

- Which HealthKit library to use, confirmed with a short spike against R7's bucket shapes and the New Architecture build.
- How the iOS layer maps `aggregateGroupByPeriod` (weekly steps) and `readRecords('Steps')` onto HealthKit queries.
- Whether `openHealthConnectSettings` on iOS opens the app's Settings page or does nothing.

---

## Sources / Research

- `iOS_Plan.md`: full port plan; Part 1 §1.5 covers each platform-coupled subsystem.
- `lib/health/index.ios.js`: the Phase 1 stub surface the translation replaces.
- `lib/activity.js` (lines 316–325) and `lib/activity.helpers.js` (lines 65–110): the aggregate call shape and the bucket fields that are read.
- `lib/healthConnect.js` (lines 32–35, 66): grant checks read only `recordType` and `accessType`; `isBackgroundPermission` is not yet inspected.
- `screens/ActivityScreen.js` (lines 1316–1337): the Health Connect banner, with no Platform branch.
- `screens/ProfileScreen.js` (line 836): the debug entry gated by `DEBUG_MENU`.
- `PROJECT_STATE.md`: Jul 17 Phase 1 entry and the Android rebuild backlog.
