import { StyleSheet, Text as NativeText, type TextProps as NativeTextProps } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';

export type TextProps = NativeTextProps & {
  type?: keyof typeof styles;
  color?: keyof typeof Colors;
};

export function Text({ type = 'body', color, style, ...rest }: TextProps) {
  const heading = type === 'title' || type === 'screenTitle';
  return (
    <NativeText
      accessibilityRole={heading ? 'header' : undefined}
      // Headings already start large, so they stop growing sooner than the text people read.
      maxFontSizeMultiplier={heading || type === 'big' ? 1.5 : 2}
      style={[styles[type], color && { color: Colors[color] }, style]}
      {...rest}
    />
  );
}

const base = { color: Colors.ink } as const;

const styles = StyleSheet.create({
  title: { ...base, fontFamily: Fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.65 },
  /** Sits on one line with the back button. */
  screenTitle: { ...base, fontFamily: Fonts.displayBold, fontSize: 25, lineHeight: 31, letterSpacing: -0.6 },
  big: { ...base, fontFamily: Fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  lead: { ...base, fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22 },
  strong: { ...base, fontFamily: Fonts.heavy, fontSize: 17, lineHeight: 23 },
  label: { ...base, fontFamily: Fonts.heavy, fontSize: 15, lineHeight: 21 },
  body: { ...base, fontFamily: Fonts.medium, fontSize: 15, lineHeight: 21 },
  bodyBold: { ...base, fontFamily: Fonts.bold, fontSize: 15, lineHeight: 21 },
  note: { ...base, color: Colors.muted, fontFamily: Fonts.bold, fontSize: 14, lineHeight: 19 },
  tile: { ...base, fontFamily: Fonts.heavy, fontSize: 14, lineHeight: 17 },
  small: { ...base, color: Colors.muted, fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18 },
  smallHeavy: { ...base, fontFamily: Fonts.heavy, fontSize: 13, lineHeight: 18 },
});
