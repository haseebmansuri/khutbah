import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './text';

import { quran } from '@/lib/library';
import { useSettings } from '@/lib/languages';
import { useTheme } from '@/lib/theme';
import type { Reference } from '@/lib/types';
import { Icon } from './icon';
import { IconButton, StatusBadge } from './ui';
import { VerseRow } from './verse-row';
import { VerseStudy } from './verse-study';

/** Tappable Qur'an / Hadith reference chips; tapping opens the full source. */
export function ReferenceChips({ refs }: { refs?: Reference[] }) {
  const t = useTheme();
  const [open, setOpen] = useState<Reference | null>(null);
  if (!refs?.length) return null;
  return (
    <>
      {refs.map((r) => (
        <Pressable
          key={r.label}
          accessibilityRole="button"
          accessibilityLabel={`Open ${r.label}`}
          onPress={() => setOpen(r)}
          style={[styles.chip, { backgroundColor: r.type === 'quran' ? t.accentSoft : t.goldSoft }]}>
          <Icon name="library" size={14} color={r.type === 'quran' ? t.accentDark : t.gold} />
          <Text style={{ color: r.type === 'quran' ? t.accentDark : t.gold, fontWeight: '700', fontSize: 13 }}>{r.label}</Text>
        </Pressable>
      ))}
      <ReferenceSheet reference={open} onClose={() => setOpen(null)} />
    </>
  );
}

function ReferenceSheet({ reference, onClose }: { reference: Reference | null; onClose: () => void }) {
  const t = useTheme();
  const { language } = useSettings();
  const verse = reference?.key ? quran.verses[reference.key] : undefined;
  return (
    <Modal visible={!!reference} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: t.card }]}>
        <View style={styles.sheetHead}>
          <Text style={[styles.sheetTitle, { color: t.text }]}>{verse ? `${verse.surahName} ${verse.surah}:${verse.ayah}` : reference?.label}</Text>
          <IconButton icon="close" label="Close" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          {verse ? (
            <>
              <VerseRow
                number={verse.ayah}
                ar={verse.ar}
                translit={verse.translit}
                tr={verse.tr}
                shareText={`${verse.ar}\n\n${verse.tr[language.code] ?? verse.tr.en}\n— Qur'an ${verse.surah}:${verse.ayah}`}
                footer={<StatusBadge status="canonical" />}
              />
              <Text style={[styles.note, { color: t.muted }]}>
                {verse.surahName} ({verse.surahMeaning}). Arabic text: Tanzil. Translation: {quran.translators[language.code] ?? quran.translators.en}.
              </Text>
              <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
                <VerseStudy verseKey={`${verse.surah}:${verse.ayah}`} />
              </View>
              {reference && (
                <View style={styles.matchRow}>
                  <Text style={{ color: t.muted, fontSize: 13 }}>Matched in this khutbah:</Text>
                  <StatusBadge status={reference.status} />
                </View>
              )}
            </>
          ) : (
            <View style={{ padding: 16, gap: 10 }}>
              {reference && <StatusBadge status={reference.status} />}
              <Text style={{ color: t.text, fontSize: 15, lineHeight: 22 }}>
                {reference?.type === 'hadith'
                  ? 'The full hadith text, collection, number and grading will appear here once linked to sunnah.com.'
                  : 'Full source coming soon.'}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8, width: '100%', maxWidth: 760, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  note: { fontSize: 12, paddingHorizontal: 16, paddingTop: 10, lineHeight: 18 },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
});
