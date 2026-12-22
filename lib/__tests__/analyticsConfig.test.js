/**
 * lib/__tests__/analyticsConfig.test.js
 *
 * Guards the build and source settings around Analytics and Performance:
 * native collection off until consent, one Firebase version, the Perf Gradle
 * plugin wired, one SDK owner, and the event list in docs/ matching the code.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function sourceFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sourceFiles(rel);
    return e.name.endsWith('.js') ? [rel] : [];
  });
}
const APP_FILES = ['App.js', 'index.js', ...['components', 'lib', 'screens'].flatMap(sourceFiles)];

const { ANALYTICS_EVENTS } = new Function(
  `${read('lib/analyticsEvents.js').replace(/^export (const|function)/gm, '$1')}\nreturn { ANALYTICS_EVENTS };`,
)();

describe('firebase.json', () => {
  const rn = JSON.parse(read('firebase.json'))['react-native'];

  test('keeps Analytics and Performance collection off until the player consents', () => {
    expect(rn.analytics_auto_collection_enabled).toBe(false);
    expect(rn.perf_auto_collection_enabled).toBe(false);
  });

  test('defaults every consent-mode signal to denied', () => {
    expect(rn.analytics_default_allow_analytics_storage).toBe(false);
    expect(rn.analytics_default_allow_ad_storage).toBe(false);
    expect(rn.analytics_default_allow_ad_user_data).toBe(false);
    expect(rn.analytics_default_allow_ad_personalization_signals).toBe(false);
  });

  test('never collects the advertising id or SSAID', () => {
    expect(rn.google_analytics_adid_collection_enabled).toBe(false);
    expect(rn.google_analytics_ssaid_collection_enabled).toBe(false);
  });

  test('turns automatic screen reporting off (screen views come from React Navigation)', () => {
    expect(rn.google_analytics_automatic_screen_reporting_enabled).toBe(false);
  });

  test('does not change Crashlytics, which keeps the SDK defaults', () => {
    expect(Object.keys(rn).filter((k) => k.startsWith('crashlytics_'))).toEqual([]);
    expect(rn.app_data_collection_default_enabled).toBeUndefined();
  });

  test('uses only keys the installed SDK understands', () => {
    const schema = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'node_modules/@react-native-firebase/app/firebase-schema.json'), 'utf8'),
    );
    const known = Object.keys(schema.properties['react-native'].properties);
    expect(Object.keys(rn).filter((k) => !known.includes(k))).toEqual([]);
  });
});

describe('packages', () => {
  const deps = JSON.parse(read('package.json')).dependencies;
  const firebase = Object.entries(deps).filter(([name]) => name.startsWith('@react-native-firebase/'));

  test('includes Analytics and Performance', () => {
    expect(deps['@react-native-firebase/analytics']).toBeDefined();
    expect(deps['@react-native-firebase/perf']).toBeDefined();
  });

  test('pins every @react-native-firebase package to one exact version', () => {
    const versions = new Set(firebase.map(([, v]) => v));
    expect(versions.size).toBe(1);
    expect([...versions][0]).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test('the installed packages match that version', () => {
    for (const [name, version] of firebase) {
      const installed = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8'));
      expect(`${name}@${installed.version}`).toBe(`${name}@${version}`);
    }
  });
});

test('app.config.js applies the Performance config plugin (the Perf Gradle plugin)', () => {
  const plugins = require(path.join(ROOT, 'app.config.js')).expo.plugins;
  expect(plugins).toContain('@react-native-firebase/perf');
  expect(plugins.indexOf('@react-native-firebase/app')).toBeLessThan(
    plugins.indexOf('@react-native-firebase/perf'),
  );
});

test('app.config.js removes the advertising-ID permissions the Analytics SDK adds', () => {
  expect(require(path.join(ROOT, 'app.config.js')).expo.android.blockedPermissions).toEqual(
    expect.arrayContaining([
      'com.google.android.gms.permission.AD_ID',
      'android.permission.ACCESS_ADSERVICES_AD_ID',
      'android.permission.ACCESS_ADSERVICES_ATTRIBUTION',
    ]),
  );
});

test('only lib/analytics.js imports the Analytics and Performance SDKs', () => {
  for (const sdk of ['@react-native-firebase/analytics', '@react-native-firebase/perf']) {
    const importers = APP_FILES.filter((f) => read(f).includes(sdk));
    expect([sdk, importers]).toEqual([sdk, ['lib/analytics.js']]);
  }
});

test('no custom Performance traces: only automatic traces are collected', () => {
  const perfApi = /\b(trace|httpMetric|newScreenTrace|startScreenTrace|startTrace)\s*\(/;
  expect(APP_FILES.filter((f) => /perf/i.test(read(f)) && perfApi.test(read(f)))).toEqual([]);
});

describe('event catalog', () => {
  const doc = read('docs/analytics-events.md');
  const calls = APP_FILES.flatMap((f) =>
    [...read(f).matchAll(/\blogEvent\(\s*'([a-z_]+)'/g)].map((m) => ({ file: f, name: m[1] })),
  );

  test('every event in the code is documented with each of its parameters', () => {
    for (const [name, params] of Object.entries(ANALYTICS_EVENTS)) {
      const row = doc.split('\n').find((line) => line.startsWith(`| \`${name}\` |`));
      expect([name, row !== undefined]).toEqual([name, true]);
      for (const p of params) expect([name, p, row.includes(`\`${p}\``)]).toEqual([name, p, true]);
    }
  });

  test('the doc lists no event the code does not have', () => {
    const documented = [...doc.matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]);
    expect(documented.sort()).toEqual(Object.keys(ANALYTICS_EVENTS).sort());
  });

  test('every call site uses a catalog event', () => {
    expect(calls.filter((c) => !(c.name in ANALYTICS_EVENTS))).toEqual([]);
  });

  test('event and parameter names are snake_case, at most 40 characters, and not reserved by Firebase', () => {
    // https://firebase.google.com/docs/reference/android/com/google/firebase/analytics/FirebaseAnalytics.Event
    // (reserved names that apps may not log) and the reserved prefixes.
    const reserved = [
      'ad_activeview', 'ad_click', 'ad_exposure', 'ad_impression', 'ad_query', 'ad_reward',
      'adunit_exposure', 'app_background', 'app_clear_data', 'app_exception', 'app_install',
      'app_remove', 'app_store_refund', 'app_store_subscription_cancel',
      'app_store_subscription_convert', 'app_store_subscription_renew', 'app_update',
      'app_upgrade', 'dynamic_link_app_open', 'dynamic_link_app_update', 'dynamic_link_first_open',
      'error', 'firebase_campaign', 'first_open', 'first_visit', 'in_app_purchase',
      'notification_dismiss', 'notification_foreground', 'notification_open',
      'notification_receive', 'os_update', 'session_start', 'session_start_with_rollout',
      'screen_view', 'user_engagement',
    ];
    const rule = /^[a-z][a-z0-9_]{0,39}$/;
    const badPrefix = /^(firebase_|google_|ga_)/;
    for (const [name, params] of Object.entries(ANALYTICS_EVENTS)) {
      expect([name, rule.test(name), badPrefix.test(name), reserved.includes(name)]).toEqual([name, true, false, false]);
      for (const p of params) expect([name, p, rule.test(p), badPrefix.test(p)]).toEqual([name, p, true, false]);
    }
  });

  test('both the legacy and the Figma layouts log the game and sign-up events', () => {
    const sites = (name) => [...new Set(calls.filter((c) => c.name === name).map((c) => c.file))].sort();
    expect(sites('claim_complete')).toEqual(['screens/ActiveClaimScreen.js', 'screens/ClaimSuccessScreen.js']);
    expect(sites('defend_start')).toEqual(['screens/DefenderAcceptScreen.js', 'screens/MapScreen.js']);
    expect(sites('onboarding_complete')).toEqual(['screens/FigmaOnboardingScreen.js', 'screens/OnboardingScreen.js']);
    expect(sites('onboarding_signup_started')).toEqual(['screens/LandingScreen.js', 'screens/SignInScreen.js']);
    expect(sites('onboarding_auth_completed')).toEqual(['screens/LandingScreen.js', 'screens/SignInScreen.js']);
  });

  test('every catalog event is logged somewhere', () => {
    const used = new Set(calls.map((c) => c.name));
    expect(Object.keys(ANALYTICS_EVENTS).filter((n) => !used.has(n))).toEqual([]);
  });
});

describe('wiring', () => {
  const app = read('App.js');

  test('index.js reads the stored consent before the app renders', () => {
    const index = read('index.js');
    expect(index).toContain("import './lib/initAnalytics';");
    expect(index.indexOf("import './lib/initCrashReporting';")).toBeLessThan(
      index.indexOf("import './lib/initAnalytics';"),
    );
    expect(index.indexOf("import './lib/initAnalytics';")).toBeLessThan(index.indexOf("import App from './App';"));
  });

  test('App tracks screens from the NavigationContainer and registers the consent screen and user lifecycle', () => {
    expect(app).toMatch(/onReady=\{onNavigationReady\}/);
    expect(app).toMatch(/onStateChange=\{onNavigationStateChange\}/);
    expect(app).toContain('<AnalyticsLifecycle />');
    expect(app).toContain('<Stack.Screen name="AnalyticsConsent" component={AnalyticsConsentScreen} />');
    expect(app).not.toContain('AnalyticsConsentModal');
    expect(fs.existsSync(path.join(ROOT, 'components/AnalyticsConsentModal.js'))).toBe(false);
  });
});

describe('where the consent screen can appear', () => {
  test('the app opens on AuthGate, which is the only route that leads to the consent screen', () => {
    expect(read('App.js')).toContain('<Stack.Navigator initialRouteName="AuthGate"');
    const mentions = APP_FILES.filter((f) => read(f).includes("'AnalyticsConsent'"));
    expect(mentions).toEqual(['components/AuthGate.js']);
  });

  test('every way out of the consent screen returns to AuthGate, which continues the normal start flow', () => {
    const screen = read('screens/AnalyticsConsentScreen.js');
    const targets = [...screen.matchAll(/navigation\.(\w+)\('(\w+)'/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(targets).toEqual(['replace:AuthGate', 'replace:AuthGate']);
  });

  test('AuthGate holds all its sign-in routing until the consent check is done', () => {
    const gate = read('components/AuthGate.js');
    expect(gate).toContain("if (ask) navigation.replace('AnalyticsConsent');");
    expect(gate.match(/if \(!consentChecked/g)).toHaveLength(2);
  });

  test('the earlier after-onboarding route (enterMainTabs) is gone', () => {
    expect(APP_FILES.filter((f) => read(f).includes('enterMainTabs'))).toEqual([]);
  });

  test('the sign-in screens go through AuthGate, never straight to the map', () => {
    for (const f of [
      'screens/WelcomeScreen.js',
      'screens/SignInScreen.js',
      'screens/ForgotPasswordScreen.js',
      'screens/UsernameScreen.js',
      'screens/SessionMismatchScreen.js',
    ]) {
      expect([f, /\b(replace|navigate|reset)\(\s*['"{][^)]*MainTabs/.test(read(f))]).toEqual([f, false]);
    }
  });
});

describe('consent and privacy wording', () => {
  const en = JSON.parse(read('locales/en.json'));
  const ru = JSON.parse(read('locales/ru.json'));

  // The manager's exact English text (firebase-analytics, iteration 2).
  const CONSENT = {
    label: 'Your choice',
    title: 'Help us improve Dominia',
    body1:
      'With your permission, Dominia records how the app is used, for example which screens you open and when a claim starts or finishes, and how fast the app loads. This helps us fix problems and improve the game.',
    body2: 'We never record your walking route or exact location for this, and we never use it for ads.',
    body3: 'You can change this at any time in Profile > Privacy.',
    privacyLink: 'Read our privacy policy',
    allow: 'Allow',
    decline: "Don't allow",
  };
  const PRIVACY = {
    heading: 'Privacy',
    usageData: 'Usage and performance data',
    usageDataDescription:
      'Share how you use the app and how fast it runs, so we can improve Dominia. Off by default.',
    privacyLink: 'Privacy policy',
  };

  test('en.json holds exactly the approved text and nothing else in these blocks', () => {
    expect(en.analyticsConsent).toEqual(CONSENT);
    expect(en.privacySettings).toEqual(PRIVACY);
  });

  test('ru.json has the same keys with the English text, marked for translation', () => {
    expect(ru.analyticsConsent).toEqual({ _needsTranslation: true, ...CONSENT });
    expect(ru.privacySettings).toEqual({ _needsTranslation: true, ...PRIVACY });
  });

  test('the translation marker is never rendered', () => {
    expect(APP_FILES.filter((f) => read(f).includes('_needsTranslation'))).toEqual([]);
  });

  test('the iteration-1 wording is gone from both locales', () => {
    for (const strings of [en, ru]) {
      expect(strings.profile.usageAnalytics).toBeUndefined();
      expect(strings.analyticsConsent.body).toBeUndefined();
    }
  });

  test('every key the two screens use exists, and every key is used', () => {
    const used = new Set();
    for (const f of ['screens/AnalyticsConsentScreen.js', 'components/PrivacySettingsSection.js', 'screens/ProfileScreen.js']) {
      for (const m of read(f).matchAll(/\bt\('(analyticsConsent|privacySettings)\.([A-Za-z0-9]+)'\)/g)) {
        used.add(`${m[1]}.${m[2]}`);
      }
    }
    const defined = [
      ...Object.keys(CONSENT).map((k) => `analyticsConsent.${k}`),
      ...Object.keys(PRIVACY).map((k) => `privacySettings.${k}`),
    ];
    expect([...used].sort()).toEqual(defined.sort());
  });

  test('Profile > Privacy is a section with the Privacy heading and reuses the profile ON / OFF strings', () => {
    const profile = read('screens/ProfileScreen.js');
    expect(profile).toMatch(/<SectionRule label=\{t\('privacySettings\.heading'\)\} \/>\s*<PrivacySettingsSection \/>/);
    expect(read('screens/ProfileAccordionScreen.js')).toMatch(
      /<Accordion title=\{t\('privacySettings\.heading'\)\}[^\n]*>\s*<PrivacySettingsSection \/>/,
    );
    const rows = read('components/SettingsRows.js');
    expect(rows).toContain("t('profile.on')");
    expect(rows).toContain("t('profile.off')");
  });

  test('neither screen uppercases the answers or carries a hard-coded URL', () => {
    const screen = read('screens/AnalyticsConsentScreen.js');
    const answerStyles = screen.slice(screen.indexOf('  answer: {'), screen.indexOf('});', screen.indexOf('  answer: {')));
    expect(answerStyles).not.toContain('textTransform');
    for (const f of ['screens/AnalyticsConsentScreen.js', 'components/PrivacySettingsSection.js', 'lib/privacyPolicy.js']) {
      expect([f, /https?:\/\/[a-z]/i.test(read(f))]).toEqual([f, false]);
    }
  });
});

describe('privacy policy URL', () => {
  const { getPrivacyPolicyUrl } = new Function(
    `${read('lib/privacyPolicy.js').replace(/^export function/gm, 'function')}\nreturn { getPrivacyPolicyUrl };`,
  )();
  const KEY = 'EXPO_PUBLIC_PRIVACY_POLICY_URL';
  afterEach(() => { delete process.env[KEY]; });

  test("is '' when not set, empty, or not https (both links are then hidden)", () => {
    expect(getPrivacyPolicyUrl()).toBe('');
    for (const v of ['', '   ', 'http://example.test/privacy', 'example.test']) {
      process.env[KEY] = v;
      expect(getPrivacyPolicyUrl()).toBe('');
    }
  });

  test('is the configured https address otherwise', () => {
    process.env[KEY] = ' https://example.test/privacy ';
    expect(getPrivacyPolicyUrl()).toBe('https://example.test/privacy');
  });

  test('comes from one place, and no build profile invents a value', () => {
    expect(APP_FILES.filter((f) => read(f).includes(KEY))).toEqual(['lib/privacyPolicy.js']);
    expect(APP_FILES.filter((f) => /\bgetPrivacyPolicyUrl\(/.test(read(f))).sort()).toEqual([
      'components/PrivacySettingsSection.js',
      'lib/privacyPolicy.js',
      'screens/AnalyticsConsentScreen.js',
    ]);
    expect(read('eas.json')).not.toContain(KEY);
  });
});

describe('analytics-test build profile', () => {
  const { build } = JSON.parse(read('eas.json'));
  const FLAG = 'EXPO_PUBLIC_ANALYTICS_TEST_CONSENT';

  test('extends preview and sets only the test-consent flag', () => {
    expect(build['analytics-test'].extends).toBe('preview');
    expect(build['analytics-test'].env).toEqual({ [FLAG]: '1' });
  });

  test('no other profile sets the flag or extends the test profile', () => {
    const others = Object.entries(build).filter(([name]) => name !== 'analytics-test');
    expect(others.length).toBeGreaterThan(0);
    for (const [name, profile] of others) {
      expect([name, JSON.stringify(profile).includes(FLAG)]).toEqual([name, false]);
      expect([name, profile.extends]).not.toEqual([name, 'analytics-test']);
    }
  });

  test('only lib/analytics.js reads the flag, and app.config.js does not set it', () => {
    expect(APP_FILES.filter((f) => read(f).includes(FLAG))).toEqual(['lib/analytics.js']);
    expect(read('lib/analytics.js')).toContain(`testConsent: process.env.${FLAG} === '1',`);
    expect(read('app.config.js')).not.toContain(FLAG);
  });
});
