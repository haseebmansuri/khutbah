import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/lib/theme';
import { Glyph } from './glyph';
import { Pattern } from './pattern';
import { Display, Text } from './text';
import { column } from './ui';

/** Header band for detail screens: soft pattern, big serif title. */
export function ScreenHero({ emoji, kicker, title, intro, children, dark }: { emoji?: string; kicker?: string; title: string; intro?: string; children?: ReactNode; dark?: boolean }) {
  const t = useTheme();
  const fg = dark ? t.heroText : t.text;
  return (
    <View style={[styles.hero, { backgroundColor: dark ? t.hero : t.cardAlt }]}>
      <Pattern color={t.gold} opacity={dark ? 0.2 : 0.18} />
      <View style={[column, { gap: 8, paddingHorizontal: 20 }]}>
        {emoji ? <Glyph e={emoji} size={58} dark={dark} /> : null}
        {kicker ? <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 }}>{kicker.toUpperCase()}</Text> : null}
        <Display style={{ color: fg, fontSize: 32, lineHeight: 40 }}>{title}</Display>
        {intro ? <Text style={{ color: dark ? t.heroMuted : t.muted, fontSize: 16, lineHeight: 24 }}>{intro}</Text> : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 22, paddingBottom: 24, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, marginBottom: 14 },
});
