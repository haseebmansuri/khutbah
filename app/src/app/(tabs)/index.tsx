import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { HeartCard } from '@/components/heart-card';
import { Icon, type IconName } from '@/components/icon';
import { JumuahChecklist } from '@/components/jumuah-checklist';
import { KhutbahCard } from '@/components/khutbah-card';
import { Pattern } from '@/components/pattern';
import { PrayerArc } from '@/components/prayer-arc';
import { SkyHero } from '@/components/sky-hero';
import { Display, Text } from '@/components/text';
import { ArabicText, Card, column, ListRow, SectionTitle, TranslationText } from '@/components/ui';
import { api } from '@/lib/api';
import { isFriday } from '@/lib/content/dhikr';
import { HIJRI_MONTHS, fridayTopic, nextFriday, toHijri, upcomingDays, type Upcoming } from '@/lib/content/calendar';
import { data, useData } from '@/lib/data';
import { useT, useUiLocale } from '@/lib/i18n';
import { pickTranslation, useSettings } from '@/lib/languages';
import { quran } from '@/lib/library';
import { formatTime, nextPrayer } from '@/lib/prayer';
import { useQuranProgress } from '@/lib/quran-progress';
import { fonts, radius, TAB_SPACE, useTheme } from '@/lib/theme';
import type { KhutbahSummary } from '@/lib/types';

const DAY = 86400000;

function jumuahWhen(T: ReturnType<typeof useT>, jumuahTime: string, now = new Date()) {
  const friday = nextFriday(now, jumuahTime);
  const days = Math.round((friday.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
  return days === 0 ? T('Today') : days === 1 ? T('Tomorrow') : T('In {n} days', { n: days });
}

/** "Now" only for a period under way (Ramadan); a single day that is today says "Today". */
function upcomingWhen(T: ReturnType<typeof useT>, u: Upcoming) {
  if (u.ongoing && (u.day.days ?? 1) > 1) return T('Now');
  return u.inDays === 0 ? T('Today') : u.inDays === 1 ? T('Tomorrow') : T('In {n} days', { n: u.inDays });
}

/** Share sheet on phones and browsers that have one; elsewhere copy, and say so. */
async function shareText(message: string, say: (note: string) => void) {
  if (Platform.OS !== 'web') return void Share.share({ message }).catch(() => {});
  const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
  try {
    if (nav.share) return void (await nav.share({ text: message }));
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return; // they closed the share sheet
  }
  try {
    await nav.clipboard.writeText(message);
    say('Copied');
  } catch {
    say('Couldn’t copy');
  }
}

// Verses of hope and remembrance, one per day.
const DAILY = ['94:5', '2:286', '13:28', '65:3', '39:53', '2:152', '2:186', '2:153', '3:173', '14:7', '50:16', '29:69', '20:114', '9:40', '65:2', '3:139', '94:6', '2:155'];

function ayahOfTheDay() {
  const keys = DAILY.filter((k) => quran.verses[k]);
  const key = keys[Math.floor(Date.now() / DAY) % keys.length];
  return { key, v: quran.verses[key] };
}

/** A line for this time of day, as in the design. */
function moodLine(T: ReturnType<typeof useT>, now: Date) {
  const h = now.getHours() + now.getMinutes() / 60;
  const line =
    h < 5.5 ? 'The night is quiet. Fajr is coming.'
    : h < 7 ? 'You are up before the sun. May your day be blessed.'
    : h < 12.5 ? 'A new day has begun. Bismillah.'
    : h < 15.5 ? 'Pause for Dhuhr. Your heart needs it too.'
    : h < 18 ? 'The day is turning. Asr is a gift.'
    : h < 19.5 ? 'The sun has set. Breathe, and give thanks.'
    : 'Rest well. Your day is in Allah’s hands.';
  return isFriday(now) && h >= 5.5 && h < 14 ? `${T('Jumuʿah Mubārak.')} ${T(line)}` : T(line);
}

const TILES: { title: string; icon: IconName; go: () => void }[] = [
  { title: 'Qibla', icon: 'compass', go: () => router.push('/qibla') },
  { title: 'Duas', icon: 'hands', go: () => router.push('/duas') },
  { title: 'Learn', icon: 'learn', go: () => router.push('/learn') },
  { title: 'Calendar', icon: 'calendar', go: () => router.push('/calendar') },
  { title: 'Masjids', icon: 'mosque', go: () => router.push('/masjids') },
  { title: 'Library', icon: 'search', go: () => router.push('/khutbahs') },
  { title: 'Bayans', icon: 'video', go: () => router.push('/bayans') },
  { title: 'Reminders', icon: 'bell', go: () => router.push('/reminders') },
];

/** The brand mark: an arch with a crescent and a star. */
export function Mark({ size = 24, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M14 58V30C14 18 22 10 32 4C42 10 50 18 50 30V58" fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M8 58H56" stroke={color} strokeWidth={3.4} strokeLinecap="round" />
      <Path d="M35 24A10 10 0 0 0 35 44A12.5 12.5 0 0 1 35 24Z" fill={color} />
      <Path d="M41 23l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z" fill={color} />
    </Svg>
  );
}

export default function Today() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { language, settings } = useSettings();
  const T = useT();
  const locale = useUiLocale();
  const [now, setNow] = useState(() => new Date());
  const [items, setItems] = useState<KhutbahSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const hijri = toHijri(now);
  const upcoming = upcomingDays().slice(0, 3);
  const { key, v } = ayahOfTheDay();
  const ayahTr = pickTranslation(v.tr, language.code);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    api.khutbahs().then(setItems, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!shareNote) return;
    const timer = setTimeout(() => setShareNote(null), 2500);
    return () => clearTimeout(timer);
  }, [shareNote]);

  const date = `${now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })} · ${hijri.d} ${HIJRI_MONTHS[hijri.m - 1].name} ${hijri.y} AH`;

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={{ paddingBottom: TAB_SPACE }}>
      <SkyHero now={now} top={insets.top}>
        <View style={[column, { gap: 4 }]}>
          <View style={styles.brandRow}>
            <View style={styles.brand}>
              <Mark size={24} color={t.gold} />
              <Text style={{ color: t.gold, fontFamily: fonts.display, fontSize: 16, letterSpacing: 2.2 }}>KHUTBAH</Text>
            </View>
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel={`Settings. Language: ${language.label}`} style={[styles.langPill, { borderColor: t.border, backgroundColor: t.night ? 'rgba(255,255,255,0.06)' : 'rgba(255,253,248,0.6)' }]}>
              <Icon name="globe" size={14} color={t.text} />
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 13 }}>{language.native}</Text>
            </Pressable>
          </View>
          <Text style={{ color: t.muted, fontSize: 12.5, letterSpacing: 0.3 }}>{date}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <ArabicText size={19} style={{ color: t.text, lineHeight: 34, textAlign: 'left', writingDirection: 'ltr' }}>السلام عليكم</ArabicText>
            <Text style={{ color: t.text, fontSize: 15, opacity: 0.85 }}>{T('Assalamu alaikum')}</Text>
          </View>
          <Animated.Text key={moodLine(T, now)} entering={FadeIn.duration(600)} style={{ color: t.text, fontFamily: fonts.display, fontSize: 20, lineHeight: 26, maxWidth: 340, marginBottom: 10 }}>
            {moodLine(T, now)}
          </Animated.Text>
          <Countdown now={now} />
        </View>
      </SkyHero>

      <View style={[column, { paddingHorizontal: 16, gap: 14 }]}>
        <PrayerArc now={now} />
        <LiveCard />
        {isFriday(now) && <JumuahChecklist />}
        <HeartCard />

        <Card>
          <View style={styles.ayahHead}>
            <Text style={{ color: t.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 }}>{T('AYAH OF THE DAY')}</Text>
            <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>
              {v.surahName} {key}
            </Text>
          </View>
          <ArabicText size={27} style={{ textAlign: 'center', marginTop: 6 }}>{v.ar}</ArabicText>
          <TranslationText lang={ayahTr.fallback ? 'en' : language.code} size={15} style={{ textAlign: ayahTr.fallback || language.code !== 'ur' ? 'center' : 'right', color: t.muted, marginTop: 4 }}>
            {ayahTr.text}
          </TranslationText>
          <View style={styles.ayahFoot}>
            <Pressable onPress={() => router.push({ pathname: '/quran/[n]', params: { n: String(v.surah), ayah: String(v.ayah) } })} accessibilityRole="link" hitSlop={6}>
              <Text style={{ color: t.accent, fontWeight: '700' }}>{T('Read surah')}</Text>
            </Pressable>
            <Pressable onPress={() => shareText(`${v.ar}\n\n${ayahTr.text}\n\n(Qur’an ${key})`, (note) => setShareNote(T(note)))} accessibilityRole="button" accessibilityLabel="Share" hitSlop={8}>
              <Icon name="share" size={18} color={t.muted} />
            </Pressable>
            {shareNote ? (
              <Text accessibilityLiveRegion="polite" style={[styles.note, { backgroundColor: t.text, color: t.background }]}>
                {shareNote}
              </Text>
            ) : null}
          </View>
        </Card>

        <View style={styles.tiles}>
          {TILES.map((x, i) => (
            <Animated.View key={x.title} entering={FadeInDown.delay(i * 40).duration(400)} style={styles.tileWrap}>
              <Pressable onPress={x.go} accessibilityRole="link" style={({ pressed }) => [styles.tile, { backgroundColor: t.card, borderColor: t.border, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                <Icon name={x.icon} size={22} color={t.gold} strokeWidth={1.7} />
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>{T(x.title)}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>

        <ContinueCard now={now} />

        <SectionTitle action={T('Calendar')} onAction={() => router.push('/calendar')}>{T('Coming up')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {upcoming.map((u, i) => {
            const when = upcomingWhen(T, u);
            const hijriDay = `${u.day.day} ${HIJRI_MONTHS[u.day.month - 1].name}`;
            return (
              <Pressable
                key={u.day.slug}
                onPress={() => router.push({ pathname: '/calendar/[slug]', params: { slug: u.day.slug } })}
                accessibilityRole="link"
                accessibilityLabel={`${u.day.title}, ${when}, ${u.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, ${hijriDay}`}
                style={[styles.upRow, i < upcoming.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
                <View style={[styles.upDate, { backgroundColor: t.goldSoft }]}>
                  <Text style={{ color: t.gold, fontWeight: '700', fontSize: 18 }}>{u.date.getDate()}</Text>
                  <Text style={{ color: t.gold, fontSize: 11, fontWeight: '700' }}>{u.date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{u.day.title}</Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>
                    {when} · {hijriDay}
                  </Text>
                </View>
                <Icon name="chevron" size={18} color={t.faint} />
              </Pressable>
            );
          })}
        </Card>

        <SectionTitle action={T('All')} onAction={() => router.push('/jumuah')}>{T('Recent khutbahs')}</SectionTitle>
        {!items && !error && <ActivityIndicator style={{ margin: 24 }} color={t.accent} />}
        {error && <Text style={{ color: t.live }}>Couldn’t load khutbahs. ({error})</Text>}
        {items?.slice(0, 2).map((k) => <KhutbahCard key={k.id} k={k} />)}

        <Card style={{ padding: 0 }}>
          <ListRow icon="mosque" title={T('For masjids')} subtitle={T('Live khutbah translation, TV screen, QR poster and timings')} onPress={() => router.push('/mosque')} last />
        </Card>

        <View style={[styles.promise, { backgroundColor: t.goldSoft }]}>
          <Icon name="shield" size={20} color={t.gold} />
          <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 19 }}>
            {T('Qur’an text is always the verified original. Every translation and dua shows whether a scholar has reviewed it. No account. Only anonymous diagnostics, which you can turn off in Settings.')}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

/** "Next: Fajr at 5:47 am" and the time left, second by second. */
function Countdown({ now }: { now: Date }) {
  const t = useTheme();
  const T = useT();
  const { settings } = useSettings();
  const place = settings.place;
  if (!place) {
    return (
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={[styles.cityBtn, { borderColor: t.gold }]}>
        <Icon name="clock" size={16} color={t.gold} />
        <Text style={{ color: t.text, fontWeight: '700' }}>{T('Choose your city for prayer times')}</Text>
      </Pressable>
    );
  }
  const next = nextPrayer(place, settings.madhab, now);
  const secs = Math.max(0, Math.round((next.time.getTime() - now.getTime()) / 1000));
  const parts = [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60].map((n) => String(n).padStart(2, '0'));
  const urgent = secs <= 60;
  return (
    <View accessible accessibilityLabel={`${T('Next')}: ${T(next.name)} ${formatTime(next.time, place.tz)}`}>
      <Text style={{ color: t.text, fontSize: 14 }}>
        {T('Next')}: <Text style={{ color: t.text, fontWeight: '700' }}>{T(next.name)}</Text> {T('at')} {formatTime(next.time, place.tz)}
      </Text>
      <View style={styles.count}>
        {parts.map((p, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {i > 0 && <Text style={[styles.sep, { color: t.faint }]}>:</Text>}
            <Text style={[styles.digits, { color: urgent ? t.gold : t.text }]}>{p}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The khutbah card: next Jumu'ah, a fitting topic, and the ways to follow it. */
function LiveCard() {
  const T = useT();
  const { settings } = useSettings();
  const when = jumuahWhen(T, settings.jumuahTime);
  const topic = fridayTopic(new Date(), settings.jumuahTime);
  const GOLD = '#E3C27A';
  return (
    <Animated.View entering={FadeInDown.duration(500)} style={[styles.live, { borderColor: 'rgba(227,194,122,0.45)' }]}>
      <Pattern color={GOLD} opacity={0.1} size={56} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[styles.liveDot, { backgroundColor: '#E9785E' }]} />
        <Text style={{ color: GOLD, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 }}>{`${T('JUMUʿAH')} · ${when.toUpperCase()}`}</Text>
      </View>
      <Display style={{ color: '#F5F1E6', fontSize: 26, lineHeight: 32 }}>{T('Every word of the khutbah, in your language')}</Display>
      <Pressable
        onPress={() => {
          const slug = topic.season?.slug ?? topic.topic?.slug;
          router.push(slug ? { pathname: '/calendar/[slug]', params: { slug } } : '/calendar');
        }}
        accessibilityRole="link">
        <Text style={{ color: 'rgba(245,241,230,0.72)', fontSize: 13 }}>
          {T('A fitting topic this week')}: <Text style={{ color: '#F5F1E6', fontWeight: '700' }}>{topic.title}</Text>
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
        <Pressable onPress={() => router.push('/join')} accessibilityRole="button" style={({ pressed }) => [styles.liveBtn, { backgroundColor: GOLD, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Icon name="scan" size={16} color="#17130A" />
          <Text style={{ color: '#17130A', fontWeight: '700' }}>{T('Join my mosque')}</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/console')} accessibilityRole="button" style={({ pressed }) => [styles.liveBtn, { borderWidth: 1, borderColor: 'rgba(245,241,230,0.35)', transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Icon name="mic" size={16} color="#F5F1E6" />
          <Text style={{ color: '#F5F1E6', fontWeight: '700' }}>{T('Start the khutbah')}</Text>
        </Pressable>
      </View>
      <Text style={{ color: 'rgba(245,241,230,0.72)', fontSize: 12, lineHeight: 18 }}>{T('One phone near the loudspeaker starts the khutbah; everyone else joins with its code.')}</Text>
      <Pressable onPress={() => router.push('/listen')} accessibilityRole="link" style={{ alignSelf: 'flex-start', paddingVertical: 2 }}>
        <Text style={{ color: 'rgba(245,241,230,0.72)', fontSize: 13 }}>
          {T('Listen with my phone')} <Text style={{ color: 'rgba(245,241,230,0.5)' }}>· {T('less accurate')}</Text>
        </Text>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/live/[code]', params: { code: 'DEMO01' } })} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <Text style={{ color: GOLD, fontWeight: '700' }}>{T('See a sample khutbah →')}</Text>
      </Pressable>
      <ArabicText size={20} style={{ color: '#F5F1E6', opacity: 0.35, lineHeight: 34, textAlign: 'center' }} >إِنَّ الْحَمْدَ لِلَّهِ نَحْمَدُهُ وَنَسْتَعِينُهُ وَنَسْتَغْفِرُهُ</ArabicText>
    </Animated.View>
  );
}

/** Where the reader left off, as a ring; on Friday, Al-Kahf. */
function ContinueCard({ now }: { now: Date }) {
  const t = useTheme();
  const T = useT();
  const progress = useQuranProgress();
  const surahs = useData(() => data.surahs(), []);
  const friday = isFriday(now);
  const last = progress.last;
  const kahf = friday && last?.surah !== 18;
  const n = kahf ? 18 : last?.surah;
  if (!n) return null;
  const info = surahs.value?.[n - 1];
  const ayah = kahf ? 0 : (last?.ayah ?? 0);
  const of = info?.ayahs ?? 0;
  const frac = of ? ayah / of : 0;
  const R = 22;
  const C = 2 * Math.PI * R;
  const title = kahf ? T('It’s Friday: read Al-Kahf') : friday && n === 18 ? T('It’s Friday: continue Al-Kahf') : T('Continue {name}', { name: info?.name ?? '' });
  const minsLeft = of ? Math.max(1, Math.round((of - ayah) * 0.12)) : 0;
  return (
    <Pressable onPress={() => router.push({ pathname: '/quran/[n]', params: ayah ? { n: String(n), ayah: String(ayah) } : { n: String(n) } })} accessibilityRole="link" style={({ pressed }) => [styles.cont, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.9 : 1 }]}>
      <Svg width={56} height={56} viewBox="0 0 56 56">
        <Circle cx={28} cy={28} r={R} stroke={t.border} strokeWidth={5} fill="none" />
        <Circle cx={28} cy={28} r={R} stroke={t.gold} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 28 28)" />
      </Svg>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
        {of > 0 && (
          <Text style={{ color: t.muted, fontSize: 13 }}>
            {ayah ? T('Ayah {n} of {m}', { n: ayah, m: of }) : T('{m} ayat', { m: of })} · {T('about {n} min left', { n: minsLeft })}
          </Text>
        )}
      </View>
      {info && <ArabicText size={24} style={{ color: t.gold, lineHeight: 40 }}>{info.ar}</ArabicText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  count: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  digits: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 72, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  sep: { fontFamily: fonts.bold, fontSize: 44, marginHorizontal: 4, marginTop: -6 },
  cityBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  live: { borderRadius: radius.lg, borderWidth: 1, padding: 20, gap: 10, overflow: 'hidden', backgroundColor: '#123528' },
  liveDot: { width: 9, height: 9, borderRadius: 5 },
  liveBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 999 },
  ayahHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ayahFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  note: { position: 'absolute', right: -6, bottom: 28, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', fontSize: 12, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  tileWrap: { width: '25%', padding: 5 },
  tile: { aspectRatio: 1, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  cont: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.lg, borderWidth: 1, padding: 16 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  upDate: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  promise: { flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 16, padding: 14, marginTop: 16 },
});
