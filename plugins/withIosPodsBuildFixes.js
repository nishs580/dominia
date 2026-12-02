const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

/**
 * iOS-only Pods build-setting fixes, appended to the Podfile's post_install
 * hook (generated ios/ is never hand-edited). Android untouched.
 *
 * 1. Deployment target floor. Xcode 27 only accepts iOS 15.0+ deployment
 *    targets, but several pods' resource-bundle targets (GoogleDataTransport,
 *    nanopb, PromisesObjC, MapboxMaps resources, RNSVG, AsyncStorage) still
 *    declare 9.0–14.0, failing the build with "deployment target ... is set to
 *    12.0". Raise every Pods target to at least the app's target; never lower
 *    one that is already higher.
 *
 * 2. Non-modular includes for React Native Firebase. With
 *    useFrameworks: 'static' (mandatory for @react-native-firebase), RNFBApp's
 *    headers include React headers that aren't modular, failing with "include
 *    of non-modular header inside framework module 'RNFBApp...'". Allow
 *    non-modular includes for the RNFB* targets only. Pairs with
 *    expo-build-properties ios.forceStaticLinking for the RNFB pods
 *    (app.config.js).
 *
 * The block runs after react_native_post_install so RN's own settings can't
 * override it.
 */
const withIosPodsBuildFixes = (config, { deploymentTarget = '15.1' } = {}) =>
  withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      const contents = fs.readFileSync(podfilePath, 'utf8');
      const result = mergeContents({
        tag: 'dominia-ios-pods-build-fixes',
        src: contents,
        newSrc: [
          '    installer.pods_project.targets.each do |target|',
          '      target.build_configurations.each do |build_config|',
          "        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']",
          `        if current.nil? || Gem::Version.new(current) < Gem::Version.new('${deploymentTarget}')`,
          `          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${deploymentTarget}'`,
          '        end',
          "        if target.name.start_with?('RNFB')",
          "          build_config.build_settings['CLANG_ALLOW_NON_MODULAR_INCLUDES_IN_FRAMEWORK_MODULES'] = 'YES'",
          '        end',
          '      end',
          '    end',
        ].join('\n'),
        // Insert after react_native_post_install(...)'s closing paren: the
        // anchor is its last argument line, the paren is the next line.
        anchor: /:ccache_enabled => ccache_enabled\?\(podfile_properties\),/,
        offset: 2,
        comment: '#',
      });
      if (!result.didMerge && !contents.includes('dominia-ios-pods-build-fixes')) {
        throw new Error('[withIosPodsBuildFixes] could not find react_native_post_install in Podfile');
      }
      fs.writeFileSync(podfilePath, result.contents);
      return config;
    },
  ]);

module.exports = withIosPodsBuildFixes;
