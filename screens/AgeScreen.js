// "SELECT YOUR AGE" (Dominia-Temp core-loop board): the display title, a
// lime-tinted subtitle, the 1–100 AgeSlider (starting on DEFAULT_AGE, 20, so
// NEXT is live from the start), a SELECTED AGE box and NEXT » (disabled only
// while the box is cleared). The box is
// also a numeric keyboard field: typing an age moves the slider, sliding
// rewrites the field, and a typed value outside 1–100 clamps on leaving it
// (lib/onboardingFlow sanitizeAgeInput + parseTypedAge). The app
// only ever sends the derived band (13_17 / 18_plus) — never the age itself —
// and under 13 routes to AgeBlockedScreen with nothing saved. A step inside
// FigmaOnboardingScreen; it reports the chosen age through onNext. The board
// has no back control, so going back to choose-name is the Android back
// gesture only.

import React, { useEffect, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import AgeSlider from '../components/AgeSlider';
import { SlantButton } from '../components/ui';
import { colors, fonts } from '../lib/theme';
import { parseTypedAge, sanitizeAgeInput } from '../lib/onboardingFlow';

const LIME_TINT = 'rgba(132,255,68,0.7)';

// Where the slider and the SELECTED AGE box start (product request
// 2026-12-15). 20 derives the 18_plus band if the player taps straight on.
export const DEFAULT_AGE = 20;

export default function AgeScreen({ onNext, onBack }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [age, setAge] = useState(DEFAULT_AGE);
  // What the keyboard field shows; kept separate so a half-typed value (or
  // one about to clamp) isn't rewritten under the player's thumb.
  const [ageText, setAgeText] = useState(String(DEFAULT_AGE));

  const onType = (value) => {
    const clean = sanitizeAgeInput(value);
    setAgeText(clean);
    setAge(parseTypedAge(clean));
  };
  const onTypeEnd = () => {
    if (age != null) setAgeText(String(age)); // show the clamp (e.g. 150 → 100)
  };
  const onSlide = (value) => {
    setAge(value);
    setAgeText(value == null ? '' : String(value));
  };

  useEffect(() => {
    if (!onBack) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const selectedLabel = t('age.selectedAgeLabel', { defaultValue: 'Selected age:' });

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
          {t('age.title', { defaultValue: 'Select your age' })}
        </Text>
        <Text style={styles.subtitle} maxFontSizeMultiplier={1.4}>
          {t('age.figmaSubtitle', { defaultValue: 'Select the appropriate option to where your age lies' })}
        </Text>

        <View style={styles.slider}>
          <AgeSlider value={age} onChange={onSlide} label={t('age.selectedAge', { defaultValue: 'Selected age' })} />
        </View>

        <View style={styles.selectedRow}>
          <Text style={styles.selectedLabel} maxFontSizeMultiplier={1.3}>
            {selectedLabel}
          </Text>
          <TextInput
            testID="age-input"
            value={ageText}
            onChangeText={onType}
            onBlur={onTypeEnd}
            onSubmitEditing={onTypeEnd}
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="done"
            maxLength={3}
            placeholder="—"
            placeholderTextColor={colors.muted}
            selectionColor={colors.lime}
            textAlign="center"
            maxFontSizeMultiplier={1.2}
            accessibilityLabel={selectedLabel}
            accessibilityHint={t('age.typeHint', { defaultValue: 'Type your age, or use the slider' })}
            style={[styles.selectedBox, styles.selectedValue]}
          />
        </View>

        <SlantButton
          label={t('age.next', { defaultValue: 'NEXT' })}
          onPress={() => {
            if (age == null) return;
            Keyboard.dismiss();
            onNext?.(age);
          }}
          disabled={age == null}
          style={styles.next}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.obsidian, paddingHorizontal: 20 },
  body: { flex: 1, justifyContent: 'center' },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    color: colors.white,
    textTransform: 'uppercase',
  },
  subtitle: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: LIME_TINT, marginTop: 8 },
  slider: { marginTop: 20 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  selectedLabel: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1.6,
    color: colors.muted2,
    textTransform: 'uppercase',
  },
  selectedBox: {
    minWidth: 60,
    height: 32,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.action,
    backgroundColor: 'rgba(7,49,209,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Centred both ways (Figma 1273:2 item 4): Android's TextInput keeps the
  // font's extra top/bottom padding by default, and IBM Plex Mono's ascent
  // and descent differ, so the digits sat low in the box.
  selectedValue: {
    fontFamily: fonts.mono,
    fontSize: 18,
    lineHeight: 22,
    color: colors.white,
    paddingVertical: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  next: { marginTop: 40 },
});
