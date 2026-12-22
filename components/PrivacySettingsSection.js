import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, fonts } from '../lib/theme';
import {
  CONSENT_GRANTED,
  getAnalyticsConsent,
  onAnalyticsConsentChange,
  setAnalyticsConsent,
} from '../lib/analytics';
import { getPrivacyPolicyUrl } from '../lib/privacyPolicy';
import { SettingsLinkRow, SettingsToggleRow } from './SettingsRows';

/**
 * The rows of Profile > Privacy (the section heading is ProfileScreen's
 * SectionRule). One switch for Analytics and Performance together, stored per
 * phone; the same choice as the consent screen. Turning it off stops
 * Analytics at once (lib/analyticsCore.js): collection off, consent denied,
 * user id cleared, local Analytics data reset, Performance off.
 */
export default function PrivacySettingsSection() {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(getAnalyticsConsent() === CONSENT_GRANTED);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const privacyPolicyUrl = getPrivacyPolicyUrl();

  useEffect(
    () => onAnalyticsConsentChange((choice) => setEnabled(choice === CONSENT_GRANTED)),
    [],
  );

  const onToggle = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    await setAnalyticsConsent(!enabled);
    pendingRef.current = false;
    setPending(false);
  };

  return (
    <View>
      <SettingsToggleRow
        label={t('privacySettings.usageData')}
        enabled={enabled}
        disabled={pending}
        onPress={onToggle}
      />
      <Text style={styles.description}>{t('privacySettings.usageDataDescription')}</Text>
      {privacyPolicyUrl ? (
        <>
          <View style={styles.divider} />
          <SettingsLinkRow
            label={t('privacySettings.privacyLink')}
            onPress={() => Linking.openURL(privacyPolicyUrl).catch(() => {})}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  description: {
    marginBottom: 10,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.slate2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.hairline,
  },
});
