import { type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text as Span, View } from 'react-native';

import { Text } from '@/components/text';
import { ArabicText, TranslationText } from '@/components/ui';
import { pickTranslation, useSettings } from '@/lib/languages';
import { fonts, radius, useTheme } from '@/lib/theme';
import type { Segment } from '@/lib/types';

// The live khutbah as two continuous paragraphs, used by Listen with my phone, a mosque's live
// broadcast (live/[code]) and the TV screen (tv/[code]): all the Arabic first, then the translation.
// "." at each pause, "…" while words are still coming; no cards until the khutbah ends.

/** Colours for a dark screen whatever the app's theme (the mosque TV). */
export type Palette = { quran: string; muted: string; faint: string };
export const TV_PALETTE: Palette = { quran: '#9ad9b5', muted: '#9fb7ae', faint: '#6f877d' };

const endsSentence = (s: string) => /[.!?؟۔।"”’)\]﴾﴿:;,،…]$/.test(s.trim());
const STOP: Record<string, string> = { ur: '۔', hi: '।' };

/** A labelled paragraph. While live it fills its share of the screen and follows the newest words. */
export function Panel({ label, children, live, note }: { label: string; children: ReactNode; live?: boolean; note?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: t.card, borderColor: t.border }, live && { flex: 1 }]}>
      <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{label.toUpperCase()}</Text>
      {note}
      {live ? <FollowScroll>{children}</FollowScroll> : children}
    </View>
  );
}

/** Scrolls with the newest words; scrolling up to reread stops following until "Jump to live". */
export function FollowScroll({ children }: { children: ReactNode }) {
  const t = useTheme();
  const ref = useRef<ScrollView>(null);
  const following = useRef(true);
  const lastY = useRef(0);
  const [off, setOff] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={ref}
        scrollEventThrottle={100}
        onContentSizeChange={() => following.current && ref.current?.scrollToEnd({ animated: false })}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const y = contentOffset.y;
          const atEnd = y + layoutMeasurement.height >= contentSize.height - 40;
          // New words make the text taller without moving it; only the listener scrolling UP stops following.
          if (y < lastY.current - 4 && !atEnd) {
            following.current = false;
            setOff(true);
          } else if (atEnd) {
            following.current = true;
            setOff(false);
          }
          lastY.current = y;
        }}>
        {children}
      </ScrollView>
      {off && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            following.current = true;
            setOff(false);
            ref.current?.scrollToEnd({ animated: true });
          }}
          style={[styles.jump, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.accentText, fontWeight: '700', fontSize: 12 }}>Jump to live ↓</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The Arabic paragraph of a broadcast: verses in the verified text and Qur'an colour, the imam's words as heard. */
export function LiveArabic({ finals, partial, waiting, size = 24, color, palette }: { finals: Segment[]; partial?: string; waiting?: boolean; size?: number; color?: string; palette?: Palette }) {
  const t = { ...useTheme(), ...palette };
  const quran = { fontFamily: fonts.quran, color: t.quran };
  return (
    <ArabicText size={size} style={color ? { color } : undefined}>
      {finals.map((s) => {
        if (s.pieces?.length) {
          const endsInQuran = !!s.pieces[s.pieces.length - 1].quran;
          return (
            <Span key={s.id}>
              {s.pieces.map((p, k) => (
                <Span key={k} style={p.quran ? quran : undefined}>
                  {(k ? ' ' : '') + p.text}
                </Span>
              ))}
              {endsInQuran ? ' ' : '. '}
            </Span>
          );
        }
        return <Span key={s.id}>{(endsSentence(s.ar) ? s.ar : `${s.ar}.`) + ' '}</Span>;
      })}
      {partial ? <Span style={{ color: t.muted }}>{partial}</Span> : null}
      {waiting ? <Span style={{ color: t.faint }}>…</Span> : null}
    </ArabicText>
  );
}

/** True while a sentence still waits for its translation into `lang`. */
export const translationPending = (s: Segment, lang: string) => !s.recited && !s.tr[lang] && !s.done;

/**
 * The translation paragraph: the imam's sentences in the listener's language, and each recited verse once
 * in its verified translation with its reference. A sentence the mosque could not translate is skipped
 * (or, if it quoted a verse, the verse's verified translation stands in).
 */
export function LiveTranslation({ finals, lang, size = 17, color, live, empty, palette }: { finals: Segment[]; lang: string; size?: number; color?: string; live?: boolean; empty?: string; palette?: Palette }) {
  const t = { ...useTheme(), ...palette };
  const { scale } = useSettings();
  const seen = new Set<string>();
  const stop = STOP[lang] ?? '.';
  const nodes = finals.flatMap((s): ReactNode[] => {
    // (English stands in for a language the mosque doesn't offer.)
    const own = s.recited ? '' : pickTranslation(s.tr, lang).text.trim();
    if (own) return [<Span key={s.id}>{salawat((endsSentence(own) ? own : own + stop) + ' ', size * scale)}</Span>];
    if (!s.recited && !s.done) return [];
    const verses = (s.verses ?? []).filter((v) => !seen.has(v.key));
    verses.forEach((v) => seen.add(v.key));
    return verses.map((v) => (
      <Span key={`${s.id}-${v.key}`}>
        <Span style={{ color: t.quran }}>{pickTranslation(v.tr, lang).text.trim()}</Span>
        <Span style={{ color: t.faint, fontSize: Math.round(size * 0.75) }}>{` (${v.key}) `}</Span>
      </Span>
    ));
  });
  const pending = live && finals.some((s) => translationPending(s, lang));
  if (!nodes.length && !pending) return <Text style={{ color: color ?? t.faint, lineHeight: 22, fontSize: Math.min(size, 17) }}>{empty ?? 'The translation appears here as the imam speaks.'}</Text>;
  return (
    <TranslationText lang={lang} size={size} style={color ? { color } : undefined}>
      {nodes}
      {pending ? <Span style={{ color: t.faint }}>…</Span> : null}
    </TranslationText>
  );
}

/**
 * ﷺ inside a translation, in the Arabic font at a smaller size: iPhone Safari otherwise draws it in a
 * fallback font about three lines tall, over the lines above and below (seen on 18 Dec 2026).
 */
function salawat(text: string, size: number): ReactNode {
  const parts = text.split('ﷺ');
  if (parts.length === 1) return text;
  return parts.flatMap((p, i) => (i ? [<Span key={i} style={{ fontFamily: fonts.arabic, fontSize: Math.round(size * 0.85), lineHeight: Math.round(size * 1.6) }}>ﷺ</Span>, p] : [p]));
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 8 },
  jump: { position: 'absolute', bottom: 6, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
});
