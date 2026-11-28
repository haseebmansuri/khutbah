import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { pickTranslation, useSettings } from '@/lib/languages';
import { passageLabel, quran, type Dua, type Passage } from '@/lib/library';
import { radius, useTheme } from '@/lib/theme';
import { Text } from './text';
import { column, StatusBadge } from './ui';
import { VerseRow } from './verse-row';

/** Rounded container for a run of verse rows. */
export function VerseList({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={[column, styles.list, { borderColor: t.border, backgroundColor: t.card }]}>{children}</View>;
}

export function PassageRows({ passage, shaded }: { passage: Passage; shaded?: boolean }) {
  const t = useTheme();
  const { language } = useSettings();
  const verses = passage.keys.map((k) => quran.verses[k]).filter(Boolean);
  if (!verses.length) return null;
  const label = passageLabel(passage.keys);
  const share = `${verses.map((v) => v.ar).join(' ')}\n\n${verses.map((v) => pickTranslation(v.tr, language.code).text).join(' ')}\n— Qur'an, ${label}`;
  return (
    <View>
      {verses.map((v, i) => (
        <VerseRow
          key={`${v.surah}:${v.ayah}`}
          number={v.ayah}
          ar={v.ar}
          translit={v.translit}
          tr={v.tr}
          shaded={shaded}
          shareText={i === verses.length - 1 ? share : undefined}
          footer={
            i === verses.length - 1 ? (
              <>
                <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{label}</Text>
                <StatusBadge status="canonical" />
              </>
            ) : undefined
          }
        />
      ))}
      {passage.note ? <Text style={{ color: t.muted, fontSize: 13, paddingHorizontal: 18, paddingBottom: 12 }}>{passage.note}</Text> : null}
    </View>
  );
}

export function DuaRow({ dua, shaded }: { dua: Dua; shaded?: boolean }) {
  const t = useTheme();
  const { language } = useSettings();
  if ('quran' in dua) return <PassageRows passage={dua.quran} shaded={shaded} />;
  const d = dua.hadith;
  return (
    <VerseRow
      ar={d.ar}
      translit={d.translit}
      tr={d.tr}
      shaded={shaded}
      shareText={`${d.ar}\n\n${pickTranslation(d.tr, language.code).text}\n— ${d.source}`}
      footer={
        <View style={{ gap: 6, flex: 1 }}>
          {d.when ? <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19 }}>{d.when}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{d.source}</Text>
            <StatusBadge status={d.status} />
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, overflow: 'hidden' },
});
