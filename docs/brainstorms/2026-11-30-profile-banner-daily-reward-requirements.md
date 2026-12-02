---
date: 2026-11-30
topic: profile-banner-daily-reward
---

# Public profile restyle, First Claim banner removal, Daily Reward parity

## Problem
Three issues were reported from the emulator build (figma-preview):
1. The public profile (another player, e.g. "COMMANDER VARYAG") uses the legacy Commander layout. Figma (page 10-3113, frames 142:26 / 143:26 / 144:28) only designs the player's own accordion profile. "36 / 14" (held / soft cap) is unlabelled and reads as a bug. The teal circles in the screenshot are the emulator's pinch indicator, not app UI (no absolute/circle elements in `screens/PublicProfileScreen.js`).
2. The "FIRST CLAIM · FREE" top banner on the map (`screens/MapScreen.js`, objective banner) is not in Figma and should be gone app-wide.
3. Daily Rewards (Figma 60:64) differs from the app (`screens/DailyRewardScreen.js`), and Gold is never credited.

## Root cause: Gold not credited
Production (`dominia-backend-production.up.railway.app`) answers `Route GET:/me/daily-reward not found` (also `/me/age-band`). The routes exist only on backend branch `feat/dominia-temp-backend` (commit 2d34d55, not in `origin/main`). The app treats 404 as "no reward today" and skips the step (`screens/FigmaOnboardingScreen.js` reward loader), so no claim is ever sent. Fix = deploy the backend branch (manual migrations first). User-owned; we do not deploy or migrate production.

## Requirements
- R1. Public profile uses the Figma profile language: slanted avatar, USERNAME (display italic), alliance line with emblem, under a BackHeader.
- R2. Public profile shows read-only accordions: "Territories" (name + tier rows) and "Statistics" (level, Siege XP, territories held, current streak). No Activity, Resource Balance, App Settings or Edit Profile (self-only).
- R3. The legacy Commander layout stays reachable behind the existing `power_rank` flag (on = legacy), mirroring how own-profile switches in `App.js`.
- R4. Territories held is shown as a plain count; no "held / cap" ratio in the Figma layout.
- R5. The FIRST CLAIM objective banner is hidden in every build by a new default-on flag `hide_first_claim_banner`; off restores it. The rest of the first-claim spine is unchanged.
- R6. Daily Rewards matches Figma 60:64: tilted dark tile-grid backdrop art, title / biscuits / "Day n: amount" / TAP TO COLLECT positions, sizes and colours per the frame.
- R7. Tapping anywhere on the ready reward screen collects (TAP TO COLLECT).
- R8. A 404 from the daily-reward endpoint logs a clear "endpoint not deployed" line; behaviour (skip, never block onboarding) is unchanged.
- R9. After a successful claim the map's Gold reflects the new balance (focus refetch; verify on device).

## Scope boundaries
- Out: deploying the backend / running production migrations (user action).
- Out: first-claim success kicker and active-claim hint copy.
- Out: a new public statistics endpoint; Statistics uses data already readable.

## Success criteria
- Tapping a player opens a Figma-styled profile with the two accordions; no "36 / 14".
- No FIRST CLAIM banner on the map in figma-preview or production builds.
- Daily Rewards screenshot matches Figma 60:64; once the backend is deployed, collecting raises Gold by the day's amount.
