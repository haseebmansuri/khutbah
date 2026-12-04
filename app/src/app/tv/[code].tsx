import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { TopFade } from '@/components/live-session';
import { FollowScroll, LiveArabic, LiveTranslation, TV_PALETTE } from '@/components/live-text';
import { QrCode } from '@/components/qr-code';
import { Text } from '@/components/text';
import { LANGUAGES, useSettings } from '@/lib/languages';
import { useT } from '@/lib/i18n';
import { joinLink } from '@/lib/links';
import { useLiveCaptions } from '@/lib/use-live-captions';

// The mosque TV or projector: only the khutbah in big text, the Arabic above its translation.
// Open it on any smart-TV browser:
//   <site>/tv/CODE?lang=ur        (the translation shown; the remote's left/right arrows change it)
//   <site>/tv/CODE?lang=ur&qr=1   (adds the side panel with the masjid's name and a QR code to follow on a phone)

export default function TvScreen() {
  const { code, lang, qr } = useLocalSearchParams<{ code: string; lang?: string; qr?: string }>();
  const withSide = qr === '1';
  const { language } = useSettings();
  const T = useT();
  const [shown, setShown] = useState(() => (lang && LANGUAGES.some((l) => l.code === lang) ? lang : language.code));
  const live = useLiveCaptions(String(code ?? '').toUpperCase());
  const { width, height } = useWindowDimensions();
  const landscape = width >= height && width >= 700;
  // Text grows with the screen: readable from the back of a prayer hall on a 1080p TV.
  const base = Math.max(18, Math.min(width / 40, height / 22));

  useEffect(() => {
    activateKeepAwakeAsync('tv').catch(() => {});
    return () => {
      deactivateKeepAwake('tv').catch(() => {});
    };
  }, []);

  const offered = LANGUAGES.filter((l) => !live.session?.languages || live.session.languages.includes(l.code));
  // The remote's left/right arrows change the translation (there are no buttons on screen).
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const codes = offered.map((l) => l.code);
      setShown((cur) => codes[(codes.indexOf(cur) + (e.key === 'ArrowRight' ? 1 : codes.length - 1)) % codes.length] ?? cur);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [offered]);
  const ended = live.status === 'ended' || live.status === 'waiting';
  const onAir = live.status === 'live' && !live.session?.onHold;
  const statusText = live.error ? live.error : ended ? `${T('Khutbah ended')} · جزاكم الله خيرا` : live.session?.onHold ? T('Paused') : live.status === 'live' ? T('Live') : live.status === 'reconnecting' ? T('Reconnecting…') : T('Connecting…');
  const qrSize = Math.round(Math.min(landscape ? width * 0.16 : width * 0.32, 300));
  const dark = { bg: '#0b1f1a', side: '#10302a', text: '#f3efe3', muted: '#9fb7ae', gold: '#d7c58f' };

  const side = (
    <View style={[styles.side, { backgroundColor: dark.side, width: landscape ? Math.max(260, width * 0.22) : '100%', flexDirection: landscape ? 'column' : 'row' }]}>
      <View style={{ gap: 6, flex: landscape ? undefined : 1 }}>
        <Text style={{ color: dark.text, fontSize: base * 0.9, fontWeight: '700' }} numberOfLines={2}>
          {live.session?.mosque ?? ' '}
        </Text>
        <Text style={{ color: dark.muted, fontSize: base * 0.6 }} numberOfLines={2}>
          {live.session?.title ?? ''}
        </Text>
        <View style={[styles.pill, { backgroundColor: onAir ? '#B4442C' : 'rgba(255,255,255,0.12)' }]} accessibilityLiveRegion="polite">
          {onAir && <View style={styles.dot} />}
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: base * 0.5, letterSpacing: 1 }}>{statusText.toUpperCase()}</Text>
        </View>
      </View>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <QrCode value={joinLink(String(code).toUpperCase())} size={qrSize} label="Scan to follow the khutbah on your phone" />
        <Text style={{ color: dark.text, fontSize: base * 0.55, textAlign: 'center' }}>{T('Scan to follow in your language')}</Text>
        <Text style={{ color: dark.gold, fontSize: base * 0.8, fontWeight: '700', letterSpacing: 3 }}>{String(code).toUpperCase()}</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: dark.bg, flexDirection: landscape ? 'row' : 'column' }}>
      <Stack.Screen options={{ headerShown: false, title: `${live.session?.mosque ?? 'Khutbah'} · TV` }} />
      <View style={{ flex: 1, padding: base, gap: base * 0.6 }}>
        {!onAir && !withSide && (
          <Text style={{ color: live.error ? '#e8a08f' : dark.muted, fontSize: base * 0.55, textAlign: 'center' }} accessibilityLiveRegion="polite">
            {statusText}
          </Text>
        )}
        {withSide && <View style={styles.langs} accessibilityRole="tablist">
          {offered.map((l) => (
            <Pressable key={l.code} accessibilityRole="tab" accessibilityState={{ selected: l.code === shown }} onPress={() => setShown(l.code)} style={[styles.lang, { borderColor: l.code === shown ? dark.gold : 'rgba(255,255,255,0.18)' }]}>
              <Text style={{ color: l.code === shown ? dark.gold : dark.muted, fontSize: 13, fontWeight: '700' }}>{l.native}</Text>
            </Pressable>
          ))}
        </View>}
        {live.finals.length === 0 && !live.partial ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <Text style={{ color: dark.muted, fontSize: base, textAlign: 'center' }}>{ended ? T('The khutbah has ended.') : T('The khutbah will appear here when the imam begins.')}</Text>
          </View>
        ) : (
          <>
            <View style={{ flex: 1.2 }}>
              <FollowScroll>
                <LiveArabic finals={live.finals.slice(-12)} partial={live.partial} waiting={!live.partial && !ended} size={base * 1.5} color={dark.text} palette={TV_PALETTE} />
              </FollowScroll>
              <TopFade color={dark.bg} />
            </View>
            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.12)' }} />
            <View style={{ flex: 1 }}>
              <FollowScroll>
                <LiveTranslation finals={live.finals.slice(-12)} lang={shown} size={base} color={dark.gold} live={!ended} empty=" " palette={TV_PALETTE} />
              </FollowScroll>
              <TopFade color={dark.bg} />
            </View>
          </>
        )}
      </View>
      {withSide && side}
    </View>
  );
}

const styles = StyleSheet.create({
  side: { padding: 28, gap: 20, justifyContent: 'space-between', alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lang: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
});
