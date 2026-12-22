// Permissions step of the Figma onboarding (plan 2026-11-28-002 U3): main's
// "BEFORE WE START / TWO THINGS WE NEED" screen in the Dominia-Temp look.
// Sits between daily rewards and the city intro (lib/onboardingFlow
// STEPS.PERMISSIONS). Presentational only: FigmaOnboardingScreen runs the
// system prompts (location, step counter, Health Connect / Apple Health) when
// GRANT ACCESS is tapped and keeps this screen up, loading, until they finish.

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AuthBackdrop } from '../components/AuthParts';
import { CutCard, ScreenTitle, SlantButton } from '../components/ui';
import { colors, fonts } from '../lib/theme';

function NumberedRow({ num, title, subtitle, note, last }) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <Text style={styles.num} maxFontSizeMultiplier={1.3}>
        {num}
      </Text>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        <Text style={styles.rowSub} maxFontSizeMultiplier={1.4}>
          {subtitle}
        </Text>
        {note ? (
          <Text style={styles.rowNote} maxFontSizeMultiplier={1.4}>
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export default function PermissionsScreen({ requesting = false, onGrant }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <AuthBackdrop />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        bounces={false}
      >
        <ScreenTitle
          eyebrow={t('onboarding.sectionBeforeStart', { defaultValue: 'BEFORE WE START' })}
          title={t('onboarding.heading2', { defaultValue: 'TWO THINGS WE NEED' })}
          size={32}
          style={styles.title}
        />

        <CutCard padding={0} testID="permissions-card">
          <NumberedRow
            num="01"
            title={t('onboarding.locationTitle', { defaultValue: 'Location' })}
            subtitle={t('onboarding.locationSub', { defaultValue: 'To show you the map and count your walks.' })}
          />
          <NumberedRow
            num="02"
            title={t('onboarding.stepCounterTitle', { defaultValue: 'Step counter' })}
            subtitle={t('onboarding.stepCounterSub', { defaultValue: 'Steps convert directly into claimed ground.' })}
            note={t('onboarding.healthSource', { defaultValue: 'Reads your steps from Health Connect.' })}
            last
          />
        </CutCard>

        <View style={styles.privacy}>
          <Text style={styles.privacyLabel} maxFontSizeMultiplier={1.3}>
            {t('onboarding.privacyLabel', { defaultValue: 'Privacy' })}
          </Text>
          <Text style={styles.privacyBody} maxFontSizeMultiplier={1.4}>
            {t('onboarding.privacyBody', { defaultValue: 'Your location is never visible to other players.' })}
          </Text>
        </View>

        <View style={styles.spacer} />

        <SlantButton
          label={t('onboarding.actionGrantAccess', { defaultValue: 'Grant access' })}
          onPress={onGrant}
          loading={requesting}
          testID="permissions-grant"
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.obsidian },
  content: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center' },
  title: { marginBottom: 24 },
  row: { flexDirection: 'row', gap: 14, paddingHorizontal: 18, paddingVertical: 16 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(253,253,253,0.16)' },
  num: {
    fontFamily: fonts.action,
    fontSize: 18,
    color: colors.lime,
    includeFontPadding: false,
    minWidth: 24,
  },
  rowText: { flex: 1, gap: 4 },
  rowTitle: {
    fontFamily: fonts.mono,
    fontSize: 13,
    letterSpacing: 13 * 0.12,
    textTransform: 'uppercase',
    color: colors.white,
  },
  rowSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted2 },
  rowNote: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.white2 },
  privacy: { marginTop: 18, gap: 4 },
  privacyLabel: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 11 * 0.16,
    textTransform: 'uppercase',
    color: colors.muted2,
  },
  privacyBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.white2 },
  spacer: { minHeight: 32 },
});
