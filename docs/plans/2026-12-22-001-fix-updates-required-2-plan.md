---
title: "fix: Updates required - 2 (Figma Dominia 1273:2)"
type: fix
status: active
date: 2026-12-22
---

# fix: Updates required - 2 (Figma Dominia 1273:2)

## Summary

Seven fixes from the Figma "Updates required - 2 → LIST - UPDATES" frame (file `gcZD0MW7gKKW1vAGDeNW0p`, node `1273:2`). Screenshots in the frame come from a second Android phone (Samsung-style status bar) running build `9bb72c3`.

## Requirements

| ID | Figma item | Requirement |
|----|-----------|-------------|
| R1 | 1. Sign Up instead of just Sign | Sign-in footer reads "Don't have an account? SIGN UP »" in full on every phone. |
| R2 | 2. Word 'Password?' is missing | The link reads "FORGOT PASSWORD?" in full. |
| R3 | 3. Sign In instead of just Sign | Welcome footer reads "Already playing? SIGN IN »" in full. |
| R4 | 4. Centre the age in the box | The SELECTED AGE number is centred vertically as well as horizontally. |
| R5 | 5. Extra territory marked | The first-claim objective (dashed green parcel + pulse) is hidden while any FTUE screen is up; it shows again afterwards. |
| R6 | 6. Zoomed out territory | Coach step "Let's capture your first territory" frames the target parcel itself, zoomed in, instead of the target plus a distant player. |
| R7 | 7. Gold usage not mentioned | The Ready-to-claim screen always says what the claim costs: "N Gold is used once you start", or that the claim is free. |

## Key Technical Decisions

- **R1–R3: no line breaks inside link and button labels.** `LinkText` already keeps one line and clips (fix of 2026-11-28), so when a phone measures the italic, letter-spaced label too narrow, the text wraps at a space and everything after the first word is clipped ("SIGN", "FORGOT"). Spaces in the label become non-breaking spaces, so the line cannot break; any remaining mis-measure costs a few pixels (covered by the existing right padding), not a word. Same for `SlantButton` labels. Not reproducible on the Nothing phone; verified by the rule, not by the second phone.
- **R4:** Android `TextInput` keeps font padding by default and IBM Plex Mono's ascent and descent are uneven. Drop the font padding, centre the text vertically and give the box a fixed height.
- **R5:** gate the objective layer and pulse on `!tutorialDeckActive` (the flag from the previous FTUE work).
- **R6:** the coach frame includes the player only when they are within 300 m of the target (was 2.5 km). Further away it frames the target alone, at the same minimum span as the tutorial cards.
- **R7:** the first three claims are free (`free_claim`), which hid the stake line. A free claim now shows "Free claim, no Gold is used". The paid line is unchanged.

## Units

- U1 (R1–R3): `components/ui/LinkText.js`, `components/ui/SlantButton.js`, a pure `noBreak` helper with tests.
- U2 (R4): `screens/AgeScreen.js`.
- U3 (R5): `screens/MapScreen.js`.
- U4 (R6): `lib/coachFraming.js`, `lib/__tests__/coachFraming.test.js`.
- U5 (R7): `lib/challengeScreen.js`, its tests, `locales/en.json`, `locales/ru.json`.

## Verification

- `npx jest` passes.
- On the Nothing phone: auth links in full, age box centred, How to Start shows only A/B/C, the first-claim coach is zoomed in on the target, Ready shows the Gold line.
- R1–R3 on the second phone (the one in the Figma screenshots) by the user.
