import type { ReactNode } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { fonts, radius, shadow, useTheme } from '@/lib/theme';
import { useSettings } from '@/lib/languages';
import type { ReviewStatus } from '@/lib/types';
import { Icon, type IconName } from './icon';
import { Glyph } from './glyph';
import { Display, Text } from './text';

/** Content column: full width on phones, centred and capped on tablets and desktop web. */
export const MAX_WIDTH = 820;
export const column = { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' } as const;

export function Page({ children, contentStyle, ...rest }: ScrollViewProps & { children: ReactNode; contentStyle?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.background }} contentContainerStyle={[styles.page, column, contentStyle]} {...rest}>
      {children}
    </ScrollView>
  );
}

/** Big serif page title with an optional line under it. */
export function PageTitle({ title, subtitle, right, kicker }: { title: string; subtitle?: string; right?: ReactNode; kicker?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6, marginBottom: 4 }}>
      {kicker ? <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.6, marginBottom: -4 }}>{kicker.toUpperCase()}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Display style={{ color: t.text, fontSize: kicker ? 38 : 34, lineHeight: kicker ? 46 : 42 }}>{title}</Display>
        {right}
      </View>
      {subtitle ? <Text style={{ color: t.muted, fontSize: 15, lineHeight: 22 }}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.sectionRow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <View style={{ width: 18, height: 2, backgroundColor: t.gold, borderRadius: 1 }} />
        <Display style={{ color: t.text, fontSize: 21 }}>{children}</Display>
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="link" hitSlop={8}>
          <Text style={{ color: t.accent, fontWeight: '700', fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const t = useTheme();
  const base = [styles.card, shadow, { backgroundColor: t.card, borderColor: t.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.88, transform: [{ scale: 0.995 }] }]}>
      {children}
    </Pressable>
  );
}

/** A tappable row: emoji or icon, title, subtitle, chevron. */
export function ListRow({ emoji, icon, title, subtitle, right, onPress, last }: { emoji?: string; icon?: IconName; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.row, !last && { borderBottomColor: t.border, borderBottomWidth: StyleSheet.hairlineWidth }, pressed && { backgroundColor: t.cardAlt }]}>
      {emoji || icon ? (
        emoji ? <Glyph e={emoji} size={44} /> : (
          <View style={[styles.rowIcon, { backgroundColor: t.goldSoft }]}>
            <Icon name={icon!} size={20} color={t.gold} />
          </View>
        )
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" size={18} color={t.faint} /> : null}
    </Pressable>
  );
}

/**
 * On/off state for a toggle button. react-native-web ignores accessibilityState, and
 * aria-selected means nothing on a button, so web gets aria-pressed; phones get selected.
 * Spread it on a Pressable with role button: {...toggleState(on)}.
 */
export function toggleState(on: boolean | undefined): object {
  if (on === undefined) return {};
  return Platform.OS === 'web' ? { 'aria-pressed': on } : { accessibilityState: { selected: on } };
}

/** A small pill button. Pass `on` only when it toggles (a filter or a choice), so plain chips carry no state. */
export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" {...toggleState(on)} style={[styles.chip, { backgroundColor: on ? t.accent : t.card, borderColor: on ? t.accent : t.border }]}>
      <Text style={{ color: on ? t.accentText : t.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** Primary and secondary buttons. */
export function Button({ label, icon, onPress, kind = 'primary', style }: { label: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'secondary' | 'gold' | 'danger'; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const bg = { primary: t.accent, secondary: t.card, gold: t.gold, danger: t.live }[kind];
  const fg = kind === 'secondary' ? t.accent : kind === 'gold' ? '#1C1608' : t.accentText;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.btn, { backgroundColor: bg, borderColor: kind === 'secondary' ? t.border : bg }, pressed && { opacity: 0.85 }, style]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/**
 * Asks before something that can't be undone. The browser's own confirm on the web,
 * because react-native-web's Alert shows nothing there.
 */
export function confirmDestructive(title: string, message: string, onYes: () => void, yes = 'Delete') {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}

/** Opens an outside link: a real link on web (new tab), the browser on phones. */
export function ExternalLink({ href, children, style }: { href: string; children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  if (Platform.OS === 'web') {
    const webProps = { href, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } as object;
    return <Text {...webProps} style={[{ color: t.accent, fontWeight: '700' }, style]}>{children}</Text>;
  }
  return (
    <Text accessibilityRole="link" onPress={() => Linking.openURL(href).catch(() => {})} style={[{ color: t.accent, fontWeight: '700' }, style]}>
      {children}
    </Text>
  );
}

/** Above this many options a phone-wide bar leaves each one too narrow for a word, so they wrap as pills. */
const SEGMENTS_MAX = 4;

// On the web an option never gets narrower than its longest word: a long label takes the room
// it needs from the short ones instead of being cut. Yoga has no min-content, so phones skip it.
const fitWords = (Platform.OS === 'web' ? { minWidth: 'min-content' } : null) as ViewStyle | null;

/**
 * One choice out of a few. Labels wrap onto a second line rather than being cut with "…",
 * so a translated label stays readable at phone width.
 */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const t = useTheme();
  const pills = options.length > SEGMENTS_MAX;
  return (
    <View style={pills ? styles.pills : [styles.seg, { backgroundColor: t.cardAlt, borderColor: t.border }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        const look = pills
          ? [styles.pill, { backgroundColor: on ? t.accent : t.card, borderColor: on ? t.accent : t.border }]
          : [styles.segItem, fitWords, on && { backgroundColor: t.accent }];
        return (
          // aria-selected, not accessibilityState: react-native-web only passes the aria form to the DOM.
          <Pressable key={o.value} accessibilityRole="tab" aria-selected={on} onPress={() => onChange(o.value)} style={look}>
            <Text style={{ color: on ? t.accentText : pills ? t.text : t.muted, fontWeight: '700', fontSize: options.length > 3 ? 13 : 14, lineHeight: 18, textAlign: 'center' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const STATUS: Record<ReviewStatus | 'canonical', { label: string; tone: 'ok' | 'warn' }> = {
  canonical: { label: 'Verified Qur’an text', tone: 'ok' },
  verified: { label: 'Verified', tone: 'ok' },
  'scholar-reviewed': { label: 'Scholar reviewed', tone: 'ok' },
  'auto-suggested': { label: 'Not yet reviewed', tone: 'warn' },
};

export function StatusBadge({ status }: { status: ReviewStatus | 'canonical' }) {
  const t = useTheme();
  const s = STATUS[status];
  const color = s.tone === 'ok' ? t.ok : t.warn;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Icon name={s.tone === 'ok' ? 'check' : 'alert'} size={12} color={color} />
      <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{s.label}</Text>
    </View>
  );
}

export function IconButton({ icon, label, onPress, color, size = 20 }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={size} color={color ?? t.muted} />
    </Pressable>
  );
}

/** Arabic source text in Amiri, right to left, scaled by the reader's text size. */
export function ArabicText({ children, size = 26, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const { scale } = useSettings();
  const fs = size * scale;
  return <Text style={[{ color: t.text, fontFamily: fonts.arabic, fontSize: fs, lineHeight: fs * 1.95, writingDirection: 'rtl', textAlign: 'right' }, style]}>{children}</Text>;
}

/** Translation text; Urdu uses Nastaliq and right-to-left layout. */
export function TranslationText({ children, lang, size = 16, style }: { children: ReactNode; lang: string; size?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const { scale } = useSettings();
  const urdu = lang === 'ur';
  const fs = size * scale * (urdu ? 1.05 : 1);
  return (
    <Text style={[{ color: t.text, fontSize: fs, lineHeight: fs * (urdu ? 2.2 : 1.6) }, urdu && { fontFamily: fonts.urdu, writingDirection: 'rtl', textAlign: 'right' }, style]}>
      {children}
    </Text>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, textAlign: 'center', padding: 24, lineHeight: 21 }}>{children}</Text>;
}

const styles = StyleSheet.create({
  page: { padding: 18, paddingBottom: 56, gap: 14 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, gap: 8 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 64 },
  rowIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 16, paddingHorizontal: 20, borderWidth: 1 },
  seg: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4, borderWidth: StyleSheet.hairlineWidth },
  segItem: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 40, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6, justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  iconBtn: { padding: 6, borderRadius: 8 },
});
