import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';

import { shadow, useTheme } from '@/lib/theme';
import type { KhutbahSummary } from '@/lib/types';
import { Icon } from './icon';

export const formatDuration = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export const formatDate = (iso: string) => {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
};

export function KhutbahCard({ k }: { k: KhutbahSummary }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/recorded/[id]', params: { id: k.id } })}
      style={({ pressed }) => [styles.card, shadow, { backgroundColor: t.card, opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.play, { backgroundColor: t.accentSoft }]}>
        <Icon name="play" size={18} color={t.accent} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.title, { color: t.text }]} numberOfLines={2}>
          {k.title}
        </Text>
        <Text style={{ color: t.muted, fontSize: 13 }} numberOfLines={1}>
          {k.speaker} · {k.mosque}
        </Text>
        <Text style={{ color: t.faint, fontSize: 12 }}>
          {formatDate(k.date)} · {formatDuration(k.duration)} · {k.languages.length} languages
        </Text>
      </View>
      <Icon name="chevron" size={18} color={t.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 14 },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
});
