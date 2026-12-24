import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, fonts } from '../lib/theme';

// Rows of the Profile settings lists. Same look as the existing rows in
// screens/ProfileScreen.js (settingsRow / settingsLabel / settingsChevron).

/** One ON/OFF row; the state uses the profile ON / OFF strings. */
export function SettingsToggleRow({ label, enabled, onPress, disabled = false }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: enabled, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.label, { color: enabled ? colors.bone : colors.slate }]}>
        {enabled ? t('profile.on') : t('profile.off')}
      </Text>
    </Pressable>
  );
}

/** A row that opens a link, with the settings chevron. */
export function SettingsLinkRow({ label, onPress }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
    minHeight: 48,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.bone,
  },
  chevron: {
    fontFamily: fonts.bodyMedium,
    fontSize: 18,
    color: colors.slate2,
  },
});
