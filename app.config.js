module.exports = {
  expo: {
    name: 'dominia',
    slug: 'dominia',
    version: '1.0.0',
    // Deep-link / OAuth redirect scheme (Clerk SSO redirects on both platforms).
    scheme: 'dominia',
    orientation: 'portrait',
    icon: './assets/icon.png',
    // The UI is ink-dark at all hours, so system chrome (keyboard, alerts,
    // status bar) must be forced dark too, not follow the device setting.
    userInterfaceStyle: 'dark',
    newArchEnabled: true,
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      // Ink — matches the first frame so cold launch has no white flash.
      backgroundColor: '#101010',
    },
    ios: {
      // A GPS walking game on iPad is a review/QA surface with zero upside.
      supportsTablet: false,
      // Android package (com.nish_s.dominia) has an underscore, illegal in an
      // iOS bundle ID — the two never have to match.
      bundleIdentifier: 'com.nishs.dominia',
      // Sign in with Apple entitlement (plan U14). Only with the button on, so
      // default builds keep today's entitlements and provisioning profile.
      ...(process.env.EXPO_PUBLIC_APPLE_SIGNIN === '1' ? { usesAppleSignIn: true } : {}),
      googleServicesFile: process.env.GOOGLE_SERVICES_INFO_PLIST ?? './GoogleService-Info.plist',
      infoPlist: {
        // Location strings come from the expo-location plugin below.
        NSMotionUsageDescription:
          'Dominia counts your steps live during territory claims and contest walks.',
        // Standard HTTPS only — skips the App Store export-compliance questionnaire.
        ITSAppUsesNonExemptEncryption: false,
      },
      // HealthKit entitlement + NSHealthShareUsageDescription come from the
      // @kingstinct/react-native-healthkit plugin below (read-only).
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#ffffff',
      },
      edgeToEdgeEnabled: true,
      package: 'com.nish_s.dominia',
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
      permissions: [
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
        'ACCESS_BACKGROUND_LOCATION',
        'POST_NOTIFICATIONS',
        'android.permission.health.READ_STEPS',
        'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
        'android.permission.health.READ_DISTANCE',
        'android.permission.ACTIVITY_RECOGNITION',
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.FOREGROUND_SERVICE_LOCATION',
      ],
      // Added by the Firebase Analytics SDK (play-services-measurement). Dominia
      // shows no ads and firebase.json turns advertising-ID collection off, so
      // the permissions are removed from the merged manifest.
      blockedPermissions: [
        'com.google.android.gms.permission.AD_ID',
        'android.permission.ACCESS_ADSERVICES_AD_ID',
        'android.permission.ACCESS_ADSERVICES_ATTRIBUTION',
      ],
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: [
      './plugins/withHealthConnect',
      [
        '@kingstinct/react-native-healthkit',
        {
          NSHealthShareUsageDescription:
            'Dominia reads your steps, distance and active calories to power territory claims and daily challenges.',
          // Read-only: no write prompt, no background-delivery entitlement.
          NSHealthUpdateUsageDescription: false,
          background: false,
        },
      ],
      '@react-native-firebase/app',
      // Applies the Performance Monitoring Gradle plugin on Android, which
      // instruments network calls for the automatic traces. Collection itself
      // stays off until the player consents (firebase.json + lib/analytics.js).
      // Analytics needs no config plugin.
      '@react-native-firebase/perf',
      [
        '@rnmapbox/maps',
        {
          // iOS pod install needs the secret download token to fetch the
          // Mapbox SDK (Android gets it via the gradle property of the same name).
          RNMapboxMapsDownloadToken: process.env.MAPBOX_DOWNLOADS_TOKEN,
        },
      ],
      'expo-web-browser',
      [
        'expo-location',
        {
          locationAlwaysAndWhenInUsePermission: 'Dominia needs your location to track walks for territory claims.',
          locationWhenInUsePermission: 'Dominia needs your location to track walks for territory claims.',
          isAndroidBackgroundLocationEnabled: true,
          // UIBackgroundModes: location — keeps GPS alive during screen-locked
          // claim walks (iOS has no foreground services).
          isIosBackgroundLocationEnabled: true,
        },
      ],
      'expo-sensors',
      'expo-localization',
      [
        'expo-image-picker',
        {
          photosPermission: 'Dominia needs photo access so you can set a profile picture.',
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: 26,
          },
          ios: {
            // Mandatory for @react-native-firebase on iOS.
            useFrameworks: 'static',
            deploymentTarget: '15.1',
            // SDK 54's prebuilt React Native breaks RNFB's modular headers
            // under use_frameworks ("declaration of 'RCTPromiseRejectBlock'
            // must be imported from module ..."). Link the RNFB pods
            // statically instead. (Building RN from source also fixes RNFB but
            // breaks NitroModules' cxxreact module under Xcode 27.)
            forceStaticLinking: ['RNFBApp', 'RNFBMessaging'],
          },
        },
      ],
      // Xcode 27 pod deployment-target floor + RNFB static-framework headers.
      // Keep deploymentTarget in sync with expo-build-properties above.
      ['./plugins/withIosPodsBuildFixes', { deploymentTarget: '15.1' }],
    ],
    extra: {
      eas: {
        projectId: 'a102d35e-f0f0-4753-8a80-a7d6b438bcaf',
      },
    },
  },
};
