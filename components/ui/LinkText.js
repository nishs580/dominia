// LinkText — Dominia-Temp text link (plan U2; Figma "SIGN UP »",
// "FORGOT PASSWORD?", "RESEND CODE"). IBM Plex Sans Condensed Bold Italic
// caps, lime by default, with an optional » / « chevron. Hit area padded to
// 44pt.

import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../../lib/theme';
import { hitSlopFor, warnMissingLabel } from './shared';
import { noBreak } from '../../lib/noBreak';

const TONES = {
  lime: colors.lime,
  muted: colors.muted2,
  white: colors.white,
};

export default function LinkText({
  children,
  onPress,
  chevron = null,
  tone = 'lime',
  size = 14,
  disabled = false,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
  testID,
}) {
  const color = TONES[tone] ?? TONES.lime;
  const hasText = typeof children === 'string' && children.length > 0;
  warnMissingLabel('LinkText', hasText, accessibilityLabel);
  const lineHeight = Math.round(size * 1.3);
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      hitSlop={hitSlopFor(lineHeight)}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? (hasText ? children : undefined)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [styles.base, (pressed || disabled) && styles.dim, style]}
    >
      <Text
        style={[styles.text, { color, fontSize: size, lineHeight, letterSpacing: size * 0.04 }, textStyle]}
        maxFontSizeMultiplier={1.4}
        // Android measures the box with a simple line break but lays the text
        // out with "highQuality", which broke these tight italic runs inside
        // the measured width: the tail went to a hidden second line ("« BAC",
        // "FORGOT") and the two-line box lifted "SIGN UP »" above its prompt.
        // Use one strategy for both, and keep links to one line. Some phones
        // still measured short and clipped after the first word ("SIGN",
        // "FORGOT" — Figma 1273:2): the spaces are non-breaking (noBreak), so
        // the line can't break and a short measure only trims the padding.
        textBreakStrategy="simple"
        numberOfLines={hasText ? 1 : undefined}
        ellipsizeMode="clip"
      >
        {hasText
          ? noBreak(`${chevron === 'left' ? '« ' : ''}${children}${chevron === 'right' ? ' »' : ''}`)
          : children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // No alignSelf here: the parent row (or a style prop) decides placement, so
  // centred link rows on the auth screens stay centred. Never shrink: a
  // squeezed italic link wraps mid-word on Android ("SIGN" / "IN »").
  base: { flexShrink: 0 },
  dim: {
    opacity: 0.6,
  },
  // One string child (not nested spans) and a little right padding: Android
  // measures italic letter-spaced spans too narrow and wraps or clips them.
  text: {
    fontFamily: fonts.action,
    textTransform: 'uppercase',
    includeFontPadding: false,
    paddingRight: 4,
  },
});
