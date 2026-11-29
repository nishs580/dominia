---
title: "fix: Figma public profile, hide First Claim banner, Daily Reward parity"
type: fix
date: 2026-11-30
origin: docs/brainstorms/2026-11-30-profile-banner-daily-reward-requirements.md
---

# fix: Figma public profile, hide First Claim banner, Daily Reward parity

## Summary
This plan makes three app-side fixes, plus one backend action for you.
1. Another player's profile is restyled into the Figma accordion language.
2. The FIRST CLAIM map banner is hidden behind a new default-on flag.
3. Daily Rewards is brought to Figma 60:64 parity.

The missing Gold is a backend deployment gap: production lacks `/me/daily-reward`. The app only gains a clearer log line for it (see origin: docs/brainstorms/2026-11-30-profile-banner-daily-reward-requirements.md).

---

## Problem Frame
The bugs were reported on the figma-preview emulator build.
- The public profile still renders the legacy Commander layout and an unlabelled "36 / 14".
- The FIRST CLAIM banner is not in Figma.
- The Daily Rewards screen is plain black, where Figma has an illustrated tile grid.
- Gold never arrives because production returns 404 for the reward route, so onboarding skips the step.

---

## Requirements
- R1–R4 Public profile: Figma header, two read-only accordions (Territories, Statistics), legacy layout behind `power_rank`, a plain territory count.
- R5 `hide_first_claim_banner` flag, default on: the banner is hidden everywhere.
- R6–R7 Daily Rewards matches Figma 60:64, and tapping anywhere collects.
- R8 A 404 logs "endpoint not deployed".
- R9 The map's Gold reflects a claim (verify on device).

---

## Key Technical Decisions
- **Hide the banner with a flag, don't delete it.** Project rule: app-only features are flag-gated, never removed. The flag is named `hide_first_claim_banner` so the default `true` keeps the all-true-defaults invariant enforced by `lib/__tests__/flags.test.js`. This follows the `skip_demo_claim` precedent.
- **Route-level switch for the public profile.** A `PublicProfileRoute` in `App.js` picks the legacy `PublicProfileScreen` (power_rank on) or a new `PublicProfileAccordionScreen` (off). This mirrors `ProfileRoute`. The 839-line legacy screen stays untouched.
- **Shape the profile view model in a pure lib module** (`lib/publicProfile.js`). It turns the territories and player row into accordion rows, so jest (plain node) can test it.
- **Daily Rewards backdrop is a Figma-exported image.** The tile-grid art in 60:64 is illustration, not a live map. Export the background group to `assets/figma/daily-reward-bg.png` and render it with a cover fit. A live Mapbox backdrop would cost GPU time and need network for a static look.
- **No client-side Gold crediting.** Gold is server-authoritative. Deploying the backend branch is the fix.

---

## Implementation Units

### U1. Hide the FIRST CLAIM banner behind a flag
**Goal:** Hide the map objective banner by default.
**Requirements:** R5
**Dependencies:** none
**Files:** `lib/flags.js`, `lib/__tests__/flags.test.js`, `screens/MapScreen.js`
**Approach:**
- Add `hide_first_claim_banner: true` to FLAG_DEFAULTS.
- MapScreen renders the objective banner only when the flag is off.
- The spine, pin, flight and sheet are untouched.
- SitrepCard suppression should still key on `objectiveActive`, since that's existing behaviour.

**Test scenarios:**
- The registry includes `hide_first_claim_banner` and every default is true.
- Overrides of `{hide_first_claim_banner:false}` resolve to false.

**Verification:** The emulator map shows no FIRST CLAIM strip, and the objective pin and sheet still work.

### U2. Public profile view model
**Goal:** A pure shaping function for the Figma public profile.
**Requirements:** R2, R4
**Dependencies:** none
**Files:** `lib/publicProfile.js`, `lib/__tests__/publicProfile.test.js`
**Approach:**
- Input: player row (xp, current_streak, username, alliance) and territory rows.
- Output: header fields, territory rows (name plus tier label key) and statistics rows (level, siege XP, territories held, current streak).
- Level comes from the existing formulas.

**Test scenarios:**
- 36 territories produce 36 rows and a "territories held" count of 36. No cap appears anywhere in the output.
- An empty territory list produces an empty rows array.
- A missing territory name falls back to null so the screen can use its fallback copy.
- Missing xp or streak gives 0, not NaN.

**Verification:** The jest tests pass.

### U3. Figma public profile screen and route switch
**Goal:** Render another player's profile in the Figma language.
**Requirements:** R1, R2, R3
**Dependencies:** U2
**Files:** `screens/PublicProfileAccordionScreen.js`, `App.js`, `locales/en.json`, `locales/ru.json`
**Approach:**
- Reuse `BackHeader`, `SlantAvatar`, `AllianceEmblem` and `Accordion` exactly as `screens/ProfileAccordionScreen.js` does.
- Load the player by `playerId` route param, plus their territories and alliance, the same way `PublicProfileScreen` does.
- Show two accordions (Territories, Statistics). There's no Edit Profile, settings or resources.
- Add `PublicProfileRoute` to `App.js`, gated on `power_rank`.

**Patterns to follow:** `screens/ProfileAccordionScreen.js` header and Accordion rows; the `ProfileRoute` in `App.js`.
**Test expectation:** none beyond U2. The screen is RN UI that jest (plain node) doesn't render, so it's verified on device.
**Verification:** Tapping a player in chat or the roster opens the Figma-styled screen. Both accordions expand, and the loading and error states show.

### U4. Daily Rewards Figma parity
**Goal:** Match Figma 60:64.
**Requirements:** R6, R7, R8
**Dependencies:** none
**Files:** `screens/DailyRewardScreen.js`, `assets/figma/daily-reward-bg.png`, `lib/dailyRewardApi.js`
**Approach:**
- Add the exported tile-grid backdrop.
- Set title, art, "Day n" and TAP TO COLLECT positions, sizes and colours from `get_design_context` on 60:64.
- In the ready state, make the whole screen one pressable that collects; the loading and error states keep their own buttons.
- `dailyRewardApi` logs `[dailyRewardApi] endpoint not deployed` on a route-not-found 404.

**Test scenarios:** none new. The 404 log is a log-only change; the existing `onboardingFlow` reward tests still cover the state machine.
**Verification:** An emulator screenshot of the reward screen matches the Figma frame side by side. It can only be reached once the backend is deployed; until then, check it via the DailyReward route with a stub reward.

---

## Scope Boundaries
- **Out of scope:**
  - backend deployment and production migrations (your action);
  - a public statistics endpoint;
  - the first-claim success and active-claim copy.
- **Deferred to Follow-Up Work:** the age-band route is also missing in production (`[figmaOnboarding] age band not saved 400`). It's fixed by the same backend deploy.

---

## Risks & Dependencies
- **Daily Rewards gives no Gold until `feat/dominia-temp-backend` is deployed.** Apply its manual migrations first, per the backend deploy order.
- **The Figma-exported backdrop may be large.** Export at 2x of 440×956 and compress.
