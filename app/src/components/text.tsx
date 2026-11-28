import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { fonts } from '@/lib/theme';

const FAMILY: Record<string, string> = {
  '100': fonts.body, '200': fonts.body, '300': fonts.body, '400': fonts.body, normal: fonts.body,
  '500': fonts.medium, '600': fonts.bold, '700': fonts.bold, '800': fonts.bold, '900': fonts.bold, bold: fonts.bold,
};

/**
 * Text in the app's body face (DM Sans). Maps fontWeight to the matching
 * font file so bold renders the same on Android, iOS and web. A style that
 * sets its own fontFamily (Arabic, Urdu, display) wins.
 */
export function Text({ style, ...rest }: TextProps) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const family = flat.fontFamily ?? FAMILY[String(flat.fontWeight ?? '400')] ?? fonts.body;
  return <RNText {...rest} style={[style, { fontFamily: family, fontWeight: flat.fontFamily ? flat.fontWeight : 'normal' }]} />;
}

/** Elegant serif for titles. */
export function Display({ style, ...rest }: TextProps) {
  return <RNText {...rest} style={[{ fontFamily: fonts.display, letterSpacing: 0.2 }, style, { fontWeight: 'normal' }]} />;
}
