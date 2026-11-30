import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Pattern } from '@/components/pattern';
import { LanguageList, PlacePicker } from '@/components/setup';
import { Display, Text } from '@/components/text';
import { Button, column } from '@/components/ui';
import { uiLanguage, useT } from '@/lib/i18n';
import { languageByCode, useSettings } from '@/lib/languages';
import { radius, useTheme } from '@/lib/theme';

const WAYS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'live', title: 'Join your masjid', body: 'Scan the code on the wall or type it in. The imam’s words appear in your language as he speaks.' },
  { icon: 'mic', title: 'Listen with your phone', body: 'No code? Hold your phone up during the khutbah. It hears the Arabic, finds the Qur’an verses and translates.' },
  { icon: 'book', title: 'Read and learn', body: 'Qur’an, hadith, duas, bayans and the Islamic calendar, in seven Indian languages.' },
];

// The same promises as in Settings (which also has the opt-in khutbah text line).
// Diagnostics are on from the start, so the listener is told here, with how to turn them off.
const PROMISES = [
  'No account and no ads.',
  'Your location and saved khutbahs stay on this phone.',
  'Khutbah audio is never stored, sold or used to train AI.',
  'Anonymous diagnostics (errors and how the app is used, never audio or your name) help us fix problems. Turn them off in Settings, under Privacy.',
  'Qur’an is shown from established translations, never machine-translated.',
];

const STEPS = ['Welcome', 'Language', 'Your city', 'Our promise'] as const;

/** The page to open after the welcome: a path inside the app, never another site or the welcome itself. */
const afterWelcome = (next?: string) => (next && /^\/(?![/\\])/.test(next) && !next.startsWith('/welcome') ? next : '/');

export default function Welcome() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const T = useT();
  const params = useLocalSearchParams<{ step?: string; next?: string }>();
  // Each step is its own screen with the step in the URL, so the browser or
  // Android back button returns to the previous step instead of leaving the app.
  const step = Math.min(Math.max(Math.floor(Number(params.step)) || 0, 0), STEPS.length - 1);
  // Urdu reads right to left: Back sits on the right, the progress fills from the right.
  const row = languageByCode(uiLanguage(settings)).rtl ? 'row-reverse' : 'row';

  const go = (n: number) => router.push({ pathname: '/welcome', params: { step: String(n), ...(params.next ? { next: params.next } : {}) } });
  // Opened straight at a later step (a reload), there is no earlier screen to return to.
  const back = () => (router.canGoBack() ? router.back() : router.setParams({ step: String(step - 1) }));
  const finish = () => {
    update({ onboarded: true });
    // Clear the steps from history so back doesn't reopen the welcome, then open the page they came for.
    if (router.canDismiss()) router.dismissAll();
    router.replace(afterWelcome(params.next) as Href);
  };
  const next = () => (step < STEPS.length - 1 ? go(step + 1) : finish());

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={[styles.hero, { backgroundColor: t.hero, paddingTop: insets.top + 28 }]}>
          <Pattern color={t.gold} opacity={0.22} />
          <View style={[column, { paddingHorizontal: 22, gap: 10 }]}>
            <View style={{ flexDirection: row }}>
              <Icon name="mosque" size={34} color={t.gold} />
            </View>
            <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 }}>
              {T('STEP {a} OF {b}', { a: step + 1, b: STEPS.length })}
            </Text>
            <Display style={{ color: t.heroText, fontSize: 32, lineHeight: 40 }}>
              {T(step === 0 ? 'Understand every khutbah' : step === 1 ? 'Which language do you read best?' : step === 2 ? 'Where do you pray?' : 'Our promise to you')}
            </Display>
            <Text style={{ color: t.heroMuted, fontSize: 16, lineHeight: 24 }}>
              {T(step === 0
                ? 'The Friday khutbah, translated live into your language, with the Qur’an and duas beside it.'
                : step === 1
                  ? 'Translations, notes and read-aloud will use this. You can change it any time in Settings.'
                  : step === 2
                    ? 'For prayer times, your Jumu’ah time and the qibla. You can skip this.'
                    : 'What we will and won’t do with what you share.')}
            </Text>
            <View style={{ flexDirection: row, gap: 6, marginTop: 6 }}>
              {STEPS.map((s, i) => (
                <View key={s} style={{ height: 4, flex: 1, borderRadius: 2, backgroundColor: i <= step ? t.gold : 'rgba(255,255,255,0.18)' }} />
              ))}
            </View>
          </View>
        </View>

        <View style={[column, { paddingHorizontal: 20, gap: 12 }]}>
          {step === 0 &&
            WAYS.map((w) => (
              <View key={w.title} style={[styles.way, { flexDirection: row, backgroundColor: t.card, borderColor: t.border }]}>
                <View style={[styles.wayIcon, { backgroundColor: t.accentSoft }]}>
                  <Icon name={w.icon} size={22} color={t.accent} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{T(w.title)}</Text>
                  <Text style={{ color: t.muted, lineHeight: 21 }}>{T(w.body)}</Text>
                </View>
              </View>
            ))}
          {step === 1 && <LanguageList />}
          {step === 2 && <PlacePicker />}
          {step === 3 && (
            <View style={[styles.way, { backgroundColor: t.card, borderColor: t.border, flexDirection: 'column', gap: 14 }]}>
              {PROMISES.map((p) => (
                <View key={p} style={{ flexDirection: row, gap: 10 }}>
                  <Icon name="shield" size={18} color={t.ok} />
                  <Text style={{ color: t.text, flex: 1, lineHeight: 21 }}>{T(p)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: t.background, borderTopColor: t.border, paddingBottom: insets.bottom + 14 }]}>
        <View style={[column, { flexDirection: row, gap: 10, paddingHorizontal: 20 }]}>
          {step > 0 && <Button kind="secondary" label={T('Back')} onPress={back} />}
          {step === 2 && <Button kind="secondary" label={T('Skip')} onPress={next} />}
          <Button style={{ flex: 1 }} label={T(step === STEPS.length - 1 ? 'Start' : 'Continue')} icon={step === STEPS.length - 1 ? 'check' : undefined} onPress={next} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingBottom: 26, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, marginBottom: 18 },
  way: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  wayIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
