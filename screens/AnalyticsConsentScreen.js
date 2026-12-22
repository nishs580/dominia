import React, { useCallback, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, fonts } from '../lib/theme';
import { dismissAnalyticsConsent, setAnalyticsConsent } from '../lib/analytics';
import { getPrivacyPolicyUrl } from '../lib/privacyPolicy';

/**
 * Asks whether Dominia may collect usage analytics and performance data.
 * Shown on app open, before any sign-in routing, while no choice is stored:
 * AuthGate opens it first (components/AuthGate.js). Allow and Don't allow are
 * stored; Android Back stores nothing (collection stays off, asked again next
 * launch). Every way out returns to AuthGate, which continues the normal start
 * flow (Welcome, Username, Onboarding or the map). Until Allow nothing is
 * collected (firebase.json).
 *
 * Styled as the notification prime (components/NotifPrimeModal.js) on a full
 * Ink screen. The two answers share one style so neither is the primary.
 */
// Allow and Don't allow are this one component, so they cannot drift apart.
function Answer({ label, disabled, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [styles.answer, pressed && styles.pressed]}
      onPress={onPress}
    >
      <Text style={styles.answerText}>{label}</Text>
    </Pressable>
  );
}

export default function AnalyticsConsentScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  // A ref, not the state: two taps in the same frame both see saving=false.
  const savingRef = useRef(false);
  const privacyPolicyUrl = getPrivacyPolicyUrl();

  const choose = async (allow) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    await setAnalyticsConsent(allow);
    navigation.replace('AuthGate');
  };

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // Mid-save, the choice is already on its way; let it finish.
        if (savingRef.current) return true;
        dismissAnalyticsConsent();
        navigation.replace('AuthGate');
        return true;
      });
      return () => sub.remove();
    }, [navigation]),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.label}>{t('analyticsConsent.label')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t('analyticsConsent.title')}
          </Text>
          <Text style={styles.body}>{t('analyticsConsent.body1')}</Text>
          <Text style={styles.body}>{t('analyticsConsent.body2')}</Text>
          <Text style={styles.body}>{t('analyticsConsent.body3')}</Text>
          {privacyPolicyUrl ? (
            <Pressable
              accessibilityRole="link"
              style={styles.link}
              hitSlop={8}
              onPress={() => Linking.openURL(privacyPolicyUrl).catch(() => {})}
            >
              <Text style={styles.linkText}>{t('analyticsConsent.privacyLink')}</Text>
            </Pressable>
          ) : null}
          <View style={styles.answers}>
            <Answer label={t('analyticsConsent.allow')} disabled={saving} onPress={() => choose(true)} />
            <Answer label={t('analyticsConsent.decline')} disabled={saving} onPress={() => choose(false)} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingHorizontal: 24,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.ink2,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    paddingVertical: 20,
    paddingHorizontal: 18,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.slate2,
  },
  title: {
    marginTop: 12,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    lineHeight: 22,
    color: colors.bone,
  },
  body: {
    marginTop: 10,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.bone,
  },
  link: {
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  linkText: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.2,
    color: colors.slate2,
  },
  answers: {
    marginTop: 8,
  },
  // Allow and Don't allow: one secondary-button style (DESIGN.md), the same
  // size, so saying no is as easy as saying yes. No textTransform: the labels
  // keep the casing of en.json.
  answer: {
    marginTop: 12,
    minHeight: 48,
    backgroundColor: colors.ink2,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.ink3,
  },
  answerText: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    color: colors.bone,
  },
});
