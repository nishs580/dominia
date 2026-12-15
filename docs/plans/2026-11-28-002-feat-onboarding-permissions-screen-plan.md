---
title: "feat: Onboarding permissions screen (Dominia-Temp)"
type: feat
date: 2026-11-28
origin: docs/brainstorms/2026-11-28-onboarding-permissions-screen-requirements.md
---

# feat: Onboarding permissions screen (Dominia-Temp)

## Summary

Bring back `main`'s "BEFORE WE START / TWO THINGS WE NEED" permission screen into the Figma onboarding, between daily rewards and the city intro, restyled in Dominia-Temp. GRANT ACCESS requests location, the motion step counter, then Health Connect (Android) or Apple Health (iOS). Apple Health arrives by merging `feat/ios-sim-healthkit`. A matching board goes on the Dominia-Temp Figma page.

---

## Problem Frame

The Figma onboarding (`legacy_tabs` off) fires the location prompt behind a bare "Locating…" spinner and never asks for step access; the first Health Connect prompt arrives mid-flow at the first challenge. `main` explains and requests both on a dedicated screen right before home-pin placement (see origin).

---

## Requirements

- R1 Screen sits after daily rewards, before the city intro; replaces the "Locating…" spinner as the visible surface.
- R2 Reuses main's copy keys (`onboarding.sectionBeforeStart`, `heading2`, `locationTitle/Sub`, `stepCounterTitle/Sub`, `privacyLabel/Body`, `actionGrantAccess`).
- R3 Dominia-Temp look: ScreenTitle heading, numbered rows on a CutCard, privacy note, SlantButton primary.
- R4 GRANT ACCESS requests, in order: location (+ fix), motion step counter, steps read from Health Connect / Apple Health.
- R5 `feat/ios-sim-healthkit` merged for a real HealthKit facade.
- R6 Never blocks: location denial keeps the locale fallback; missing/refused health access just continues.
- R7 Legacy onboarding unchanged.
- R8 Figma board "Onboarding · Permissions" on Page 2 (node 10:3113).

---

## Key Technical Decisions

- **New reducer step `PERMISSIONS`** in `lib/onboardingFlow.js` between `DAILY_REWARD` and `LOCATION`. Reward collect/skip/unavailable move to `PERMISSIONS` with no effect (the reward intent flag is kept as today). `PERMISSIONS_GRANT` sets `requesting: true` and emits one `requestPermissions` effect; a second tap while requesting is ignored. `LOCATION_RESULT` is accepted from `PERMISSIONS` (and still from `LOCATION` for safety) and continues exactly as today. Keeps the reducer pure and the side-effect order owned by the host.
- **One combined effect, sequential dialogs.** The host runs location request + fix, then `Pedometer.requestPermissionsAsync`, then (only if the health SDK reports available) `initialize` + `requestPermission([Steps read])` via `lib/health`. Every request is caught; failures never block. Location result is dispatched last so the city intro does not appear under a pending system dialog. Mirrors main's sequential order (main `screens/OnboardingScreen.js` onNext step 2) and ActiveClaimScreen's HC request.
- **Platform naming via the iOS locale overlay** that the HealthKit branch adds (`locales/en.ios.json`). The step row subtitle stays main's copy; add one optional key for the health line so iOS reads "Apple Health" and Android "Health Connect".
- **Screen stays visible while requesting** with the button in its loading state (SlantButton `loading`); the old spinner remains only as a fallback render.
- **Merge, not cherry-pick**, the HealthKit branch, resolving `package.json`, `package-lock.json`, `screens/ActivityScreen.js` conflicts by keeping both sides.

---

## Implementation Units

### U1. Merge feat/ios-sim-healthkit

**Goal:** Real Apple Health facade and iOS copy overlay on this branch.
**Requirements:** R5
**Dependencies:** none
**Files:** `package.json`, `package-lock.json`, `screens/ActivityScreen.js`, `lib/health/index.ios.js`, `lib/localeOverlay.js`, `locales/en.ios.json`, `locales/ru.ios.json`, `app.config.js`, `i18n/index.js`
**Approach:** Merge the branch; keep both sides of each conflict (dependency additions on top of this branch's versions; ActivityScreen keeps the redesign plus the HealthKit hint). Re-run `npm install` to settle the lockfile.
**Test scenarios:** existing `lib/__tests__/health.ios.test.js` and `lib/__tests__/localeOverlay.test.js` pass; full jest suite stays green.
**Verification:** jest green; Android bundle exports.

### U2. Reducer: PERMISSIONS step

**Goal:** Insert the step and its transitions.
**Requirements:** R1, R4, R6
**Dependencies:** none
**Files:** `lib/onboardingFlow.js`, `lib/__tests__/onboardingFlow.test.js`
**Approach:** See Key Technical Decisions. Update the header comment's flow and effect list.
**Execution note:** Test-first.
**Test scenarios:**
- REWARD_COLLECT from DAILY_REWARD → PERMISSIONS, `rewardCollectRequested: true`, no effects.
- REWARD_SKIP and REWARD_UNAVAILABLE → PERMISSIONS, no effects.
- PERMISSIONS_GRANT → stays PERMISSIONS, `requesting: true`, effects `[requestPermissions]`.
- PERMISSIONS_GRANT twice → second returns the same state, no new effects.
- LOCATION_RESULT granted from PERMISSIONS → CITY_INTRO with saving pin (unchanged downstream, including the reward-claim-after-pin rule).
- LOCATION_RESULT denied from PERMISSIONS → fallback pin, `usedFallback: true`.
- home_bases on: LOCATION_RESULT from PERMISSIONS → SET_BASE.
- PERMISSIONS_GRANT outside PERMISSIONS → ignored.
**Verification:** new and existing onboardingFlow tests pass.

### U3. Permissions screen + host wiring

**Goal:** Render the screen and run the combined effect.
**Requirements:** R1–R4, R6, R7
**Dependencies:** U1, U2
**Files:** `screens/PermissionsScreen.js` (new), `screens/FigmaOnboardingScreen.js`, `locales/en.json`, `locales/ru.json`, `locales/en.ios.json`, `locales/ru.ios.json`
**Approach:** Presentational screen (props: `requesting`, `onGrant`) using AuthBackdrop/ink background, `ScreenTitle` for heading2 with the section label above, two numbered rows inside a `CutCard`, privacy note, full-width `SlantButton` GRANT ACCESS with `loading={requesting}`. Host adds a `requestPermissions` effect runner (location → pedometer → health, each caught, logged) and dispatches `LOCATION_RESULT`. Add `onboarding.healthSource` ("Reads steps from Health Connect." / iOS "Reads steps from Apple Health.") shown under the step row.
**Patterns to follow:** `screens/CityIntroScreen.js` and `screens/DailyRewardScreen.js` for Figma-mode layout; `screens/ActiveClaimScreen.js` HC request; main `screens/OnboardingScreen.js` step 2 for order and copy.
**Test expectation:** presentational; behaviour covered by U2. Device check on Android emulator.
**Verification:** new player sees the screen after rewards; tapping GRANT ACCESS shows location, activity, Health Connect dialogs in order and lands on the city intro; denying all still lands on the city intro.

### U4. Figma board

**Goal:** Document the screen in Dominia-Temp.
**Requirements:** R8
**Dependencies:** U3
**Files:** none (Figma file rcgaz5bICAsOoQlI2rv1AI, Page 2)
**Approach:** Build an "Onboarding · Permissions" 440×956 frame beside the existing onboarding boards, reusing the page's fonts (Archivo Black, IBM Plex Sans, IBM Plex Sans Condensed Bold Italic), colours and button/card shapes; copy matches the app.
**Test expectation:** none -- design artifact.
**Verification:** screenshot of the board matches the device screenshot.

---

## Scope Boundaries

- No backend changes; no change to the first-challenge permission flow or blocked-tracking card; legacy onboarding unchanged.

### Deferred to Follow-Up Work

- Background step permission and distance/active-calorie reads in onboarding.

---

## Risks & Dependencies

- iOS cannot report HealthKit read denial; iOS always advances (origin assumption).
- HealthKit adds native modules; the next iOS build must be a fresh native build. Android build unaffected beyond the bundle.
- Android stops showing the HC dialog after repeated refusals; onboarding just continues and the first-challenge flow handles settings.
