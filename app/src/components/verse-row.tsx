import type { ReactNode } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { pickTranslation, useSettings } from '@/lib/languages';
import { useTheme } from '@/lib/theme';
import { Icon } from './icon';
import { Star } from './pattern';
import { Text } from './text';
import { ArabicText, TranslationText } from './ui';

type Props = {
  number?: number | string;
  ar?: string;
  translit?: string;
  tr?: Record<string, string>;
  active?: boolean;
  dimmed?: boolean;
  shaded?: boolean;
  onPress?: () => void;
  /** Text shared with the share button; omit to hide it. */
  shareText?: string;
  footer?: ReactNode;
  /** Extra buttons next to share, e.g. play this ayah. */
  actions?: ReactNode;
};

/**
 * One line of a khutbah, verse or dua: Arabic on top, the reader's
 * translation in full underneath, like a Qur'an reader.
 */
export function VerseRow({ number, ar, translit, tr, active, dimmed, shaded, onPress, shareText, footer, actions }: Props) {
  const t = useTheme();
  const { language, settings } = useSettings();
  const { text, fallback } = pickTranslation(tr, language.code);
  const translationLang = fallback ? 'en' : language.code;

  const body = (
    <View style={[styles.row, { backgroundColor: active ? t.accentSoft : shaded ? t.cardAlt : t.card, borderBottomColor: t.border, opacity: dimmed ? 0.55 : 1 }]}>
      {active && <View style={[styles.bar, { backgroundColor: t.gold }]} />}
      <View style={styles.head}>
        {number !== undefined && (
          <View style={{ paddingTop: 6 }}>
            <Star color={t.gold} size={34}>
              <Text style={{ color: t.accentDark, fontSize: 11, fontWeight: '700' }}>{number}</Text>
            </Star>
          </View>
        )}
        {settings.showArabic && ar ? <ArabicText style={{ flex: 1 }}>{ar}</ArabicText> : <View style={{ flex: 1 }} />}
      </View>
      {settings.showTranslit && translit ? <Text style={[styles.translit, { color: t.muted }]}>{translit}</Text> : null}
      {text ? <TranslationText lang={translationLang}>{text}</TranslationText> : null}
      {fallback && text ? <Text style={[styles.fallback, { color: t.faint }]}>Not yet in {language.label}, showing English</Text> : null}
      {(footer || shareText || actions) && (
        <View style={styles.footer}>
          <View style={styles.footerMain}>{footer}</View>
          {actions}
          {shareText && (
            <Pressable accessibilityRole="button" accessibilityLabel="Share" hitSlop={8} onPress={() => Share.share({ message: shareText }).catch(() => {})} style={styles.share}>
              <Icon name="share" size={18} color={t.muted} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );

  return onPress ? (
    <Pressable onPress={onPress} accessibilityHint="Plays from this line">
      {body}
    </Pressable>
  ) : (
    body
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 18, paddingVertical: 18, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  bar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  translit: { fontSize: 14, fontStyle: 'italic', lineHeight: 21 },
  fallback: { fontSize: 11 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  footerMain: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  share: { padding: 4 },
});
