---
title: "feat: iOS simulator boot + HealthKit activity data"
type: feat
date: 2026-11-15
origin: docs/brainstorms/2026-11-15-ios-simulator-boot-healthkit-requirements.md
---

# feat: iOS simulator boot + HealthKit activity data

## Summary

Get Dominia building and booting locally on the iPhone simulator, then replace the inert iOS health facade with a HealthKit-backed one. The new facade returns Health Connect-shaped results, so every existing caller works unchanged. iOS-specific copy comes from a locale overlay loaded only on iOS. Android code paths are untouched.

---

## Problem Frame

Phase 1 iOS config landed on Jul 17 but has never been built (see origin). The machine is now a Mac with Xcode 27.2, so first-boot failures can be iterated locally. The iOS health facade (`lib/health/index.ios.js`) reports "unavailable", so Activity, the Profile step-tracking row and the claim screen are all dark on iOS. The visible fallback copy is Health Connect-branded.

---

## Requirements

Carried from origin; R-IDs match the origin doc.

**Build and boot**
- R1. `expo prebuild` + `expo run:ios` produce a working simulator build with no hand edits to `ios/`.
- R2. Build fixes live in `app.config.js` or config plugins only.
- R3. No Android-only module is reachable from an iOS code path; the app does not crash at import.
- R4. A test account signs in with email and password, sees territory polygons, and opens all four tabs.
- R5. Android behaviour and the Jest suite stay green.

**HealthKit activity data**
- R6. The health facade reports available on iOS; requesting permission shows the HealthKit read sheet for steps, walking + running distance and active energy.
- R7. One-minute and one-day buckets come back in the Health Connect shape the callers read.
- R8. Active energy only, never basal or total.
- R9. Totals use HealthKit's de-duplicated statistics.
- R10. After the sheet has been shown, the grant list holds Android-shaped `{ recordType, accessType: 'read' }` entries for all three metrics.
- R11. The activity producer runs unchanged and posts samples the backend accepts.
- R12. The Activity tab shows today's steps, distance and weekly steps from HealthKit.
- R13. Every facade call returns a safe empty result instead of throwing.

**iOS copy and surfaces**
- R14. No Health Connect wording on iOS; an iOS zero-steps hint points to Settings → Health → Data Access (en + ru).
- R15. The Health Connect debug screen is unreachable on iOS.

**Origin acceptance examples:** AE1 (2,000 Health-app steps appear on the Activity tab), AE2 (backend `daily_steps` matches; re-flush adds nothing), AE3 (denied access shows zero steps plus the Settings hint, no Health Connect wording), AE4 (Android build and Jest pass with no Android paths changed).

---

## Key Technical Decisions

- **HealthKit library: `@kingstinct/react-native-healthkit` 16.2.0, pinned exact, with `react-native-nitro-modules` (>=0.35) and `@react-native-healthkit/core` at the matching version.** It is the only maintained New-Architecture option, and its devDependencies use RN 0.81.5 / React 19.1. `react-native-health` is unmaintained bridge code. Fallback: pin 15.1.0 (single pod, same peer ranges) if 16.x fails to link under static frameworks (upstream issue #391).
- **Library config plugin with `background: false` and `NSHealthUpdateUsageDescription: false`.** Read-only access, no background-delivery entitlement. The share description moves into the plugin options. Drop the duplicate `NSHealthShareUsageDescription` and the manual `com.apple.developer.healthkit` entitlement from the `ios` block, so one source owns them.
- **The facade translates HealthKit into Health Connect shapes (see origin, approach A).** All logic lives in `lib/health/index.ios.js`; callers and `lib/health/index.android.js` do not change.
- **"Granted" means HealthKit says the sheet no longer needs to be shown.** `getRequestStatusForAuthorization` returns `unnecessary` once the read sheet has been presented. That signal survives app restarts and resets on reinstall, so no app-stored flag is needed. Apple hides read denial; the UI handles that with the zero-steps hint.
- **No HealthKit query runs until the request status is `unnecessary`.** Querying an unrequested type crashes the app (library README). Pre-authorization calls return the same empty shapes as today's stubs.
- **`readRecords('Steps')` returns one synthesized record carrying the de-duplicated total.** Its only consumer (`ActiveClaimScreen` `readTodaySteps`) sums `count`. Summing raw HealthKit samples would double-count iPhone + Watch.
- **iOS copy comes from a locale overlay merged at i18n init on iOS only.** `locales/en.ios.json` and `locales/ru.ios.json` override the Health Connect-worded keys. Screens keep asking for the same keys, so Android sees no change and no screen needs a copy branch. The only new screen logic is the zero-steps hint (U5).
- **`openHealthConnectSettings` on iOS opens the app's Settings page.** The existing "request changed nothing → open settings" fallbacks in ActivityScreen and ProfileScreen then land somewhere useful. iOS has no API to deep-link into Health → Data Access.
- **`aggregateGroupByPeriod` stays an empty stub.** No caller uses it; ActivityScreen's weekly chart uses `aggregateGroupByDuration` with day slices.

---

## High-Level Technical Design

Facade mapping from each Health Connect call to its HealthKit implementation. This is the design, not code.

| Facade call (HC shape) | iOS implementation | Returned shape callers read |
|---|---|---|
| `getSdkStatus()` | `isHealthDataAvailable()` | `SDK_AVAILABLE` (3) or `SDK_UNAVAILABLE` (1) |
| `initialize()` | `isHealthDataAvailable()` | boolean |
| `requestPermission(perms)` | map `recordType` → HK read identifiers; `requestAuthorization({ toRead })`; then `getGrantedPermissions()` | grant list |
| `getGrantedPermissions()` | `getRequestStatusForAuthorization` for the three read types | all three `{ accessType: 'read', recordType }` when `unnecessary`, else `[]` |
| `aggregateGroupByDuration({ recordType, timeRangeFilter, timeRangeSlicer })` | `queryStatisticsCollectionForQuantity(id, ['cumulativeSum'], anchor = startTime, { minute \| day: length }, { date filter, unit })` | `[{ startTime, endTime, result: { … } }]`, with ISO strings |
| `aggregateRecord({ recordType, timeRangeFilter })` | `queryStatisticsForQuantity(id, ['cumulativeSum'], { date filter, unit })` | `{ COUNT_TOTAL }` / `{ DISTANCE: { inMeters } }` / `{ ACTIVE_CALORIES_TOTAL: { inKilocalories } }` |
| `readRecords('Steps', { timeRangeFilter })` | same statistic as `aggregateRecord` | `{ records: [{ count, startTime, endTime }] }` |
| `aggregateGroupByPeriod()` | stub | `[]` |
| `openHealthConnectSettings()` | `Linking.openSettings()` | — |

Metric map: `Steps` → `HKQuantityTypeIdentifierStepCount` (unit `count`, result key `COUNT_TOTAL`). `Distance` → `HKQuantityTypeIdentifierDistanceWalkingRunning` (unit `m`, `DISTANCE.inMeters`). `ActiveCaloriesBurned` → `HKQuantityTypeIdentifierActiveEnergyBurned` (unit `kcal`, `ACTIVE_CALORIES_TOTAL.inKilocalories`). Any other `recordType` returns the empty shape.

```mermaid
flowchart TB
  A[Facade call] --> B{HealthKit available?}
  B -->|no| E[Empty shape]
  B -->|yes| C{Request status = unnecessary?}
  C -->|no| E
  C -->|yes| D{recordType mapped?}
  D -->|no| E
  D -->|yes| F[HealthKit statistics query]
  F -->|throws| E
  F --> G[Translate to HC shape; missing sum = 0]
```

---

## Implementation Units

### U1. First green simulator build

**Goal:** The existing Phase 1 config builds and boots on the simulator, with the facade still on stubs. This isolates native-build failures from HealthKit work.

**Requirements:** R1, R2, R3, R4, R5

**Dependencies:** None. Prerequisites the developer supplies: `GoogleService-Info.plist` at the repo root, CocoaPods installed, `MAPBOX_DOWNLOADS_TOKEN` exported, and a Clerk test account.

**Files:**
- Modify (only if the build demands it): `app.config.js`, `plugins/` (new config plugin if a Podfile tweak is needed)
- Do not modify: anything under `ios/` (generated)

**Approach:**
- Clean prebuild, then a simulator run. Fix failures in config, never in generated files.
- Expected traps: static frameworks with RN Firebase v23 plus Mapbox (non-modular header errors), and Xcode 27 being newer than RN 0.81's tested toolchain. Resolve them through `expo-build-properties` options or a small Podfile-editing config plugin.
- Check whether `@rnmapbox/maps` 10.x still needs `RNMapboxMapsDownloadToken` for iOS. If pod install succeeds without the token, keep the option (harmless) and note that the token is optional.
- Every config change must leave `expo prebuild -p android` output unchanged in substance. Re-run the Android prebuild or build to confirm.

**Patterns to follow:** `plugins/withHealthConnect.js` for how this repo writes config plugins.

**Test scenarios:** Test expectation: none -- build configuration; verified by booting the app.

**Verification:**
- The simulator app reaches the sign-in screen with no red-box import error.
- The test account signs in and sees territory polygons on the map.
- Map, Activity, Alliance and Profile all open. Activity shows the existing unavailable banner, which is expected until U3 lands.
- Jest passes, and the Android build still succeeds.

---

### U2. Add the HealthKit library to the native build

**Goal:** The HealthKit library and its Nitro dependency compile into the simulator build with read-only entitlements.

**Requirements:** R1, R2, R6 (entitlement and usage string)

**Dependencies:** U1

**Files:**
- Modify: `package.json`, `package-lock.json`, `app.config.js`

**Approach:**
- Install the library, its core package and `react-native-nitro-modules`, with exact versions pinned.
- Register the library plugin with `background: false`, `NSHealthUpdateUsageDescription: false`, and the existing share-description text.
- Remove the now-duplicated share description and the manual HealthKit entitlement from the `ios` block.
- Confirm the generated entitlements contain `com.apple.developer.healthkit` and no `background-delivery` entry.
- If 16.2.0 fails to link (missing `ReactNativeHealthkitCore_Private` or Swift include paths), drop to 15.1.0 and record why in the commit.
- The Android build must not pick up a HealthKit or Nitro dependency that breaks it. Nitro is cross-platform, but verify the Android build still succeeds.

**Test scenarios:** Test expectation: none -- dependency and config; behaviour is covered in U3.

**Verification:**
- The simulator build succeeds, and the app boots exactly as in U1.
- The generated entitlements file shows HealthKit read only.
- The Android build still succeeds.

---

### U3. HealthKit-backed iOS health facade

**Goal:** Replace the stubs in `lib/health/index.ios.js` with the HealthKit translation from the design table.

**Requirements:** R6, R7, R8, R9, R10, R11, R12, R13

**Dependencies:** U2

**Files:**
- Modify: `lib/health/index.ios.js`
- Modify (rewrite): `lib/__tests__/health.ios.test.js`

**Approach:**
- Keep the file CommonJS and keep the exported names and `SdkAvailabilityStatus` values identical.
- Follow the gate order in the flowchart: availability, then request status, then the mapped type, then the query, with a catch-all to the empty shape.
- Convert inbound ISO `startTime`/`endTime` to Dates for the HealthKit filter. Bucket Dates go back out as ISO strings.
- The collection anchor is the caller's `startTime`. The producer passes a minute-aligned cursor or local midnight; the weekly chart passes local week start. Filter buckets to the requested range.
- Always pass the unit explicitly. Treat a missing `sumQuantity` as 0.
- Use `cumulativeSum` statistics only, never the separate-by-source variants or raw samples (R9).
- Map `ActiveCaloriesBurned` to active energy only (R8); basal energy is never requested.
- `requestPermission` requests all mapped types it is given in one sheet, then returns the current grant list. ActiveClaimScreen passes Steps only. Because request status is checked for the full three-type set, a Steps-only request before the Activity tab's request leaves the grant list empty. That is acceptable: the claim screen already treats an empty list as "denied", and claims are out of scope.
- Require the HealthKit module at file top. Load `Linking` lazily inside `openHealthConnectSettings`, so plain-node Jest never loads `react-native`.

**Execution note:** Write the new contract tests first against a mocked HealthKit module, then implement.

**Patterns to follow:**
- The existing `lib/__tests__/health.ios.test.js`, which requires the iOS file by explicit path.
- `lib/activity.helpers.js` `mergeMetricBuckets`, which defines the exact bucket fields consumed.

**Test scenarios:**
- Jest here is plain node with no Babel config, so `jest.mock` is not hoisted. Call `jest.mock('@kingstinct/react-native-healthkit', factory)` before the `require`. Use `{ virtual: true }` for `react-native` if it is touched.
- Happy path: `getSdkStatus` returns `SDK_AVAILABLE` when `isHealthDataAvailable` is true, and `SDK_UNAVAILABLE` when false.
- Happy path: with request status `unnecessary`, `getGrantedPermissions` returns exactly the three `ACTIVITY_READ_PERMS` descriptors, and `hasForegroundStepsRead`/`hasForegroundActiveCaloriesRead`/`hasForegroundDistanceRead` from `lib/healthConnect.js` all return true for that list.
- Edge: with request status `shouldRequest` or `unknown`, `getGrantedPermissions` returns `[]`, and every query function returns its empty shape without calling any HealthKit query mock.
- Happy path: `requestPermission(ACTIVITY_READ_PERMS)` calls `requestAuthorization` with the three read identifiers and no share types, then returns the post-request grant list.
- Happy path: `aggregateGroupByDuration` with a Steps minute slicer maps two HealthKit buckets to `[{ startTime, endTime, result: { COUNT_TOTAL } }]` with ISO strings. Feeding the output through `mergeMetricBuckets` yields per-minute step samples.
- Happy path: the same for `ActiveCaloriesBurned` (`ACTIVE_CALORIES_TOTAL.inKilocalories`, unit `kcal`) and `Distance` (`DISTANCE.inMeters`, unit `m`).
- Happy path: a day slicer requests a `{ day: 1 }` interval anchored at the given start.
- Edge: a bucket with no `sumQuantity` maps to 0, not `undefined` or `NaN`.
- Edge: buckets outside `[startTime, endTime]` are dropped.
- Happy path: `aggregateRecord` returns `{ COUNT_TOTAL }`, `{ DISTANCE: { inMeters } }` or `{ ACTIVE_CALORIES_TOTAL: { inKilocalories } }` from one statistics query.
- Happy path: `readRecords('Steps')` returns `{ records: [{ count }] }`, whose summed `count` equals the de-duplicated total.
- Error path: the HealthKit query mock rejects, and the facade resolves to the empty shape (no throw).
- Error path: an unmapped `recordType` such as `'HeartRate'` returns the empty shape without a query.
- Unchanged contract: `SdkAvailabilityStatus` still equals `{ 1, 2, 3 }`, and `aggregateGroupByPeriod` still resolves `[]`.

**Verification:**
- The rewritten iOS facade tests and the full Jest suite pass.
- On the simulator, after entering steps in the Health app and granting access from the Activity tab, AE1 holds.

---

### U4. iOS locale overlay

**Goal:** Health Connect-worded strings are replaced with iOS wording on iOS only, in en and ru.

**Requirements:** R14

**Dependencies:** None. This can land in parallel with U3.

**Files:**
- Create: `locales/en.ios.json`, `locales/ru.ios.json`
- Create: `lib/localeOverlay.js` (pure deep-merge helper)
- Modify: `i18n/index.js`
- Test: `lib/__tests__/localeOverlay.test.js`

**Approach:**
- Overlay keys:
  - `activity.permText`, `activity.permTextPartial`, `activity.openHcSettings`, `activity.hcRequiredLabel`, `activity.hcRequiredBody`, `activity.hcRequiredCta`
  - `walkthrough.activity.health`
  - `activeClaim.hcChecking`, `activeClaim.hcBlockedBody`
  - `activity.zeroStepsHint`, defined here and used by U5. It exists only in the overlays, so the hint is iOS-only by construction
  - any other `Health Connect` occurrence the implementer finds in `locales/en.json`
- iOS wording names "Apple Health" and "Settings → Health → Data Access & Devices → Dominia". It never claims to know that access was denied.
- `i18n/index.js` merges the overlay onto the base resources when `Platform.OS === 'ios'`, before `init`. A missing overlay key falls back to the base string.
- `openHcSettings` on iOS reads as opening Settings, matching the U3 behaviour.

**Patterns to follow:** The existing `en`/`ru` resource registration in `i18n/index.js`. Russian copy follows the tone of the surrounding `ru.json` entries.

**Test scenarios:**
- Happy path: the deep merge overrides nested leaf keys and keeps untouched siblings.
- Edge: the merge does not mutate the base objects (Android resources stay pristine).
- Contract: every key in `en.ios.json` exists in `en.json`, except the new hint key, which must exist in both overlays. This catches typo'd overlay keys that would silently never apply.
- Contract: `ru.ios.json` has the same key set as `en.ios.json`.
- Contract: no value in either overlay contains "Health Connect".

**Verification:**
- On the simulator, the Activity permission banner and the walkthrough step show Apple Health wording.
- Android strings are unchanged.

---

### U5. Zero-steps hint and debug-entry gate

**Goal:** iOS players with zero steps see where to check access, and the Health Connect debug screen is unreachable on iOS.

**Requirements:** R14, R15

**Dependencies:** U3 for the hint condition to be reachable, U4 for the copy key.

**Files:**
- Modify: `screens/ActivityScreen.js`, `screens/ProfileScreen.js`

**Approach:**
- Show the hint when the facade is ready, all three read grants report true, today's step total is 0, and `Platform.OS === 'ios'`.
  - That combination is exactly the "denied looks like no data" case.
  - It renders near the step total using the existing permission-banner styling, with the U4 overlay key `activity.zeroStepsHint`.
  - On Android the condition never fires.
- In ProfileScreen, make the existing `DEBUG_MENU` long-press to `HealthConnectDebug` also require `Platform.OS === 'android'`.
- Do not change the route registration in `App.js`; an unreachable route is enough for R15.

**Patterns to follow:** The existing `permBanner` blocks in `screens/ActivityScreen.js`.

**Test scenarios:** Test expectation: none -- screen-level conditional rendering with no component test harness in this repo (Jest is plain node over `lib/`). Covered by the simulator verification below.

**Verification:**
- Covers AE3: with the HealthKit sheet denied, the Activity tab shows zero steps, the Settings → Health hint and no Health Connect wording.
- Long-pressing the Profile entry on an iOS dev build does nothing.

---

### U6. End-to-end simulator verification

**Goal:** Prove the origin acceptance examples on the simulator against production with the test account.

**Requirements:** R4, R11, R12; AE1, AE2, AE4

**Dependencies:** U1–U5

**Files:** None.

**Approach:**
- Use a fresh simulator install signed into the throwaway Clerk test account.
- Enter today's steps, distance and active energy in the Health app.
- Grant access from the Activity tab, then let the producer flush (foreground, or reopen the app).

**Test scenarios:** Test expectation: none -- manual acceptance pass.

**Verification:**
- AE1: the Activity tab shows the Health-app step total; distance and weekly bars render.
- AE2: the test account's `daily_steps` matches, and a second flush leaves it unchanged. Check from the backend repo's DB access or an existing read endpoint.
- AE4: the full Jest suite and the Android build pass.
- The claim screen opens on iOS without crashing. Walk behaviour is not checked.

---

## Scope Boundaries

Carried from origin:
- Real-iPhone testing, EAS iOS builds, TestFlight, Apple Developer enrollment and signing.
- Claim and contest walks on iOS: live pedometer, locked-screen GPS, `showsBackgroundLocationIndicator` and `activityType` options.
- iOS push: APNs key, the backend `apns` block, the iOS notification prime in `components/FcmLifecycle.js`.
- Sign in with Apple (required before any App Store release).
- The neutral health contract and any Android health refactor.
- A staging backend or base-URL override.
- A HealthKit debug screen.
- The full iOS UI pass.

### Deferred to Follow-Up Work

- Tie ActiveClaimScreen's Steps-only permission request to the three-type grant model. This matters when claims move onto iOS devices.
- Update `iOS_Plan.md` and `PROJECT_STATE.md` to reflect the Mac-local build path and the HealthKit facade once U6 passes.

---

## Risks & Dependencies

| Risk | Mitigation |
|---|---|
| Static frameworks + RN Firebase v23 + Mapbox + Nitro/Swift pods fail to link | U1 isolates the base build; U2 adds HealthKit separately; config-plugin fixes only; fall back to library 15.1.0 |
| Xcode 27 is newer than RN 0.81's tested toolchain | Resolve compiler and pod errors in U1 before any feature work; if it is blocking, install an older Xcode side by side |
| HealthKit on the Xcode 27 simulator behaves differently than expected (no sheet, no Health app data entry) | Check in the first U3 simulator pass; if blocked, the facade logic is still proven by Jest, and device verification waits for an iPhone |
| `getRequestStatusForAuthorization` semantics differ from the research (e.g. per-type) | U3 contract tests pin the facade behaviour; if the device result disagrees, adjust the facade only, since callers depend only on the grant-list shape |
| Test data lands in production | A dedicated throwaway Clerk account (origin decision) |
| A Nitro dependency affects the Android build | U2 verification includes an Android build |

**Prerequisites (developer-supplied):**
- The Firebase iOS app registered and `GoogleService-Info.plist` placed at the repo root.
- CocoaPods installed.
- `MAPBOX_DOWNLOADS_TOKEN` exported (possibly optional; see U1).
- The Clerk test account.

---

## Sources & Research

- Origin: `docs/brainstorms/2026-11-15-ios-simulator-boot-healthkit-requirements.md`; full port plan in `iOS_Plan.md`.
- Call sites and consumed shapes:
  - `lib/activity.js` (`_aggregateMinuteBuckets`, `_checkPermission`)
  - `lib/activity.helpers.js` (`mergeMetricBuckets`)
  - `lib/healthConnect.js` (grant checks read `recordType`, `accessType`, and the background flags)
  - `screens/ActivityScreen.js` (`bootHC`, `readTodaySteps`, `readTodayDistance`, `readWeeklySteps` with DAYS slices, `handleRequestStepsPerm`)
  - `screens/ProfileScreen.js` (`refreshStepsPermission`, `onTurnOnTracking`, `DEBUG_MENU` long-press)
  - `screens/ActiveClaimScreen.js` (`readTodaySteps` via `readRecords`, Steps-only `requestPermission`)
- Health Connect-worded copy: `locales/en.json` keys under `activity`, `activeClaim` and `walkthrough.activity`.
- External: `@kingstinct/react-native-healthkit` 16.2.0 README and plugin source (npm tarball); GitHub issues #391 (16.0.0 Swift include-path build failure, worked around in 16.1+), #288 and #361. `react-native-health` 1.19.0 was last published 2024-10 and is unmaintained.
