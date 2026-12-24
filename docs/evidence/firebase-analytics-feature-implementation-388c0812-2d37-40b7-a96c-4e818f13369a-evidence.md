---
artifactKind: work-evidence
runId: 388c0812-2d37-40b7-a96c-4e818f13369a
containsFeedback: false
date: 2026-12-22
updatedAt: 2026-12-22
---

# feature-implementation — Firebase Analytics (consent-gated) and Performance Monitoring, tasks 1-7

## Summary

- Request and intended outcome: tasks 1-7 of the delegated workstream `analytics-impl` (parent record: `docs/evidence/firebase-analytics-fully-delegate-aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f-evidence.md`). Add Firebase Analytics, collecting nothing until the player consents, and Performance Monitoring with automatic traces only, to the Android app. Task 8 (device verification) is a separate workstream.
- Deliverables and review surface: local branch `feature/firebase-analytics` in the `dominia-main-crashlytics` worktree. There is no remote and no PR. There is no GitHub issue; the delegation ledger is the requirement source.
- Current status: implementation complete and validated without a device; ready for manager review. Device verification is task 8.
- Scratch root: `FRAIM-temp/388c0812-2d37-40b7-a96c-4e818f13369a`
- Issue type: feature.

## Work List

Validation modes: `uiValidationRequired`: yes (consent prompt + Profile toggle; visual check belongs to the device task 8, since no phone is attached). `mobileValidationRequired`: yes, deferred to task 8. `purchasedAccessReviewRequired`: no (nothing touches purchases or entitlements).

- [x] 1. `package.json`: added `@react-native-firebase/analytics` and `@react-native-firebase/perf`, and pinned every `@react-native-firebase/*` package to exactly 23.8.8 (app and messaging were `^23.0.0`). `app.config.js`: added the `@react-native-firebase/perf` plugin. Proof: prebuild applies the Perf Gradle plugin.
- [x] 2. `firebase.json` (new): Analytics and Perf auto-collection off, consent-mode defaults denied, ADID and SSAID off, automatic screen reporting off, no `crashlytics_*` keys. The persisted choice lives in `lib/analyticsCore.js`, not in a separate `analyticsConsent.js`, so all consent state has one owner. Launch prompt `components/AnalyticsConsentModal.js`, and the Profile row `UsageAnalyticsToggleRow`. Added during validation: advertising-ID permissions blocked (`app.config.js`).
- [x] 3. `lib/analytics.js` (sole SDK owner), `lib/analyticsCore.js` (decisions, import-free), `lib/analyticsEvents.js` (catalog), `docs/analytics-events.md`, and tests in `lib/__tests__/analytics.test.js` and `analyticsConfig.test.js`.
- [x] 4. Screen views from `NavigationContainer` `onReady`/`onStateChange` (`lib/navigation.js`): deepest nested route, sent only on change.
- [x] 5. `components/AnalyticsLifecycle.js`: Clerk user id set when Clerk reports a signed-in user, cleared on sign-out. Interpretation: "after AuthGate" is read as "once signed in"; the same id AuthGate checks.
- [x] 6. Eight events at server-confirmed points. Daily reward: the feature does not exist; reported, not instrumented.
- [x] 7. Performance: automatic traces only. Consent scope: default is the same consent as Analytics. **Open question for the manager.**
- [x] `PROJECT_STATE.md` updated.
- [ ] Commit: not done; this job does not commit in conversational mode. Left to the manager (suggested message in Submission).
- Deferred to task 8 (by the ledger): on-device visual check of the prompt and Profile row, DebugView events, Performance console data, the SR-2 network-URL check, and EAS commands.

## Work Completed

Pattern discovery:
- `lib/crashReporting.js` is the single owner of the Crashlytics SDK, has swallowing wrappers, and a test enforces that no other file imports the SDK. Analytics follows the same pattern.
- `components/CrashReportingLifecycle.js` sets the Clerk user id from `useAuth()`. The analytics user id uses the same source.
- `lib/walkthroughFlags.js` is the AsyncStorage flag pattern with a memory cache and listeners.
- `components/NotifPrimeModal.js` is the existing one-time prompt style; Profile's `AllianceChatPushToggleRow` is the on/off settings row style.
- Locales: `locales/en.json`, `locales/ru.json`.
- `node_modules/@react-native-firebase/app/firebase-schema.json` lists the supported `firebase.json` keys used in task 2.

## Validation Results

| Check | Revision | Result | Evidence |
|---|---|---|---|
| Baseline `npx jest` before any change | 62ad662 | Pass: 23 suites, 747 tests | console |
| New tests before implementation | working tree | Fail to run, modules missing (expected red) | console |
| `npm install --save-exact` RNFB 23.8.8 x5 | working tree | Exit 0; `npm ls` exit 0, all five @23.8.8 | console |
| React Navigation probe (real v7 stack + tabs, react-test-renderer) | working tree | ready=AuthGate; after replace('MainTabs') first change = `Map`; tab switch fires 2 identical `Activity` changes, which the change-only check collapses | scratch `navprobe` |
| Mutation: consent gate removed from `logEvent`/`trackScreen` | working tree | 4 tests fail (gate is covered) | console |
| Mutation: `ready` check removed | working tree | No test failed; the check was redundant and was deleted | console |
| `npx expo prebuild --platform android --no-install` | working tree | Exit 0; `perf-plugin:2.0.2` classpath and `com.google.firebase.firebase-perf` applied (task 1) | `android/build.gradle`, `android/app/build.gradle` |
| `npx expo export --platform android` | working tree | Exit 0; Hermes bundle 6.3 MB; all new imports resolve | console |
| `gradlew :app:processReleaseMainManifest` (1st) | working tree | BUILD SUCCESSFUL 3m 8s; all Analytics/Perf collection, consent-mode, ADID, SSAID and screen-reporting meta-data `false`; Crashlytics entry is the RNFB library default (unchanged); found AD_ID, ACCESS_ADSERVICES_AD_ID, ACCESS_ADSERVICES_ATTRIBUTION added by play-services-measurement 23.0.0 | merged release manifest |
| `gradlew :app:processReleaseMainManifest` (2nd, after `blockedPermissions`) | working tree | BUILD SUCCESSFUL 1m 11s; 0 AD_ID/ADSERVICES permissions in merged manifest | merged release manifest |
| Consent prompt render check (real component, real `lib/analytics.js`, real en strings; native SDKs and AsyncStorage mocked) | working tree | Visible on first launch with correct copy; before a choice only "off" calls; events and screens dropped; Allow -> hidden, stored `granted`, consent mode analytics on / ads denied, collection on, perf on, current screen sent; extra param stripped | scratch `navprobe/__tests__/consent.test.js` |
| Full `npx jest` | working tree | Exit 0, 8066 ms, 2026-12-22T08:47:16Z: 25 suites, 795 tests | `FRAIM-temp/388c0812-2d37-40b7-a96c-4e818f13369a/jest-full.log` |
| Regression: app suite `npm test` (worktree; the configured command points at the `dominia-main` checkout, which is `main` and does not hold this change) | working tree | Exit 0, 2591 ms, 2026-12-22T08:49:46Z: 25 suites, 795 tests (baseline 23 / 747; +2 suites / +48 tests are the new ones) | `FRAIM-temp/388c0812-2d37-40b7-a96c-4e818f13369a/app-regression.log` |
| Regression: backend `npm --prefix dominia-backend-main test` | backend `d042390` | NOT RUN, exit 1 before any test: `.env.test` missing, and Docker is not installed. Environment issue; the diff touches no backend file | `FRAIM-temp/.../backend-test.log` |
| Backend build `npm --prefix dominia-backend-main run build` | backend `d042390` | Exit 0 (unaffected; run for the configured gate) | `FRAIM-temp/.../backend-build.log` |
| User-id lifecycle render check (real `AnalyticsLifecycle` + `lib/analytics.js`, Clerk and native mocked, stored consent granted) | working tree | `setUserId` calls: `user_2abc` (sign-in), `null` (sign-out), `user_9xyz` (next player); nothing while Clerk loads | scratch `navprobe/__tests__/lifecycle.test.js` |
| UI polish / on-device visual check | n/a | NOT RUN: no phone attached (`adb devices` empty) and no Android emulator installed. Assigned to task 8 | — |

## Security Review

### Executive Summary

- 0 Critical, 0 High, 3 Medium, 1 Low. No auto-fixes. All four go to the manager as decisions (there is no issue tracker for this repo); none blocks.
- Immediate escalation: none.
- Next actions: Play Console Data safety update (SR-1), Perf network-trace check on device in task 8 (SR-2).

### Review Scope

- reviewType: embedded-diff-review; reviewScope: diff (working tree against `62ad662`, including new untracked files except the manager's delegation record).
- surfaceAreaPaths: `App.js`, `index.js`, `app.config.js`, `firebase.json`, `package.json`, `package-lock.json`, `lib/analytics*.js`, `lib/initAnalytics.js`, `lib/navigation.js`, `components/Analytics*.js`, `components/FcmLifecycle.js`, six edited screens, `locales/*.json`, `docs/analytics-events.md`, `PROJECT_STATE.md`, two new test files.

### Threat Surface Summary

- Heuristic surfaces: none match (`android/` is generated and git-ignored, so no `mobile` path is in the diff; no web/api/llm/data-pipeline files). Not `docs-only`, so secrets and privacy scans ran. In substance this is a mobile client change adding a third-party telemetry SDK.

### Coverage Matrix

| Category | Result |
|---|---|
| Secrets in code (SEC-LEAK) | Pass: no detector matched on added lines (AWS, Anthropic, OpenAI, GitHub, Stripe, Azure, GCP SA, PEM, JWT/HMAC, Slack, SendGrid, Google API key, Clerk key, high-entropy literal) |
| PRIV01 PII in telemetry | Pass: only the opaque Clerk id; event parameters are allow-listed in `lib/analyticsEvents.js`, others stripped (unit-tested) |
| PRIV02 Unconsented collection | Pass: native default off (verified in merged release manifest), opt-in prompt, per-call gate (mutation-tested) |
| PRIV03 Third-party egress | Medium finding SR-1: no subprocessor list exists to check against |
| PRIV04 Retention | N/A: no new storage beyond one consent flag; GA retention is a console setting |
| PRIV05 Data minimisation | Medium finding SR-2 (Perf network URLs) |
| OWASP web / API / LLM / capability-authoring | N/A: surfaces not present |

### Findings

| ID | Severity | Class | Location | Summary | Disposition |
|---|---|---|---|---|---|
| SR-1 | Medium | PRIV03 | `package.json`, `lib/analytics.js` | Google Analytics and Firebase Performance are new data recipients. There is no subprocessor list, and the Play Console Data safety form (already a launch item in `PROJECT_STATE.md`) must now declare app interactions, diagnostics/performance data and the user id. | file (manager) |
| SR-2 | Medium | PRIV05 | Perf Gradle plugin, `app.config.js` | Automatic network traces instrument every OkHttp/URLConnection call in the app, including third-party libraries. Mapbox tile requests encode the viewed map area in the URL path, so Performance may record an approximate area the player looked at. Not observed yet; check the Performance console's network list in task 8. Fix if confirmed: `firebasePerformance { instrumentationEnabled false }` or URL-pattern review. | file (task 8 / manager) |
| SR-3 | Medium | PRIV02 | `lib/analyticsCore.js` | Consent is stored per device, not per player. A second player signing in on the same phone inherits the first player's choice. A consequence of asking at launch, before sign-in. | file (manager) |
| SR-4 | Low | PRIV02 | `lib/analytics.js` | A consenting player on a dev build sends Analytics too (Crashlytics is off in dev). Only affects internal testers; pollutes data slightly. | accept (noted) |

### Prioritized Remediation Queue

1. SR-1: before the beta build ships (store compliance).
2. SR-2: during task 8 device verification.
3. SR-3: manager decision; per-player keying would mean asking after sign-in.

### Verification Evidence

- Native defaults: merged release manifest (`gradlew :app:processReleaseMainManifest`): all `firebase_analytics_*`, `google_analytics_*`, `firebase_performance_*` collection values `false`; 0 AD_ID / ADSERVICES permissions after `blockedPermissions`.
- Gate and parameter stripping: `lib/__tests__/analytics.test.js` (28 tests), mutation run removing the gate fails 4 tests.
- Render check of the consent prompt: nothing sent before a choice.

### Applied Fixes and Filed Work Items

- Applied during validation (not a scan auto-fix): blocked the three advertising-ID permissions that `play-services-measurement` adds (`app.config.js`, test in `analyticsConfig.test.js`).
- Filed: SR-1..SR-3 to the manager in the hand-off; no issue tracker is configured.

### Accepted / Deferred / Blocked

- SR-4 accepted: limited to internal dev builds.
- SR-2 deferred to task 8 (needs a device).

### Compliance Control Mapping

- Not required for this issue. GDPR-style opt-in is the design intent (Release blocker 6); SR-1 is the Play Data safety obligation.

### Run Metadata

- Date 2026-12-22; base commit `62ad662`, uncommitted working tree. Skills loaded: threat-surface-classification, secrets-in-code-check, privacy-and-pii-review, finding-disposition, security-review-results-structure; no load errors; auto-fix cap not reached (0).

## Implementation Quality Checkpoints

- QUALITY CHECK FAILURE Q1, RESOLVED: the new Profile row hardcoded `#F2EEE6` / `#5C6068` (copied from the neighbouring alliance-chat row). Both rows now use `colors.bone` / `colors.slate` from `lib/theme.js`; the values are identical, so nothing looks different.
- QUALITY CHECK FAILURE Q2, RESOLVED: `'granted'` was a magic string in `ProfileScreen.js`. `lib/analytics.js` now re-exports `CONSENT_GRANTED` / `CONSENT_DENIED` from the core.
- QUALITY CHECK FAILURE Q3, RESOLVED: the usage-analytics row duplicated the alliance-chat row's markup. Both use one `SettingsToggleRow`, which also gives the alliance-chat row `accessibilityRole="switch"` and a checked state.
- Q4, no change: `createAnalytics` is a ~130-line factory of small inner functions, none over 30 lines and none nested deeper than two levels. Splitting it would scatter the shared consent state.
- Q5, no change: the consent modal's backdrop and card styles resemble `NotifPrimeModal`, but the button layouts differ (two equal buttons as opposed to button plus link). There are only two such prompts, so no shared component was introduced.
- Architecture: one SDK owner (`lib/analytics.js`, enforced by test); decisions in an import-free core with injected SDK and storage; no circular imports (`navigation.js` imports `analytics.js`, which does not import navigation). No hardcoded URLs, keys or config values were added. Every new file is under 200 lines.
- Re-checked after the fixes: `npx jest` 25 suites / 795 tests pass; `expo export --platform android` exit 0. The first re-run of the scratch probes failed (1 of 2). Cause: with a cold Babel cache, the consent probe exceeded Jest's default 5000 ms limit while loading the app modules. Reproduced with `--no-cache`; it is a harness problem, not the app. After raising the probe limit to 60 s, both probes pass with `--no-cache` (exit 0), and 5 cached re-runs all exit 0.
- UI baseline (DESIGN.md): card is Ink 2 with a hairline-strong border and square corners; the primary button uses Claim Red Button `#B63B1F` with a Bone Geist Mono label; the secondary button is Ink 2 with a hairline-strong border; body text is Instrument Sans 13, sentence case; the label is Geist Mono 11, uppercase, Slate 2; both buttons are at least 48dp. No rendered screenshot: no device (task 8).

## Traceability

Requirement source: the delegation ledger work list in `docs/evidence/firebase-analytics-fully-delegate-aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f-evidence.md` (tasks 1-7). There is no feature spec, RFC or issue; the technical-design source is the same ledger plus the existing patterns (`lib/crashReporting.js` single owner, lifecycle components, `PROJECT_STATE.md` decision log). Device-level proof is task 8 by the ledger's design; rows below say where runtime proof on a phone is still owed.

### Feature requirement matrix

| Requirement | Implemented in | Proof | Status |
|---|---|---|---|
| 1a Analytics package added | `package.json` | `analyticsConfig.test.js` "includes Analytics and Performance"; `npm ls` exit 0 | Met |
| 1b Perf package added | `package.json` | same test; `npm ls` | Met |
| 1c Single Firebase version: app | `package.json` 23.8.8 | "pins every @react-native-firebase package to one exact version" + "installed packages match" | Met |
| 1c ... messaging | `package.json` 23.8.8 | same | Met |
| 1c ... crashlytics | `package.json` 23.8.8 | same | Met |
| 1c ... analytics | `package.json` 23.8.8 | same | Met |
| 1c ... perf | `package.json` 23.8.8 | same | Met |
| 1d Perf Gradle plugin in prebuild output | `app.config.js` plugin | `expo prebuild` exit 0: `perf-plugin:2.0.2` classpath, `com.google.firebase.firebase-perf` applied; config test | Met |
| 2a Analytics off until consent (native default) | `firebase.json` | merged release manifest `firebase_analytics_collection_enabled=false`; config test | Met |
| 2b Off until consent (runtime gate) | `lib/analyticsCore.js` | `analytics.test.js` "startup with no recorded choice", "a stored denial"; mutation run; render probe | Met |
| 2c Persisted choice: granted | `analyticsCore.setConsent` + AsyncStorage | "persists the choice and survives a restart"; render probe `STORED granted` | Met |
| 2c Persisted choice: denied | same | "keeps everything off across a restart"; "clears the user id, turns everything off..." stores `denied` | Met |
| 2c Persisted choice: none yet (Back) | `AnalyticsConsentModal` | code path (`onRequestClose` hides only); "startup with no recorded choice" | Met (Back press on device: task 8) |
| 2d Way to give consent: launch prompt | `components/AnalyticsConsentModal.js`, `App.js` | render probe: visible first launch, Allow -> granted, hidden | Met (visual on device: task 8) |
| 2e Way to change it: Profile toggle | `screens/ProfileScreen.js` `UsageAnalyticsToggleRow` | uses the tested `setAnalyticsConsent` / subscribe; export bundle builds | Met (tap on device: task 8) |
| 2f Withdrawal deletes local data | `analyticsCore.apply` | "clears the user id, turns everything off and deletes local analytics data" | Met |
| 2g Crashlytics unchanged | `firebase.json` has no `crashlytics_*` | config test; merged manifest Crashlytics entry is the library default; `crashReporting.test.js` and `crashTestBuild.test.js` still pass | Met |
| 2h Strings: en | `locales/en.json` | "every consent string exists in every locale" | Met |
| 2h Strings: ru | `locales/ru.json` | same | Met |
| 3a `lib/analytics.js` wrapper, sole SDK owner | `lib/analytics.js` | "only lib/analytics.js imports the Analytics and Performance SDKs" | Met |
| 3b Event list in docs/ | `docs/analytics-events.md` | "every event in the code is documented..." and "the doc lists no event the code does not have" | Met |
| 3c Unit tests | `lib/__tests__/analytics.test.js`, `analyticsConfig.test.js` | 28 + 20 tests pass in `npx jest` (795 total) | Met |
| 4a Screen views from NavigationContainer | `App.js` `onReady`/`onStateChange`, `lib/navigation.js` | wiring test; navigation probe | Met |
| 4b Nested route | `activeRouteName` | 3 unit tests; real React Navigation probe -> `Map` after `replace('MainTabs')` | Met |
| 4c Change-only | `trackScreen` | "are sent only when the screen changes"; probe shows duplicate `Activity` change collapsed | Met |
| 4d Auto screen reporting off | `firebase.json` | merged manifest `google_analytics_automatic_screen_reporting_enabled=false` | Met |
| 5a Clerk user id set when signed in | `components/AnalyticsLifecycle.js` | lifecycle probe `setUserId user_2abc`; "is set on sign-in and cleared on sign-out" | Met |
| 5b Cleared on sign-out | same | lifecycle probe `setUserId null` | Met |
| 5c Next player on same device gets own id | same | lifecycle probe `setUserId user_9xyz` | Met |
| 6 onboarding_complete | `OnboardingScreen.js` after server `has_onboarded` | catalog/call-site tests | Met in code; DebugView: task 8 |
| 6 claim_start | `MapScreen.js` after `startClaim` ok | same | Met in code; DebugView: task 8 |
| 6 claim_complete | `ClaimSuccessScreen.js` after server completion, first time only (both paths) | same | Met in code; DebugView: task 8 |
| 6 contest_start | `MapScreen.js` after `startContest` ok | same | Met in code; DebugView: task 8 |
| 6 defend_start | `DefenderAcceptScreen.js` after `postDefend` ok | same | Met in code; DebugView: task 8 |
| 6 contest_result | `ActiveClaimScreen.js` on the server's resolved envelope | same | Met in code; DebugView: task 8 |
| 6 push_open (background, cold) | `FcmLifecycle.js` effects 4 and 5 | same; cold path waits for `initAnalytics()` | Met in code; DebugView: task 8 |
| 6 share | `CommandPostScreen.js` Week in Review | same | Met in code; DebugView: task 8 |
| 6 Daily reward: report only | none (feature absent) | recorded in `docs/analytics-events.md` "Not instrumented" | Met (report) |
| 7a Performance: automatic traces only | `lib/analytics.js` (no trace API used) | "no custom Performance traces" test | Met; console data: task 8 |
| 7b Consent scope question to manager | default: same consent | `PROJECT_STATE.md` decision row; hand-off message | Met (question raised; decision open) |
| Docs: PROJECT_STATE.md updated | technology table + 2 decision rows | diff | Met |
| Platform: Android | all of the above | | Met |
| Platform: iOS | not in scope ("Android app") | `firebase.json` also applies on iOS, but nothing was built or verified for iOS | Excluded (out of scope) |

### Technical design matrix

| Design commitment | Where | Proof | Status |
|---|---|---|---|
| Follow `crashReporting.js` single-owner pattern | `lib/analytics.js` | single-importer test | Met |
| Swallow every SDK failure | `analyticsCore` `call()` | "an SDK failure is swallowed", "a synchronous SDK throw is swallowed too" | Met |
| Backend stays authoritative (project rule 2) | events placed after server confirmation; nothing reads analytics | call-site review in the event table above | Met |
| No secrets logged/committed (project rule 3) | secrets scan | Security Review: Pass | Met |
| Lifecycle component pattern for user id | `AnalyticsLifecycle` mirrors `CrashReportingLifecycle` | lifecycle probe | Met |
| Design system for new UI | `AnalyticsConsentModal`, `SettingsToggleRow` | Quality checkpoints (UI baseline); visual on device: task 8 | Met in code |

Deviations, all intentional:
- Advertising-ID permissions blocked in `app.config.js`. This was not in the ledger; it follows from "collect nothing until consent" and the ADID-off setting. It is tested and verified in the merged manifest.
- `share` has no `method` parameter, because Android does not report the target app.
- Booleans are sent as strings.

Result: no `Partial` or `Unmet` rows. Rows that still need phone proof are owned by task 8.

### Feedback verification

No human feedback has been received for this run. Checked: this conversation (manager instruction only), the delegation record's Feedback History ("No feedback received yet"), and this record. There is no PR or issue surface. totalFeedbackItems: 0.

## Architecture Update

- `PROJECT_STATE.md` technology table: the push row now says 23.8.8 pinned, and a new "Analytics + performance" row was added (owner files, consent model, status "not yet confirmed on a phone").
- `PROJECT_STATE.md` decision log: two rows, "Analytics and Performance are opt-in, one consent for both" (with the blocked advertising-ID permissions) and "Analytics events go through a catalog".
- Delta-vocabulary grep on the added lines: no matches.

## Evidence Quality Review

- Verified claims: every Validation Results row comes from a command whose exit status was read. The tested revision is the uncommitted working tree on `feature/firebase-analytics` (base `62ad662`); the full app suite was re-run after the last code edit (quality fixes): 25 suites / 795 tests, exit 0.
- Not proven here, and owned by task 8: the prompt and Profile row as rendered on a phone, events arriving in DebugView, Performance console data, the next-launch behaviour of Perf on Android after consent, and the SR-2 network-URL check. Without these, "Analytics works in Firebase" is not yet claimed.
- Not run: the backend suite (environment: no `.env.test`, no Docker). The change has no backend files.
- Open decisions for the manager: Perf consent scope (task 7), SR-1 Play Data safety, SR-3 per-device consent.
- Recommendation: ready for the manager's review of diff, tests and prebuild (the gate named in the delegation ledger). Not ready to ship until task 8 passes.

## Submission

- Review surface: uncommitted changes in the `dominia-main-crashlytics` worktree on `feature/firebase-analytics`; no remote. The changes were not committed, following this job's conversational-mode rule; the manager's ledger line "work committed" is left for the manager. Suggested commit message: `Add Firebase Analytics (consent-gated) and Performance Monitoring`.
- Not part of this change: `docs/evidence/firebase-analytics-fully-delegate-...` (the manager's record, untracked) and `android/` (generated by prebuild, git-ignored).
- Scratch: `FRAIM-temp/388c0812-2d37-40b7-a96c-4e818f13369a` held the navigation, consent and lifecycle probes, the Gradle and jest logs, and the edit scripts. Their results are recorded in this document; the files are removed at submission, so "scratch" references above are historical. Cleanup result: `cleanup-scratch.js` returned `removed` (exit 0).

## Feedback History

No feedback received yet.

## Iteration 2

Date 2026-12-22. Same worktree and branch, base `62ad662`, still uncommitted. Source: Mandy's final decisions a-f, the exact English text, and corrections 2-5 from the iteration-2 brief. This section supersedes iteration-1 rows 2c-2e, 2h, 5a-5c and the "launch prompt" design above.

### Changes

- Consent screen rebuilt as a stack screen, `screens/AnalyticsConsentScreen.js` (route `AnalyticsConsent` in `App.js`). `components/AnalyticsConsentModal.js` was deleted. The screen is reached only through `enterMainTabs` (`lib/navigation.js`), called by AuthGate for an onboarded player and at the end of onboarding, so it shows after sign-in and onboarding and before the map. Allow and Don't allow are stored. Android Back stores nothing (`dismissPrompt`, session only), opens the map, and the screen asks again next launch. Both answers are one `Answer` component (secondary style, 48dp, no `textTransform`).
- `screens/SignInScreen.js` (email sign-in) and `screens/ForgotPasswordScreen.js` used to open `MainTabs` directly. They now open `AuthGate`, like the existing `routeAfterAuth` path, so they cannot skip the consent screen or the user-id step. **This is a behaviour change:** an existing player who has not finished onboarding now goes to onboarding instead of the map.
- Profile > Privacy: a new section (`SectionRule` "Privacy" + `components/PrivacySettingsSection.js`) with the toggle, the description, and a "Privacy policy" link row. `components/SettingsRows.js` holds the shared ON/OFF row (it reuses `profile.on` / `profile.off`) and the link row. The alliance-chat row uses the shared row too. The iteration-1 `UsageAnalyticsToggleRow` was removed.
- Privacy link: one setting, `EXPO_PUBLIC_PRIVACY_POLICY_URL`, read only by `lib/privacyPolicy.js`. Not set, empty or not `https://` means both links are hidden. No URL is set anywhere. I used an `EXPO_PUBLIC_` variable, not `app.config.js` `extra`, because reading `extra` needs `expo-constants`, which is not a direct dependency. Every other build setting in this app is an `EXPO_PUBLIC_` variable.
- Locales: `analyticsConsent.{label,title,body1,body2,body3,privacyLink,allow,decline}` and `privacySettings.{heading,usageData,usageDataDescription,privacyLink}`, with the exact text. In `ru.json` the values are English, and each block carries `"_needsTranslation": true`, which nothing renders. A test checks that no source file reads the marker. `profile.usageAnalytics` and the old `analyticsConsent` text are removed from both locales.
- User id (correction 4): set on AuthGate's success path, after the `players` lookup and before it opens onboarding, the consent screen or the map. It is not set for a session mismatch or a failed check. `components/AnalyticsLifecycle.js` now only clears it, on sign-out or when a different Clerk account becomes active (`syncSignedInUser`).
- Parameter values (correction 5): strings must match `^[a-z0-9_]{1,40}$`, otherwise they are sent as `other`. Booleans are kept (sent as `'true'`/`'false'`). Everything else is dropped. The iteration-1 cut at 100 characters is gone.
- Events (corrections 2, 3): `onboarding_signup_started`, `onboarding_auth_completed`, `onboarding_email_verification_sent` (`method`) are direct `logEvent` calls next to the existing `logDebug` calls in SignInScreen. `onboarding_step` (`step` = intro / how_it_works / permissions / home_pin / ready) fires when each step shows. `claim_fail` (`stage`, `reason` from `CLAIM_FAIL_REASONS`, else `unknown`) fires at the startClaim failure in MapScreen and both completeClaim failure paths in ClaimSuccessScreen. There are now 13 events.
- Phone test flag: EAS profile `analytics-test` (extends `preview`, env `EXPO_PUBLIC_ANALYTICS_TEST_CONSENT=1`). `lib/analytics.js` passes `testConsent` to the core, which grants consent at startup without storing it.
- Tests: the jest config now has two projects. `unit` is the old node config. `ui` uses the installed `jest-expo/android` preset with `babel-preset-expo`, for `*.ui.test.js`. No dependency was added. New: `analyticsConsentScreen.ui.test.js`, `privacySettings.ui.test.js` (real `lib/analytics.js` and core, only the native SDKs faked), and `authGateAnalytics.ui.test.js`. `analytics.test.js` and `analyticsConfig.test.js` were extended.
- Docs: `docs/analytics-events.md` was rewritten (consent model, Perf-disable timing, naming and value rules, open daily reward, privacy link), and `PROJECT_STATE.md` was updated.

### Perf-disable timing (decision e)

On Android it takes effect immediately for anything not yet sent. Source chain:
- `node_modules/@react-native-firebase/perf/lib/index.js` lines 79-85: the `dataCollectionEnabled` setter calls `native.setPerformanceCollectionEnabled`.
- From there `android/src/main/java/io/invertase/firebase/perf/UniversalFirebasePerfModule.java` lines 62-66 calls `FirebasePerformance.setPerformanceCollectionEnabled`.
- In `com.google.firebase:firebase-perf:22.0.4` (the version in BoM 34.10.0, which RNFB 23.8.8 pins), this writes the device-cache flag at once (`ConfigResolver.setIsPerformanceCollectionEnabled` -> `DeviceCacheManager.setValue`). `TransportManager` checks `ConfigResolver.isPerformanceMonitoringEnabled()` before each dispatch and logs "Performance collection is not enabled, dropping %s".

I read this with `javap` on the AAR in the local Gradle cache, not in published docs. Not yet seen on a phone.

### Validation

| Check | Result |
|---|---|
| `npm test` (full, worktree), 2026-12-22T11:54:39Z | Exit 0: 28 suites, 866 tests (iteration 1: 25 / 795) |
| Mutation: remove `resetData` on withdrawal | `privacySettings.ui.test.js` fails 1 test |
| Mutation: set the user id before AuthGate's lookup | `authGateAnalytics.ui.test.js` fails 3 tests |
| Consent screen double tap | Found by the new test (both answers registered); fixed with a ref guard |
| `npx expo export --platform android` (to a temp dir) | Exit 0, Hermes bundle 6.31 MB |
| On-phone build, RootErrorBoundary test | Not run: later tasks, by instruction |

### Open for the manager

- Text not written. Questions: accessibility labels beyond the visible text (none were added; the screen and rows use their visible text), and any error message if saving the choice fails (none is shown; the choice is still applied for the session).
- Casing: "Your choice" and "Privacy" use the existing label and section-heading styles, which uppercase them on screen (`textTransform`, as DESIGN.md requires for labels and as every Profile section does). The strings themselves are exact. Only the two answers are required not to be uppercased, and they are not. Please confirm, or ask for sentence case on the label and heading.
- Because the consent screen comes after onboarding, the sign-up funnel and onboarding events are dropped on every first install. They are sent only on a phone that has already consented, or in the `analytics-test` build. Nothing is buffered.
- Daily reward: the feature does not exist. Still open.
- Russian translation of the 12 strings; the privacy policy URL; the earlier SR-1 (Play Data safety) and SR-2 (Perf network URLs).
- Scratch left behind: `E:\tmp-perf-aar` (an extracted public firebase-perf AAR, used for `javap`). Deleting it was blocked by the sandbox; it is safe to delete.

## Iteration 3

Correction from Mandy: close the user-id gap for new players. Everything else in iteration 2 was accepted.

- `screens/OnboardingScreen.js`: after `patchMe({ has_onboarded: true })` succeeds and before `enterMainTabs`, it calls `setAnalyticsUser(clerkUserId)`. `clerkUserId` is the Clerk `userId` from `useAuth`; no email, username or location is used. AuthGate stays the other setter, and `AnalyticsLifecycle` still clears the id on sign-out or account change.
- New `lib/__tests__/onboardingAnalyticsUser.ui.test.js` renders the real OnboardingScreen and walks all five steps. It checks four things:
  - No id is set on any step.
  - At the end the order is patchMe(has_onboarded) -> setAnalyticsUser('user_2abc') -> enterMainTabs.
  - A failed save sets no id and does not open the map.
  - Only AuthGate and OnboardingScreen set the id (once in OnboardingScreen); SignIn and Username never do.
- Mutation check: moving the call to the start of `onNext` fails 3 of the 4 tests.
- Full `npm test`: exit 0, 29 suites, 870 tests.
- `docs/analytics-events.md` "User id" now describes both setters. The "user id gap" open item was removed there and from the Iteration 2 list above.

## RootErrorBoundary test (Release blocker 3)

- Added `components/__tests__/RootErrorBoundary.ui.test.js`, collected by the `ui` jest project. It renders the real `components/RootErrorBoundary.js` around a child that throws. Mocks: `../../i18n` (an English i18next instance built from `locales/en.json`), `../../lib/crashReporting` (`recordRenderError`), and `SafeAreaView` (a plain View). React's expected `console.error` output is silenced inside the test only.
- Its three tests:
  1. The fallback screen shows `errorBoundary.label/title/body1/body2/restart`, resolved through i18n with no hard-coded copy, and the button is labelled `errorBoundary.restart`.
  2. `recordRenderError` is called once, with the thrown Error object itself and a component-stack string that names the child.
  3. After the child stops throwing, pressing the button (`onRestart`) renders the children again, with no second report.
- `RootErrorBoundary.js` is unchanged: the test exposed no bug.
- Mutations, each restored afterwards (`git status` shows the file unmodified):
  - `onRestart` made a no-op: 1 of 3 tests fails (Restart).
  - `componentStack` dropped from `recordRenderError`: 1 of 3 tests fails (recordRenderError).
- Full `npm test` (2026-12-22T12:04:20Z): exit 0, 30 suites, 873 tests.

## Iteration 4: consent screen on first app open

Mandy's decision: show the consent screen on first app open, before sign-in, so the sign-up and onboarding events can be measured for players who allow it. This replaces "after sign-in and onboarding". She also approved:
- the sign-in route change through AuthGate;
- the house-style capitals on "Your choice" and "Privacy";
- no extra accessibility labels and no save-failure message.

### Changes

- `components/AuthGate.js` (the first route): it first awaits `shouldAskAnalyticsConsent()`.
  - With no stored choice (and no Back this launch), it replaces itself with `AnalyticsConsent`.
  - Otherwise it sets `consentChecked`. Both of its routing effects (Welcome, and the onboarding check) wait for `consentChecked`.
  - The has_onboarded branch is back to `navigation.replace('MainTabs')`.
- `screens/AnalyticsConsentScreen.js`: Allow, Don't allow and Back now all `replace('AuthGate')`, which continues the normal start flow (Welcome, Username, Onboarding or the map). The text, the buttons and the Back behaviour are unchanged.
- `lib/navigation.js`: `enterMainTabs` was removed, since it would only have been `replace('MainTabs')`.
- `screens/OnboardingScreen.js`: back to `navigation.replace('MainTabs')`. The user-id call from iteration 3 is unchanged.
- `screens/SignInScreen.js` and `screens/ForgotPasswordScreen.js`: comment wording only (they still go through AuthGate).
- `App.js` is unchanged: `initialRouteName` is still `AuthGate`.
- Cold-start push needed no code change. `navigateToAfterAuthGate` waits for a root `state` change that puts `MainTabs` on top, and that still happens after AuthGate -> AnalyticsConsent -> AuthGate -> MainTabs.
- Tests:
  - Updated `analyticsConsentScreen.ui.test.js`: answers and Back go to AuthGate.
  - Rewrote `authGateAnalytics.ui.test.js`:
    - First open with no choice (signed out, or signed in and onboarded) opens only the consent screen. There is no Welcome, no onboarding check and no user id.
    - Nothing routes while the stored choice is being read.
    - With a choice stored, AuthGate routes as before.
  - Updated `onboardingAnalyticsUser.ui.test.js` (replace('MainTabs')).
  - Rewrote the `analyticsConfig.test.js` placement checks:
    - AuthGate is the only route to the consent screen.
    - Every way out of the consent screen goes to AuthGate.
    - AuthGate holds both routing effects for the check.
    - `enterMainTabs` is gone.
    - The sign-in screens never open the map directly.
  - New `pushColdStartConsent.ui.test.js`: the real React Navigation native stack and bottom tabs, the real AuthGate, the real consent screen and the real `lib/navigation.js`. The push target (a stack route with params, and a tab) is reached after Allow, after Don't allow, after Back, and with a stored choice. It is held behind the consent screen until then.
  - New `funnelAfterConsent.ui.test.js`: the real `lib/analytics.js`, consent screen, SignInScreen and OnboardingScreen, with phone storage kept across relaunches.
    - After Allow, Google sign-up sends `onboarding_signup_started` and `onboarding_auth_completed` (`method: google`), and onboarding sends `onboarding_step` (`intro`).
    - After Back, nothing is sent, and nothing is sent after a later Allow either.
    - After Back, nothing is stored and the next launch asks again.
- Docs: `docs/analytics-events.md` (the consent model, the user id and the funnel note) and `PROJECT_STATE.md` were updated.

### Validation

| Check | Result |
|---|---|
| Full `npm test`, 2026-12-22T14:47:10Z | Exit 0: 32 suites, 884 tests |
| Mutation: AuthGate first-open gate removed (`setConsentChecked(true)` regardless of `ask`) | 8 tests fail: both first-open cases in `authGateAnalytics.ui.test.js`, 4 of 5 in `pushColdStartConsent.ui.test.js` (the consent screen is never shown), and 2 source checks in `analyticsConfig.test.js`; restored and checked with `cmp` |

## Task 8: on-phone verification (analytics-device-verify)

Phone: Nothing A015 (adb `00116646P002225`), Android 16. Code: `dc361cd` on `feature/firebase-analytics`; nothing committed in this task. Times are the phone's (IST).

### Build and install

- No prebuild was needed. `android/` had been generated after the last change to `app.config.js` and `firebase.json`, and it already applies `com.google.firebase.firebase-perf`, Crashlytics and google-services, and removes the AD_ID permissions.
- Build: `android\gradlew.bat assembleRelease --max-workers=2`, with `GRADLE_USER_HOME=E:\gradle`, `ANDROID_HOME=E:\Android\Sdk` and `JAVA_HOME`=Temurin 17. Normal `.env`, which sets only the Clerk, Mapbox and Supabase public keys, so no `EXPO_PUBLIC_ANALYTICS_TEST_CONSENT`. Result: BUILD SUCCESSFUL in 1h 4m 47s, exit 0. No mirror init script was needed.
- APK: `android/app/build/outputs/apk/release/app-release.apk`, signed with the project's `android/app/debug.keystore` (the release config generated by `expo prebuild`). Certificate SHA-256 `fac61745…3b9c` is the same as the build already on the phone (the 2026-12-21 Crashlytics build), checked with `apksigner verify --print-certs` on both.
- `adb install -r`: Success, installed as an update (lastUpdateTime 2026-12-22 21:56:48). The app data was kept and **not** cleared, because I did not freshly install the app. That build had never stored a consent choice, so the consent screen was due.

### Observations (redacted Firebase Analytics logcat, debug mode on)

```
21:57:04.074 I/FA  App measurement disabled by setAnalyticsCollectionEnabled(false)
21:57:04.451 V/FA  Setting storage consent(FE): source=API,ad_storage=denied,analytics_storage=denied
21:57:04.467 D/FA  Setting app measurement enabled (FE): false
21:57:09.343 V/FA  Setting storage consent(FE): source=API,ad_storage=denied,analytics_storage=granted   <- Allow
21:57:09.348 V/FA  Logging screen view with name, class: AnalyticsConsent, AnalyticsConsent
21:57:09.358 V/FA  Logging screen view with name, class: AuthGate, AuthGate
21:57:09.369 D/FA  Setting app measurement enabled (FE): true
21:57:09.404 D/FA  Recording app launch after enabling measurement for the first time (FE)
21:57:10.068 V/FA-SVC  Setting user property: user_id(_id), user_<redacted>   <- after AuthGate's players lookup (ended 21:57:10.012)
21:57:10.084 V/FA  Logging screen view with name, class: Map, Map
21:57:10.427 V/FA-SVC  Gms url request successful. app: com.nish_s.dominia, GOOGLE_ANALYTICS / upload 204
21:57:21.895 V/FA  Logging screen view ... Activity      (upload 204 at 21:57:22)
21:57:28.455 V/FA  Logging screen view ... Alliance      (upload 204 at 21:57:29)
21:57:42.843 V/FA  Logging screen view ... Profile       (upload 204 at 21:57:43)
21:57:50.600 V/FA  Logging screen view ... Activity      (upload 204 at 21:57:51)
21:59:37.946 V/FA  Logging screen view ... Profile       (upload 204 at 21:59:38)
22:00:15.131 V/FA  Setting storage consent(FE): source=API,ad_storage=denied,analytics_storage=denied   <- Profile > Privacy switched off
22:00:15.153 D/FA  Resetting analytics data (FE)
22:00:15.153 D/FA  Setting app measurement enabled (FE): false
22:00:15.184 V/FA-SVC  Reset analytics data. app, records: com.nish_s.dominia, 12
(no FA line at all for the app from 22:00:21 on, while switching Activity -> Alliance -> Profile at 22:00:30-22:00:44)
```

1. **Before consent:** collection was off from startup. Measurement was disabled by the app's call, and consent mode was denied for analytics and ads. No Dominia upload happened before Allow; the first `app: com.nish_s.dominia, GOOGLE_ANALYTICS` request is at 21:57:10.
2. **Consent screen first:** the consent screen was on screen when Allow registered. At the moment consent was granted, the current route was `AnalyticsConsent`, logged as the first `screen_view`, then `AuthGate`, then `Map`. **I have no screenshot of it.** The tap on Allow at 21:57:09 was not an adb tap from me. I launched with `adb shell monkey -p com.nish_s.dominia -c android.intent.category.LAUNCHER 1`, which can also inject one random event. The tab changes at 21:57:21-21:57:50 that followed were not mine either, and every tab change in the code needs a tap, so someone was most likely using the phone. Once a choice is stored, the screen does not show again, so a screenshot needs the app data cleared (manager approval) or a fresh install.
3. **After Allow:** screen views for Map, Activity, Alliance and Profile were logged and uploaded (HTTP 204). The Clerk user id (opaque `user_…`) was set right after AuthGate's lookup. No custom events were sent: no claim, contest or share was done, by instruction, and no `push_open` was logged.
4. **Switch off in Profile > Privacy** (my tap at 22:00:15): consent was denied, measurement disabled, and local data reset (12 records on the service side). Then, across three tab changes, no Analytics line was logged for the app.
5. **Performance:** not observable in logcat. Firebase Performance writes to logcat only when the app's manifest sets `firebase_performance_logcat_enabled=true`. That needs a project change, which this task did not allow, and `setprop log.tag.FirebasePerformance` is not enough. The app-start trace, network traces and the switch-off timing were therefore **not verified on the device**. Check them in the Performance console instead.
6. **Minor finding:** every screen view prints the React Native Firebase warning "This method is deprecated (as well as all React Native Firebase namespaced API)…". It is harmless today but should be checked before the next RNFB major version.

### Firebase console

- The shared browser opened `console.firebase.google.com/project/dominia-prod`, which redirected to the Google sign-in page. **Stopped there, as instructed.** The manager must sign in to the FRAIM browser window. Nothing was typed and the browser was left open.
- After sign-in, check:
  - Analytics > DebugView: the device should show `first_open`, `session_start` and `screen_view` for AnalyticsConsent, AuthGate, Map, Activity, Alliance and Profile between 21:57:09 and 21:59:38 IST on 2026-12-22.
  - Performance: app-start and network-request traces from that window. These can take hours to appear.
  - SR-2: whether the network list shows Mapbox tile URLs (`api.mapbox.com/...`).

### Screenshots

- `docs/evidence/firebase-analytics-device/profile-privacy-on.png`: Profile > Privacy, switch ON. Cropped to the section; the username at the top of Profile is cut off.
- `docs/evidence/firebase-analytics-device/profile-privacy-off.png`: the same row after switching off.

### State left on the phone

- The new release build is installed. Usage and performance data is **OFF** (stored "denied"), so the consent screen will not show again.
- Debug properties are still set: `debug.firebase.analytics.app=com.nish_s.dominia` and the log tags. Undo with `adb shell setprop debug.firebase.analytics.app .none.`.

### EAS commands (not run; for when the vaish2905 account has access to the project)

```
npx eas-cli@latest login                    # as vaish2905
npx eas-cli@latest whoami
npx eas-cli@latest project:info             # confirms access to projectId a102d35e-f0f0-4753-8a80-a7d6b438bcaf
npx eas-cli@latest env:list --environment preview   # names only; needs the EXPO_PUBLIC_* keys and GOOGLE_SERVICES_JSON (file)
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile analytics-test   # consent granted at startup; testers only
```
