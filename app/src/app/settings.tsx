import { router } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/text';

import app from '../../app.json';
import { Icon, type IconName } from '@/components/icon';
import { LanguageList, PlacePicker } from '@/components/setup';
import { VoicePicker } from '@/components/voice-picker';
import { ArabicText, Chip, confirmDestructive, ExternalLink, Page, SectionTitle, Segmented, TranslationText } from '@/components/ui';
import { UI_LANGUAGES, useT } from '@/lib/i18n';
import { useSettings, type TextSize } from '@/lib/languages';
import { quran } from '@/lib/library';
import { clearProgress } from '@/lib/quran-progress';
import { anyReminder } from '@/lib/reminders';
import { clearSaved, useSavedKhutbahs } from '@/lib/sessions';
import { speakLine, speakTranslation, stopSpeaking } from '@/lib/speech';
import { radius, shadow, useTheme } from '@/lib/theme';

const JUMUAH_TIMES = ['12:30', '12:45', '13:00', '13:15', '13:30', '13:45', '14:00', '14:15'];
const RATES = [
  { value: '0.8', label: 'Slow' },
  { value: '0.95', label: 'Normal' },
  { value: '1.1', label: 'Fast' },
];

export default function SettingsScreen() {
  const t = useTheme();
  const { settings, update, language } = useSettings();
  const T = useT();
  const saved = useSavedKhutbahs() ?? [];
  const verse = quran.verses['94:5'];
  const rate = RATES.reduce((a, b) => (Math.abs(Number(b.value) - settings.readRate) < Math.abs(Number(a.value) - settings.readRate) ? b : a)).value;

  return (
    <Page contentStyle={{ paddingTop: 8 }}>
      <SectionTitle>{T('Translation language')}</SectionTitle>
      <LanguageList />
      {UI_LANGUAGES.includes(language.code) && (
        <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 8, marginTop: 12 }]}>
          <Label icon="globe" text={T('App language')} />
          <Segmented<'auto' | 'en'>
            value={settings.appLanguage}
            onChange={(v) => update({ appLanguage: v })}
            options={[
              { value: 'auto', label: `${T('Same as translation')} (${language.native})` },
              { value: 'en', label: 'English' },
            ]}
          />
        </View>
      )}

      <SectionTitle>{T('Prayer times and qibla')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 18 }]}>
        <PlacePicker />
        <View style={{ gap: 8 }}>
          <Label icon="clock" text={T('Asr time')} />
          <Segmented<'hanafi' | 'shafi'>
            value={settings.madhab}
            onChange={(v) => update({ madhab: v })}
            options={[
              { value: 'hanafi', label: T('Hanafi (later)') },
              { value: 'shafi', label: T('Shafi‘i, Maliki, Hanbali') },
            ]}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Label icon="mosque" text={T('Jumu‘ah jama‘at at my masjid')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {JUMUAH_TIMES.map((x) => <Chip key={x} label={to12h(x)} on={settings.jumuahTime === x} onPress={() => update({ jumuahTime: x })} />)}
          </View>
        </View>
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
          Times use the University of Islamic Sciences, Karachi method, common in India and Pakistan. Always follow your local masjid’s timetable where it differs.
        </Text>
      </View>

      <SectionTitle>{T('Reminders')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card }]}>
        <Row icon="bell" title={T('Prayer and Jumu‘ah reminders')} sub={T(anyReminder(settings.reminders) ? 'On' : 'Off')} onPress={() => router.push('/reminders')} last />
      </View>

      <SectionTitle>{T('Reading')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 16 }]}>
        <View style={{ gap: 8 }}>
          <Label icon="text" text={T('Text size')} />
          <Segmented<TextSize>
            value={settings.textSize}
            onChange={(v) => update({ textSize: v })}
            options={[
              { value: 'S', label: T('Small') },
              { value: 'M', label: T('Normal') },
              { value: 'L', label: T('Large') },
              { value: 'XL', label: T('Extra large') },
              { value: 'XXL', label: T('Huge') },
            ]}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Label icon="library" text={T('Khutbah view')} />
          <Segmented<'lines' | 'full'>
            value={settings.view}
            onChange={(v) => update({ view: v })}
            options={[
              { value: 'lines', label: T('Line by line') },
              { value: 'full', label: T('Full translation') },
            ]}
          />
        </View>
        <Toggle label={T('Show Arabic')} value={settings.showArabic} onChange={(v) => update({ showArabic: v })} />
        <Toggle label={T('Show transliteration (Roman)')} value={settings.showTranslit} onChange={(v) => update({ showTranslit: v })} />

        <View style={[styles.preview, { backgroundColor: t.cardAlt, borderColor: t.border }]}>
          {settings.showArabic && <ArabicText>{verse.ar}</ArabicText>}
          {settings.showTranslit && <Text style={{ color: t.muted, fontStyle: 'italic' }}>{verse.translit}</Text>}
          <TranslationText lang={language.code}>{language.code === 'ur-Latn' ? ROMAN_URDU_PREVIEW : (verse.tr[language.code] ?? verse.tr.en)}</TranslationText>
        </View>
      </View>

      <SectionTitle>{T('Read aloud')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 12 }]}>
        <Label icon="volume" text={T('Speed')} />
        <Segmented value={rate} onChange={(v) => update({ readRate: Number(v) })} options={RATES.map((r) => ({ ...r, label: T(r.label) }))} />
        <Label icon="mic" text={T('Voice')} />
        <VoicePicker />
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Pressable accessibilityRole="button" onPress={() => speakTranslation({ ...verse.tr, 'ur-Latn': ROMAN_URDU_PREVIEW }, language.code, Number(rate))}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Hear a sample')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={stopSpeaking}>
            <Text style={{ color: t.muted, fontWeight: '700' }}>{T('Stop')}</Text>
          </Pressable>
        </View>
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
          Read-aloud uses your phone’s own voices. If nothing plays in Hindi, Urdu or Tamil, add that voice in your phone’s text-to-speech settings.
        </Text>
      </View>

      <SectionTitle>{T('Your data')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card }]}>
        <Row
          icon="trash"
          title={T('Delete saved khutbahs')}
          sub={saved.length ? `${saved.length} saved on this phone` : 'Nothing saved yet'}
          onPress={() => saved.length && confirmDestructive('Delete saved khutbahs?', 'Every saved khutbah and its notes will be removed from this phone.', () => clearSaved())}
        />
        <Row icon="bookmark" title={T('Clear Qur’an bookmarks and last read')} onPress={() => confirmDestructive('Clear Qur’an progress?', 'Your bookmarks and last-read place will be removed.', clearProgress, 'Clear')} />
        <Row icon="reset" title={T('Show the welcome again')} sub="Pick language and city from the start" onPress={() => { update({ onboarded: false }); router.replace('/welcome'); }} last />
      </View>

      <SectionTitle>{T('Privacy')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 12 }]}>
        <Toggle label={T('Send anonymous diagnostics')} value={settings.diagnostics} onChange={(v) => update({ diagnostics: v, ...(v ? {} : { shareText: false }) })} />
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: -6 }}>{T('Errors and how the app is used (never audio, your name or an account), so problems can be fixed. On unless you turn it off.')}</Text>
        <Toggle label={T('Help improve accuracy')} value={settings.diagnostics && settings.shareText} onChange={(v) => update({ shareText: v, ...(v ? { diagnostics: true } : {}) })} />
        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: -6 }}>{T('Also send the khutbah text the app heard (not the audio), so recognition and translation can be checked and improved. Off unless you turn it on.')}</Text>
      </View>

      <SectionTitle>{T('Our promise')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 12 }]}>
        {PROMISES.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: 10 }}>
            <Icon name="shield" size={18} color={t.ok} />
            <Text style={{ color: t.text, flex: 1, lineHeight: 20 }}>{T(p)}</Text>
          </View>
        ))}
      </View>

      <SectionTitle>{T('Sources')}</SectionTitle>
      <View style={[styles.card, shadow, { backgroundColor: t.card, padding: 16, gap: 10 }]}>
        {SOURCES.map(([what, from, href]) => (
          <View key={what} style={{ gap: 2 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{what}</Text>
            <ExternalLink href={href} style={{ fontSize: 13 }}>{from}</ExternalLink>
          </View>
        ))}
        <Text style={{ color: t.faint, fontSize: 12, lineHeight: 18 }}>
          Khutbah translations are produced by machine and marked as such until a scholar reviews them. For rulings, ask a qualified scholar.
        </Text>
        <Pressable onPress={() => router.push('/credits')} accessibilityRole="link" style={{ paddingVertical: 4 }}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>All sources and licences →</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/mosque')} accessibilityRole="link" style={{ paddingVertical: 4 }}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>For masjids: the mosque dashboard →</Text>
        </Pressable>
      </View>

      <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', marginTop: 18 }}>
        Khutbah {app.expo.version} · made for Indian masjids
      </Text>
    </Page>
  );
}

function to12h(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// Roman Urdu has no published Qur'an translation yet, so its preview line is ours.
const ROMAN_URDU_PREVIEW = 'To yaqeenan mushkil ke saath aasani bhi hai.';

// The same promises the welcome shows (welcome.tsx), plus the opt-in khutbah text line.
const PROMISES = [
  'No account and no ads.',
  'Your location and saved khutbahs stay on this phone.',
  'Khutbah audio is never stored, sold or used to train AI.',
  'Anonymous diagnostics (errors and how the app is used, never audio or your name) help us fix problems. Turn them off in Settings, under Privacy.',
  'The khutbah text is sent only if you turn on “Help improve accuracy”.',
  'Qur’an is shown from established translations, never machine-translated.',
];

const SOURCES: [string, string, string][] = [
  ['Qur’an text and translations', 'Tanzil and fawazahmed0/quran-api', 'https://github.com/fawazahmed0/quran-api'],
  ['Hadith collections', 'fawazahmed0/hadith-api', 'https://github.com/fawazahmed0/hadith-api'],
  ['Recitation', 'Mishary Alafasy via everyayah.com', 'https://everyayah.com'],
  ['Prayer times', 'adhan-js (Batoul Apps)', 'https://github.com/batoulapps/adhan-js'],
];

function Row({ icon, title, sub, onPress, last }: { icon: IconName; title: string; sub?: string; onPress: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={18} color={t.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '700' }}>{title}</Text>
        {sub ? <Text style={{ color: t.muted, fontSize: 13 }}>{sub}</Text> : null}
      </View>
      <Icon name="chevron" size={16} color={t.faint} />
    </Pressable>
  );
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon name={icon} size={16} color={t.muted} />
      <Text style={{ color: t.text, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: t.text, fontWeight: '600', flex: 1 }}>{label}</Text>
      {/* Named by its label, or a screen reader only says "switch, on". */}
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.border }} thumbColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 56 },
  preview: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
});
