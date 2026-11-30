import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { data, TAFSIR, useData } from '@/lib/data';
import { useT } from '@/lib/i18n';
import { languageByCode, useSettings } from '@/lib/languages';
import { fonts, radius, useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Text } from './text';
import { Segmented } from './ui';

const SHORT = 700;

/** Word-by-word meaning and tafsir for one ayah. */
export function VerseStudy({ verseKey }: { verseKey: string }) {
  const t = useTheme();
  const T = useT();
  const { language } = useSettings();
  const [surah, ayah] = verseKey.split(':').map(Number);
  const [tab, setTab] = useState<'words' | 'tafsir'>('words');
  const [more, setMore] = useState(false);
  const words = useData(() => data.words(surah), [surah]);
  const tafsir = useData(() => (tab === 'tafsir' ? data.tafsir(language.code, surah) : Promise.resolve(null)), [tab, language.code, surah]);
  const source = TAFSIR[language.code] ?? TAFSIR.en;
  const rtl = languageByCode(source.lang).rtl;

  const list = words.value?.[String(ayah)] ?? [];
  const text = tafsir.value?.[ayah] ?? '';
  const long = text.length > SHORT;

  return (
    <View style={[styles.box, { backgroundColor: t.cardAlt, borderColor: t.border }]}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'words', label: T('Word by word') },
          { value: 'tafsir', label: T('Tafseer') },
        ]}
      />
      {tab === 'words' && (
        <>
          {words.loading && <Text style={{ color: t.muted }}>…</Text>}
          {words.error && <Text style={{ color: t.muted, fontSize: 13 }}>{T('Word by word isn’t available offline yet.')}</Text>}
          <View style={styles.words}>
            {list.map(([ar, tl, mean], i) => (
              <View key={i} style={[styles.word, { backgroundColor: t.card, borderColor: t.border }]}>
                {ar ? <Text style={{ fontFamily: fonts.arabic, fontSize: 22, lineHeight: 38, color: t.accent, textAlign: 'center' }}>{ar}</Text> : null}
                <Text style={{ color: t.muted, fontSize: 12, fontStyle: 'italic', textAlign: 'center' }}>{tl}</Text>
                <Text style={{ color: t.text, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{mean}</Text>
              </View>
            ))}
          </View>
          {list.length > 0 && <Text style={{ color: t.faint, fontSize: 11 }}>{T('Word meanings in English, from quran.com. Read right to left.')}</Text>}
        </>
      )}
      {tab === 'tafsir' && (
        <>
          {tafsir.loading && <Text style={{ color: t.muted }}>…</Text>}
          {tafsir.error && <Text style={{ color: t.muted, fontSize: 13 }}>{T('Tafseer couldn’t load. Check your internet connection.')}</Text>}
          {text ? (
            <Text
              style={{
                color: t.text,
                fontSize: rtl ? 17 : 15,
                lineHeight: rtl ? 34 : 23,
                textAlign: rtl ? 'right' : 'left',
                writingDirection: rtl ? 'rtl' : 'ltr',
                fontFamily: rtl ? fonts.urdu : undefined,
              }}>
              {long && !more ? text.slice(0, SHORT).replace(/\s+\S*$/, '') + '…' : text}
            </Text>
          ) : null}
          {long && (
            <Pressable onPress={() => setMore(!more)} accessibilityRole="button">
              <Text style={{ color: t.accent, fontWeight: '700' }}>{T(more ? 'Show less' : 'Read full tafseer')}</Text>
            </Pressable>
          )}
          {text ? <Text style={{ color: t.gold, fontSize: 12, fontWeight: '700' }}>{source.name} · {source.author}</Text> : null}
        </>
      )}
    </View>
  );
}

/** A small "Words & tafseer" button that opens the study panel under a verse. */
export function StudyToggle({ verseKey, label }: { verseKey: string; label?: string }) {
  const t = useTheme();
  const T = useT();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {/* aria-expanded, not accessibilityState: react-native-web only passes the aria form to the DOM. */}
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" aria-expanded={open} style={[styles.toggle, { borderColor: t.accent, backgroundColor: open ? t.accentSoft : 'transparent' }]}>
        <Icon name="learn" size={15} color={t.accent} />
        <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>{label ?? T('Words & tafseer')}</Text>
        <Icon name="down" size={14} color={t.accent} />
      </Pressable>
      {open && <VerseStudy verseKey={verseKey} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 12, gap: 12 },
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 },
  word: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, minWidth: 72, maxWidth: 160, alignItems: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
});
