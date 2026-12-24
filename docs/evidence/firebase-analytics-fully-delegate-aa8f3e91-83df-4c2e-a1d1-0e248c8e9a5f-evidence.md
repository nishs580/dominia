---
artifactKind: work-evidence
runId: aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f
containsFeedback: true
date: 2026-12-22
updatedAt: 2026-12-22
---

# fully-delegate — Firebase Analytics and Performance Monitoring

## Summary

- Request and intended outcome: add Firebase Analytics and Performance Monitoring to the Dominia Android app. Analytics collects nothing until the player consents (Release blocker 6). Release priority 2 of 10, target 8 January.
- Deliverables and review surface: local branch `feature/firebase-analytics` (from `62ad662`) in the `dominia-main-crashlytics` worktree. There is no remote, so there is no PR.
- Current status: code approved and committed (`dc361cd`, evidence `5041ce8`); task 8 closed, with DebugView and Performance verified by the manager.
- Scratch root: `FRAIM-temp/aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f`

## Delegation ledger

| Task | Persona | Job | Depends on | Gate |
|---|---|---|---|---|
| analytics-impl (tasks 1-7) | swen | feature-implementation | none | Manager review of diff, tests and prebuild |
| error-boundary-test (Release blocker 3) | swen | feature-implementation | analytics-impl (same branch, avoids clashes) | Manager reruns npm test and reads the test |
| analytics-device-verify (task 8) | swen | feature-implementation | analytics-impl | Manager review of DebugView and Performance evidence |

## Work List

- [x] 1. Packages and perf plugin, single Firebase version, Perf Gradle plugin in prebuild output
- [x] 2. Analytics off until consent, persisted choice, Crashlytics unchanged
- [x] 3. `lib/analytics.js` wrapper, event list in docs/, unit tests
- [x] 4. Screen views from NavigationContainer, nested route, change-only, auto screen reporting off
- [x] 5. Clerk user id after AuthGate, cleared on sign-out
- [x] 6. Core events (onboarding, claim, contest, defend, push open, share). Daily reward: does not exist in this copy; open with the manager's team
- [x] 7. Performance: automatic traces only, behind the same consent switch (manager decision)
- [x] 8. npm test, local release build on the phone, DebugView and Performance (verified by the manager), EAS commands
- [x] Release blocker 3: RootErrorBoundary Jest test (fallback and button shown, recordRenderError called, button restores the children)
- [x] PROJECT_STATE.md and event doc updated; code committed as `dc361cd` with approval. The task-8 evidence and screenshots are uncommitted, awaiting approval.

## Work Completed

Pre-work findings (manager side, 22 Dec):
- The worktree was clean on `feature/firebase-crashlytics` at `62ad662`. `feature/firebase-analytics` was created from it.
- No `firebase.json` exists, so Crashlytics uses SDK defaults.
- No "daily reward" feature exists in this copy. Daily challenges with rewards do exist (`screens/ActivityScreen.js`, `lib/challengesTodayApi.js`).
- At the start, `adb devices` listed no phone.

### Manager review: analytics-impl, iteration 1 (22 Dec)

Child run 388c0812 (Hub run 67c4fd84-69e8-4abb-9a23-691d4c6bca3c). The changes are uncommitted on `feature/firebase-analytics`.

Accepted as built: single version 23.8.8, perf plugin, `firebase.json` defaults (Crashlytics keys untouched), the event allow-list with parameter stripping, the doc and code sync test, change-only nested screen views, push-open kind only, share, defend start, contest result, the ad-ID permission block through `app.config.js`, and the sole-importer check (only `lib/analytics.js` imports the analytics or perf SDK).

Verdict: **correction needed**.
1. The brief was broken on user-facing text. The child added a consent modal, a Profile toggle, and en/ru strings. The manager said not to design the screen and to ask before writing any text.
2. Onboarding is incomplete. The three SignInScreen funnel points are not tracked, and OnboardingScreen has only a completion event, not its steps.
3. Claim failure with a reason code is missing.
4. The user id is set as soon as Clerk loads. The brief says after AuthGate has finished its checks.
5. Event parameter values are not limited to short codes (for example, push `kind` comes straight from the payload).
6. Interim decision, kept: Performance stays under the same consent switch until the manager answers. It must be one clearly named switch.

## Validation Results

| Check | Revision | Result | Evidence |
|---|---|---|---|
| `npm test` (manager rerun) | working tree on 62ad662 + child changes | 795/795 passed in 25 suites, exit 0 | manager console |
| Sole SDK importer grep | same | only `lib/analytics.js` | manager console |

## Feedback History

### Feedback Round 1 — 2026-12-22

- **Review surface**: Hub conversation
- **Reviewed revision**: uncommitted working tree on `62ad662` (analytics-impl, iteration 1)
- **Collected at**: 2026-12-22

#### Item 1 — Approve the iteration-1 corrections

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Thanks, agreed with the fixes, go ahead."
- **Resolution**: the corrections were sent to analytics-impl for iteration 2.

#### Item 2 — Performance consent

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Keep Performance behind the same consent switch until my team decides."
- **Resolution**: Performance stays on the analytics consent switch. It stays marked as pending the team's decision.

#### Item 3 — Consent scope

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Consent per phone is fine for now."
- **Resolution**: kept per device. It is recorded as an interim decision.

#### Item 4 — Open questions

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "I've sent the open questions to my team and will paste their answers here word for word when they reply."
- **Resolution**: answered in round 2, except the daily reward.

### Feedback Round 2 — 2026-12-22

- **Review surface**: Hub conversation
- **Reviewed revision**: uncommitted working tree on `62ad662` (analytics-impl, iteration 1; iteration 2 not yet returned)
- **Collected at**: 2026-12-22

#### Item 5 — Consent decisions and wording (Release blocker 6)

- **Reviewer**: manager, on the team's behalf. The team will check the text before public release.
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback** (summary; the full text is in the conversation and in the analytics-impl brief):
  - The screen shows once, after sign-in and onboarding and before the map opens, never during sign-in.
  - One switch controls Analytics and Performance together. It is off by default, and nothing is collected until the player taps Allow.
  - Crashlytics is not controlled by consent and stays as it is.
  - Consent is per phone for this release.
  - The player can change it at any time in Profile > Privacy, and switching off stops collection at once.
  - The daily reward is skipped and listed as open.
  - Exact English text is given for the consent screen ("Your choice" / "Help us improve Dominia" / three body paragraphs / "Read our privacy policy" / "Allow" and "Don't allow", same size and style) and for Profile > Privacy ("Usage and performance data" / description / "Privacy policy").
  - The privacy URL comes from one config value, and the link is hidden while it is empty. No invented URL.
  - Russian keys get the English text and are marked as needing translation. No machine translation.
  - No other wording without asking first.
  - The test-build consent flag is fine, with a test that no other build sets it.
  - Data safety needs no code.
  - No commit, push or EAS build without approval.
- **Resolution**: sent to analytics-impl for iteration 2. Correction 1 changes from "remove the prompt and toggle" to "rebuild them with this exact wording and placement".

#### Item 6 — New task: RootErrorBoundary test (Release blocker 3)

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Add the missing Jest test for components/RootErrorBoundary.js. It should render a child that throws and check three things: the fallback screen and its button appear; the error is passed to recordRenderError (mock the Crashlytics module); pressing the button shows the children again."
- **Resolution**: added as ledger task `error-boundary-test`. It runs after analytics-impl on the same branch so the two don't clash.

#### Item 7 — Commit policy

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Commits and pushes: don't commit, push or start an EAS build without my approval."
- **Resolution**: the work stays uncommitted until the manager approves. This replaces the original brief's "work is committed". Nobody commits, including MANDY.

### Feedback Round 3 — 2026-12-22

- **Review surface**: Hub conversation
- **Reviewed revision**: uncommitted working tree on `62ad662` (analytics-impl iteration 2 brief)
- **Collected at**: 2026-12-22

#### Item 8 — Confirmations

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "All good, thank you. Go ahead. 1. "Privacy" as the Profile section heading and the existing ON/OFF labels are fine. 2. Your Back button behaviour is fine: record nothing, keep collection off, and show the screen again at the next launch. 3. If Swen finds that Performance only stops at the next app start on Android, that's acceptable, as long as Analytics stops right away and the user id is cleared. Please report what Swen finds."
- **Resolution**: confirmed in the analytics-impl brief. Swen's finding on when Performance stops will be reported to the manager.

### Feedback Round 4 — 2026-12-22

- **Review surface**: Hub conversation
- **Reviewed revision**: uncommitted working tree on `62ad662`
- **Collected at**: 2026-12-22

#### Item 9 — Iteration 2 had not started

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "Is Swen running iteration 2 now? I don't see any code changes on the branch since 14:26. If Swen hasn't started, please start him on the analytics-impl iteration 2 brief."
- **Resolution**: confirmed. The last change was at 14:26, and updating the ledger had not relaunched the child. MANDY started Swen directly on the iteration-2 brief, then on iteration 3. Lesson: after reissuing a brief, check that the child is actually running.

## Manager review: analytics-impl, iterations 2 and 3

- Iteration 2: the consent screen route (`screens/AnalyticsConsentScreen.js`, through `enterMainTabs`), the Profile > Privacy section, the privacy URL from one env value (hidden while empty), the Russian keys with a `_needsTranslation` marker, the `analytics-test` eas profile, the sign-in funnel and onboarding step events, `claim_fail` with a mapped reason, the user id after AuthGate, and value clamping. The en.json wording matches the manager's text exactly (MANDY checked). Crashlytics is unchanged (`firebase.json` has no Crashlytics keys). Only `lib/analytics.js` imports the SDKs.
- Behaviour change: email sign-in and password reset now go through AuthGate, so the consent screen and the user id are not skipped. Flagged for the manager.
- Gap found by MANDY: a new player had no user id in the first session. Iteration 3 sets it at the end of onboarding, with a test.
- Performance switch-off timing (Swen, from the RNFB perf source and the compiled firebase-perf 22.0.4): the setting applies at once, and traces are dropped before sending. Not yet seen on a phone.
- Verdict: **accepted for synthesis** after iteration 3.
- Leftover scratch: `E:\tmp-perf-aar` (unpacked public perf SDK). Deleting it needs approval in this session, so it is reported to the manager instead.

| Check | Revision | Result |
|---|---|---|
| `npm test` (MANDY rerun, iteration 2) | working tree | 866/866 in 28 suites, exit 0 |
| `npm test` (MANDY rerun, iteration 3) | working tree | 870/870 in 29 suites, exit 0 |

## Manager review: error-boundary-test

- Added `components/__tests__/RootErrorBoundary.ui.test.js`. `components/RootErrorBoundary.js` is unchanged.
- It covers the three required checks: the fallback and Restart button appear (through i18n keys); `recordRenderError` gets the thrown error and a component stack; Restart shows the children again.
- Swen ran two temporary breaks to show the test can fail: a no-op `onRestart` fails 1 test, and dropping the component stack fails 1 test.
- Verdict: **accepted**.

| Check | Revision | Result |
|---|---|---|
| `npm test` (MANDY rerun) | working tree | 873/873 in 30 suites, exit 0 |
| `adb devices` before task 8 | n/a | no device attached. Task 8 is blocked until the phone is connected. |

### Feedback Round 5 — 2026-12-22

- **Review surface**: Hub conversation
- **Reviewed revision**: uncommitted working tree on `62ad662`
- **Collected at**: 2026-12-22

#### Item 10 — Answers and consent timing change

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "1. Sign-in route change: yes, acceptable. 2. Capitals: keep the house style. 3. No extra accessibility labels or save-failure message for now. 4. Please move the consent screen to first app open, before sign-in (shown once, same wording, same buttons, Back behaviour unchanged). That way the sign-up and onboarding events can be measured for players who allow it. The user id is still set only after AuthGate's checks. You can delete E:\tmp-perf-aar. When the change is done and tests pass, show me the result and I'll approve the commit."
- **Resolution**: done in Swen's iteration 4. AuthGate checks for a stored choice first and opens the consent screen when there is none. Every way out returns to AuthGate. `enterMainTabs` is removed. `App.js` is untouched by this round. MANDY reviewed the AuthGate diff and `analyticsCore` `shouldAsk`/`init`: storage errors are caught, and Back is dismissed for the session only, so AuthGate does not loop. Deleting `E:\tmp-perf-aar` was blocked by the harness ("system path protected from removal"). It was not retried, and the manager was asked to delete it.

| Check | Revision | Result |
|---|---|---|
| `npm test` (MANDY rerun, iteration 4) | working tree | 884/884 in 32 suites, exit 0 |
| Mutation (Swen): first-open gate removed | working tree | 8 tests fail, restored |

#### Approval — 2026-12-22

- **Reviewer**: manager
- **Approved revision**: uncommitted working tree on `62ad662` after iteration 4 (884/884 tests)
- **Decision and source**: "Approved. Commit everything on feature/firebase-analytics with the message "Add Firebase Analytics (consent-gated) and Performance Monitoring". Don't push." (Hub conversation)
- **Selected delivery action**: local commit only, no push. Task 8 follows once the phone is connected.

## Manager review: analytics-device-verify (task 8), first pass, 22 Dec

- Build: local release, `gradlew assembleRelease --max-workers=2`, BUILD SUCCESSFUL in 1h 4m 47s. MANDY watched the build log to the end and saw the APK timestamp change to 21:45.
- Install: `adb install -r` over the 21 Dec build, with matching signatures. App data was kept. MANDY saw the package's lastUpdateTime of 21:56:48.
- Logcat (Swen): collection is off and consent denied at startup. The first upload is at 21:57:10, after Allow. Screen views AnalyticsConsent → AuthGate → Map, then Activity, Alliance and Profile, uploaded with HTTP 204. The user id is set after AuthGate. Switching off at 22:00:15 denied consent, disabled collection and reset data, and later tab changes logged nothing.
- The Allow tap at 21:57:09 was not Swen's. Someone was probably using the phone. To be confirmed with the manager.
- Screenshots: `firebase-analytics-device/profile-privacy-on.png` and `-off.png`. MANDY checked the ON screenshot: no personal data.
- Not verified: a consent screen screenshot (needs app data cleared or a fresh install), Performance on the phone (no logcat output without a manifest flag), and DebugView/Performance in the console (needs a Google sign-in in the shared browser).
- EAS commands were written and not run.
- Status: **blocked on the manager** for the console sign-in, plus the other decisions.

#### Item 11 — Who tapped Allow at 21:57

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "That was me using the phone around 21:57. I [tapped Allow / opened tabs]"
- **Resolution**: the Allow tap at 21:57:09 and the tab changes that followed were the manager's, so it was a real player tap on the real consent screen. The bracketed part came through as a template. It is recorded verbatim and read as both actions. Task 8 is still blocked on the Firebase console sign-in and the consent-screenshot decision.

#### Item 12 — DebugView verified by the manager; task 8 closed

- **Reviewer**: manager
- **Received at**: 2026-12-22
- **Where**: conversation
- **Feedback**: "I checked Firebase myself. DebugView shows live screen_view events from the Nothing A015 and the user id from 21:57:10, with 0 errors. Debug mode on the phone is now off. Please finish the evidence file with this and close task 8. I'll check Performance tomorrow. No pushes."
- **Resolution**: task 8 is closed. DebugView is verified by the manager (screen_view events and the user id from 21:57:10, 0 errors). That matches the logcat record of the first upload at 21:57:10 after the manager tapped Allow. MANDY confirmed that `debug.firebase.analytics.app` reads `.none.` on the phone.

## Final status

| Item | Status |
|---|---|
| Tasks 1-7 and the RootErrorBoundary test | Done, committed `dc361cd`, 884/884 tests, exit 0 |
| Task 8: release build, install, logcat consent proof | Done (Swen, reviewed by MANDY) |
| Task 8: DebugView | Verified by the manager, 22 Dec |
| Task 8: Performance app-start and network traces, Mapbox tile URL check | Verified by the manager (see item 13): `_app_start` 187 ms, 2 samples; foreground and background traces; network traces for the backend, Clerk and Supabase; no api.mapbox.com requests |
| Consent screen screenshot | Not taken: it needs app data cleared, and the manager closed task 8 without it |
| EAS preview build | Blocked: vaish2905 has no project access. Commands are in the child evidence file and the conversation |
| Daily reward event | Open: no such feature in this copy |
| Russian translation, privacy policy URL, Play Console Data safety | Open with the manager's team |
| Push | Not done, per instruction |

## Delegation synthesis (DRAFT - Requires Human Approval)

**Summary.** Goal: consent-gated Firebase Analytics and Performance Monitoring for the Dominia Android app, plus the RootErrorBoundary test. Built: one SDK wrapper (`lib/analytics.js`), a consent screen at first app open, a Profile > Privacy switch covering Analytics and Performance together, 13 allow-listed events with short-code parameters, nested screen views, and the Clerk user id after AuthGate. Committed as `dc361cd` (884/884 tests). Confidence: **medium**. The implementation needed four iterations: one fixed a brief violation, one closed a gap, and two followed manager decisions.

**Artifact check.** Every child deliverable listed below exists and is non-empty (checked 22 Dec). Nothing is missing.

| Task | Persona and job | Results | Verdict | Iterations | What was corrected |
|---|---|---|---|---|---|
| analytics-impl | swen, feature-implementation | `docs/evidence/firebase-analytics-feature-implementation-388c0812-2d37-40b7-a96c-4e818f13369a-evidence.md`; commit `dc361cd` (no PR, no remote) | Accepted | 4 | It1: user-facing text written without asking; missing sign-in funnel, onboarding steps and claim_fail; user id set too early; parameter values unbounded. It2: rebuilt with the manager's exact wording. It3: user id for new players at the end of onboarding. It4: consent moved to first app open (manager decision) |
| error-boundary-test | swen, feature-implementation | `components/__tests__/RootErrorBoundary.ui.test.js`; same evidence file | Accepted | 1 | None |
| analytics-device-verify | swen, feature-implementation | same evidence file, "Task 8" section; `docs/evidence/firebase-analytics-device/` | Closed by the manager | 1 | Performance console check left to the manager (23 Dec); console sign-in was unavailable to the agent |

**Risk areas for review.**
- The sign-in flow changed: AuthGate now runs first (consent check) and is also used after email sign-in and password reset. This is covered by tests and accepted by the manager. On the phone it was seen only for a signed-in player.
- Performance switch-off timing comes from reading the SDK code, not from a phone observation. The Performance console is not yet checked.
- No game events (claim, contest, defend, share, push) were seen on the phone. Only screen views and the user id were.
- Iteration 1 broke an explicit brief rule. Check that every user-facing string matches the approved text (a test compares en.json with it).

**Human approval checklist** (no action taken):
1. Commit the task-8 evidence, the screenshots and this synthesis on `feature/firebase-analytics` (no push).
2. Check Performance app-start and network traces, and whether Mapbox tile URLs appear (manager, 23 Dec).
3. Push, merge and the EAS preview build: not authorised, and EAS is blocked on account access.
4. Team inputs: Russian text, privacy policy URL, daily reward, Play Console Data safety.

**Catalog use.** Only existing catalog jobs were used (feature-implementation). No job gap was found. Coaching moment captured: `fraim/personalized-employee/learnings/raw/agrawalvaishnavi2905@gmail.com-aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f-verify-child-actually-relaunched.md`.

## Submission checks (22 Dec)

**Evidence quality review**
- Verified by MANDY: `npm test` 884/884 in 32 suites, exit 0, on the tree committed as `dc361cd`; the sole SDK importer; en.json against the approved text; the release APK timestamp and install time on the phone; `debug.firebase.analytics.app` = `.none.`.
- Verified by the manager: DebugView screen_view events and the user id from 21:57:10, 0 errors.
- From the child's report and not re-observed by MANDY: logcat contents (the raw log was deleted with scratch), the Performance switch-off timing (from reading SDK code), and the mutation-test results.
- Not met: Performance traces in the console (the manager checks 23 Dec), the consent-screen screenshot, game events on the phone, and the EAS build (blocked on account access).
- Recommendation: ready for review. Code tasks are complete. Task 8 was closed by the manager with the Performance check outstanding.

**Scratch cleanup**: `cleanup-scratch.js --locator FRAIM-temp/aa8f3e91-83df-4c2e-a1d1-0e248c8e9a5f` returned `removed`. `E:\tmp-perf-aar`, outside the scratch root, could not be deleted by the agent (path protected), and the manager was asked to remove it.

**Review surface**: the local branch `feature/firebase-analytics` (no remote, no PR). The deliverables are the committed source and `docs/analytics-events.md`. No Word copy was made, because the review is of code on a branch and no document-format preference is set.

**Uncommitted at submission**: this evidence file, the child evidence file's Task 8 section, and `docs/evidence/firebase-analytics-device/`. The commit waits for the manager's approval.

#### Approval — 2026-12-22 (final review)

- **Reviewer**: manager
- **Approved revision**: `dc361cd`, plus the uncommitted task-8 evidence, screenshots and synthesis presented at submission
- **Decision and source**: "Approved." with selected review action {"label":"Approve"} (Hub conversation). This answers the offer "Reply 'approve' and I'll commit them on the branch, with no push."
- **Selected delivery action**: plain approval (deliveryActionId null). The evidence is committed locally as offered. No push, merge or EAS build.

### Feedback Round 6 — 2026-12-23

- **Review surface**: Hub conversation
- **Reviewed revision**: `5041ce8`
- **Collected at**: 2026-12-23

#### Item 13 — Performance verified by the manager; task 8 closed

- **Reviewer**: manager
- **Received at**: 2026-12-23
- **Where**: conversation
- **Feedback**: "I checked Firebase myself. DebugView shows live screen_view events from the Nothing A015 and the user id, with 0 errors. Performance shows _app_start (187 ms, 2 samples), foreground and background traces, and network traces for our backend, Clerk and Supabase. No api.mapbox.com requests appear (SR-2 resolved for this test). Debug mode on the phone is off. Please add this to the evidence file and close task 8. Don't push."
- **Resolution**: task 8 is fully closed. Performance automatic traces (app start, foreground, background, network) are verified in the console. SR-2 (Mapbox tile URLs in network traces) is resolved for this test session: no api.mapbox.com requests were recorded. This is one session's observation, not a guarantee for later map use. The final status table is updated. Not pushed. This edit is uncommitted until the manager approves a commit.

#### Approval — 2026-12-23 (evidence commit)

- **Reviewer**: manager
- **Approved revision**: this evidence file with round 6, item 13
- **Decision and source**: "Yes, commit the evidence file on feature/firebase-analytics. Don't push. The E:\tmp-perf-aar folder is already deleted. That's all for this task." (Hub conversation)
- **Selected delivery action**: local commit only, no push. `E:\tmp-perf-aar` was deleted by the manager.
