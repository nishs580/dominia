---
date: 2026-11-28
topic: onboarding-permissions-screen
---

# Onboarding permissions screen (Dominia-Temp)

## Problem

The Figma onboarding (`legacy_tabs` off) never explains or asks for step access. Its location step fires the OS prompt behind a bare "Locating…" spinner, and step access is first requested mid-flow at the player's first challenge. `main`'s onboarding has a dedicated permission screen ("BEFORE WE START / TWO THINGS WE NEED") right before the home-pin step; this branch dropped it from the Figma flow.

## Reference: main

`screens/OnboardingScreen.js` on `main`, step 3 of 5, just before home-pin placement:

- Section label `onboarding.sectionBeforeStart` ("BEFORE WE START"), heading `onboarding.heading2` ("TWO THINGS WE NEED").
- Row 01 `onboarding.locationTitle` / `locationSub`; row 02 `onboarding.stepCounterTitle` / `stepCounterSub`.
- Privacy box `onboarding.privacyLabel` / `privacyBody`.
- Primary button `onboarding.actionGrantAccess` ("Grant access"): requests location, then the motion step counter, one dialog at a time; always advances.

## Requirements

- **R1 Position.** The screen appears in the Figma onboarding after daily rewards and before the city intro, replacing the "Locating…" spinner as the location step's visible surface.
- **R2 Copy.** Reuses main's copy keys (en and ru already exist); no new wording beyond what platform naming needs (R4).
- **R3 Look.** Restyled in Dominia-Temp: dark navy backdrop, ScreenTitle-style heading, numbered rows on a cut-corner card, privacy note, slanted primary GRANT ACCESS button. No legacy fonts (Geist Mono, Instrument Sans) or legacy colours.
- **R4 Requests, in order, on GRANT ACCESS.** (1) Location; (2) motion step counter; (3) steps read access from Health Connect on Android or Apple Health on iOS. The step row may name the platform's health app.
- **R5 Apple Health.** `feat/ios-sim-healthkit` is merged into this branch so iOS has a real HealthKit-backed health facade.
- **R6 Decline behaviour (as main).** Onboarding always continues. Location denied keeps today's locale city-centre fallback. Health Connect missing or refused is not blocking; the existing first-challenge ask and blocked-tracking card still cover it.
- **R7 Legacy untouched.** With `legacy_tabs` on, today's OnboardingScreen is unchanged.
- **R8 Figma.** Add an "Onboarding · Permissions" board to Dominia-Temp Page 2 (node 10:3113) beside the onboarding boards, matching the shipped screen and copy.

## Success criteria

- A new player on the Figma flow sees the permissions screen once, between daily rewards and the city intro, and reaches the map whatever they grant.
- After granting on Android, the first challenge starts without a Health Connect prompt.
- The Figma board and the app screen match.

## Scope boundaries

- No backend changes.
- No change to the first-challenge permission flow or the blocked-tracking card.
- Legacy onboarding unchanged.

## Assumptions

- iOS never reports whether HealthKit read access was refused, so iOS always advances after the prompt.
- The HealthKit branch merge has conflicts in `package.json`, `package-lock.json` and `screens/ActivityScreen.js`; planning resolves them.
