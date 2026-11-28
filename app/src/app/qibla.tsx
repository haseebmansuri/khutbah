import { router, Stack } from 'expo-router';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { Button, column, Empty } from '@/components/ui';
import { useSettings } from '@/lib/languages';
import { qiblaBearing } from '@/lib/prayer';
import { useTheme } from '@/lib/theme';

type Heading = number | null;

/** Device heading in degrees from north, from the magnetometer on phones or device orientation on the web. */
function useHeading(): Heading {
  const [heading, setHeading] = useState<Heading>(null);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const w = globalThis as unknown as { addEventListener?: (n: string, f: (e: { alpha: number | null; webkitCompassHeading?: number }) => void) => void; removeEventListener?: (n: string, f: unknown) => void };
      const onOrient = (e: { alpha: number | null; webkitCompassHeading?: number }) => {
        if (e.webkitCompassHeading != null) setHeading(e.webkitCompassHeading);
        else if (e.alpha != null) setHeading((360 - e.alpha) % 360);
      };
      w.addEventListener?.('deviceorientationabsolute', onOrient);
      w.addEventListener?.('deviceorientation', onOrient);
      return () => {
        w.removeEventListener?.('deviceorientationabsolute', onOrient);
        w.removeEventListener?.('deviceorientation', onOrient);
      };
    }
    // Phones: the OS compass, corrected to true north when location permission is given.
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    Location.requestForegroundPermissionsAsync()
      .then(({ granted }) => (granted ? Location.watchHeadingAsync((h) => setHeading(h.trueHeading >= 0 ? h.trueHeading : h.magHeading)) : null))
      .then((s) => {
        if (cancelled) s?.remove();
        else sub = s;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);
  return heading;
}

export default function QiblaScreen() {
  const t = useTheme();
  const { settings } = useSettings();
  const heading = useHeading();
  if (!settings.place) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, padding: 24, gap: 16 }}>
        <Empty>Choose your city first, so the qibla can be worked out.</Empty>
        <Button label="Choose city" onPress={() => router.push('/settings')} />
      </View>
    );
  }
  const bearing = qiblaBearing(settings.place);
  const rotate = heading == null ? 0 : -heading;
  const facing = heading != null && Math.abs(((bearing - heading + 540) % 360) - 180) < 5;
  const dial = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="120" r="112" fill="none" stroke="${t.gold}" stroke-width="2"/><circle cx="120" cy="120" r="96" fill="none" stroke="${t.gold}" stroke-opacity="0.35"/>${Array.from({ length: 72 }, (_, i) => `<line x1="120" y1="10" x2="120" y2="${i % 9 === 0 ? 24 : 16}" stroke="${t.heroMuted}" stroke-width="${i % 9 === 0 ? 2 : 1}" transform="rotate(${i * 5} 120 120)"/>`).join('')}<text x="120" y="44" text-anchor="middle" font-size="16" font-weight="700" fill="${t.heroText}">N</text><g transform="rotate(${bearing} 120 120)"><path d="M120 30 L132 120 L120 112 L108 120 Z" fill="${t.gold}"/><rect x="111" y="14" width="18" height="18" rx="2" fill="#1C1608" stroke="${t.gold}" stroke-width="2"/></g><circle cx="120" cy="120" r="6" fill="${t.gold}"/></svg>`;

  return (
    <View style={{ flex: 1, backgroundColor: t.hero }}>
      <Stack.Screen options={{ title: 'Qibla' }} />
      <Pattern color={t.gold} opacity={0.16} />
      <View style={[column, { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 }]}>
        <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.4, fontSize: 12 }}>{settings.place.name.toUpperCase()}</Text>
        <View style={{ width: 280, height: 280, transform: [{ rotate: `${rotate}deg` }] }}>
          <SvgXml xml={dial} width={280} height={280} />
        </View>
        <Display style={{ color: t.heroText, fontSize: 30 }}>{Math.round(bearing)}° from north</Display>
        <Text style={{ color: facing ? t.gold : t.heroMuted, textAlign: 'center', lineHeight: 22, fontWeight: facing ? '700' : '400' }}>
          {heading == null
            ? 'Point the top of your phone north, then turn to the gold arrow. On phones with a compass the dial turns by itself.'
            : facing
              ? 'You are facing the qibla.'
              : 'Turn until the gold Ka‘bah arrow points straight up. Keep the phone flat and away from metal.'}
        </Text>
      </View>
    </View>
  );
}

