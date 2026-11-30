import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Pattern } from '@/components/pattern';
import { Display, Text } from '@/components/text';
import { Button, column } from '@/components/ui';
import { compassHeading, shortTurn } from '@/lib/compass';
import { useSettings } from '@/lib/languages';
import { qiblaBearing } from '@/lib/prayer';
import { useTheme } from '@/lib/theme';

// A live qibla compass: the dial turns with the phone so "N" points north and
// the gold Ka‘bah arrow points to the qibla, smoothly, as you turn.
//   Android Chrome: 'deviceorientationabsolute' (true north), tilt-compensated.
//   iPhone Safari: needs a tap to allow motion access, then webkitCompassHeading.
//   Phone app: the OS compass (expo-location watchHeadingAsync), true north.

type Compass = {
  heading: number | null;
  /** 'ask' = iPhone needs a tap to allow the compass; 'denied' = the listener said no; 'none' = no compass on this device. */
  state: 'starting' | 'live' | 'ask' | 'denied' | 'none';
  /** iPhone/phone compass accuracy in degrees when known (bigger = worse). */
  accuracy: number | null;
  allow: () => void;
};

/** expo-location heading accuracy levels as rough degrees of error, for the "calibrate" hint. */
const NATIVE_ACCURACY: Record<number, number> = { 3: 15, 2: 30, 1: 45, 0: 60 };

type OrientEvent = { alpha: number | null; beta: number | null; gamma: number | null; absolute?: boolean; webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type PermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

function useCompass(): Compass {
  const [heading, setHeading] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [state, setState] = useState<Compass['state']>('starting');
  const [allowed, setAllowed] = useState(false);
  // Smoothing: average the direction as a unit vector, and draw at most once per frame.
  const vec = useRef<{ s: number; c: number } | null>(null);
  const frame = useRef<number | null>(null);
  const push = useCallback((h: number, acc?: number | null) => {
    if (!Number.isFinite(h)) return;
    const rad = (h * Math.PI) / 180;
    const v = vec.current;
    vec.current = v ? { s: v.s * 0.75 + Math.sin(rad) * 0.25, c: v.c * 0.75 + Math.cos(rad) * 0.25 } : { s: Math.sin(rad), c: Math.cos(rad) };
    if (acc != null) setAccuracy(acc);
    if (frame.current != null) return;
    const draw = () => {
      frame.current = null;
      const s = vec.current;
      if (s) setHeading(((Math.atan2(s.s, s.c) * 180) / Math.PI + 360) % 360);
      setState('live');
    };
    frame.current = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : (setTimeout(draw, 16) as unknown as number);
  }, []);

  // Only iPhone Safari needs a tap first. Newer Chrome also has requestPermission, but grants
  // the sensors by itself and has 'deviceorientationabsolute', which Safari does not.
  const needsTap =
    Platform.OS === 'web' &&
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof (DeviceOrientationEvent as unknown as PermissionApi).requestPermission === 'function' &&
    !('ondeviceorientationabsolute' in window);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      // Phones: the OS compass, true north when location permission is given.
      let sub: { remove: () => void } | null = null;
      let cancelled = false;
      Location.requestForegroundPermissionsAsync()
        .then(({ granted }) => {
          if (!granted) {
            setState('denied');
            return null;
          }
          // The phone reports a calibration level (3 best … 0 none), not degrees: map it to rough degrees.
          return Location.watchHeadingAsync((h) => push(h.trueHeading >= 0 ? h.trueHeading : h.magHeading, NATIVE_ACCURACY[h.accuracy] ?? null));
        })
        .then((s) => {
          if (cancelled) s?.remove();
          else sub = s;
        })
        .catch(() => setState('none'));
      return () => {
        cancelled = true;
        sub?.remove();
      };
    }
    if (needsTap && !allowed) {
      setState('ask');
      return;
    }
    const w = window as unknown as { addEventListener: (n: string, f: (e: OrientEvent) => void) => void; removeEventListener: (n: string, f: (e: OrientEvent) => void) => void; screen?: { orientation?: { angle?: number } }; orientation?: number };
    // Turned sideways, "up" on the screen is a side of the phone: add the screen's turn.
    const screenAngle = () => w.screen?.orientation?.angle ?? w.orientation ?? 0;
    const absolute = 'ondeviceorientationabsolute' in window;
    const onAbsolute = (e: OrientEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      push((compassHeading(e.alpha, e.beta, e.gamma) + screenAngle()) % 360);
    };
    const onOrient = (e: OrientEvent) => {
      // iPhone: already a compass heading (magnetic north), tilt-compensated by iOS.
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) return push((e.webkitCompassHeading + screenAngle()) % 360, e.webkitCompassAccuracy ?? null);
      // Others: only events tied to the earth's frame are a compass; relative ones would point anywhere.
      if (e.absolute && e.alpha != null && e.beta != null && e.gamma != null) push((compassHeading(e.alpha, e.beta, e.gamma) + screenAngle()) % 360);
    };
    if (absolute) w.addEventListener('deviceorientationabsolute', onAbsolute);
    else w.addEventListener('deviceorientation', onOrient);
    // No reading within a few seconds: this device has no compass (a computer, or sensors blocked).
    const timer = setTimeout(() => setState((s) => (s === 'starting' ? 'none' : s)), 3500);
    return () => {
      clearTimeout(timer);
      if (absolute) w.removeEventListener('deviceorientationabsolute', onAbsolute);
      else w.removeEventListener('deviceorientation', onOrient);
    };
  }, [needsTap, allowed, push]);

  const allow = useCallback(() => {
    if (Platform.OS !== 'web') {
      // The phone app: ask for location again (the compass needs it for true north).
      Location.requestForegroundPermissionsAsync()
        .then(({ granted }) => (granted ? (setState('starting'), setAllowed((a) => !a)) : setState('denied')))
        .catch(() => setState('denied'));
      return;
    }
    const api = DeviceOrientationEvent as unknown as PermissionApi;
    api
      .requestPermission?.()
      .then((r) => {
        if (r === 'granted') {
          setState('starting');
          setAllowed(true);
        } else setState('denied');
      })
      .catch(() => setState('denied'));
  }, []);

  return { heading, state, accuracy, allow };
}

export default function QiblaScreen() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const { heading, state, accuracy, allow } = useCompass();
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  // The dial turns the short way round (no spin from 359° to 0°).
  const shown = useRef(0);
  shown.current += shortTurn(shown.current, heading == null ? 0 : -heading);

  const place = settings.place;
  const bearing = place ? qiblaBearing(place) : null;
  const off = heading != null && bearing != null ? shortTurn(heading, bearing) : null;
  const facing = off != null && Math.abs(off) < 5;
  const wasFacing = useRef(false);
  useEffect(() => {
    if (facing && !wasFacing.current) {
      if (Platform.OS === 'web') (navigator as Navigator & { vibrate?: (ms: number) => boolean }).vibrate?.(60);
      else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    wasFacing.current = facing;
  }, [facing]);

  const dial = useMemo(
    () =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="120" r="112" fill="none" stroke="${t.gold}" stroke-width="2"/><circle cx="120" cy="120" r="96" fill="none" stroke="${t.gold}" stroke-opacity="0.35"/>${Array.from({ length: 72 }, (_, i) => `<line x1="120" y1="10" x2="120" y2="${i % 9 === 0 ? 24 : 16}" stroke="${t.heroMuted}" stroke-width="${i % 9 === 0 ? 2 : 1}" transform="rotate(${i * 5} 120 120)"/>`).join('')}<text x="120" y="44" text-anchor="middle" font-size="16" font-weight="700" fill="${t.heroText}">N</text><text x="206" y="126" text-anchor="middle" font-size="12" fill="${t.heroMuted}">E</text><text x="120" y="212" text-anchor="middle" font-size="12" fill="${t.heroMuted}">S</text><text x="34" y="126" text-anchor="middle" font-size="12" fill="${t.heroMuted}">W</text>${bearing == null ? '' : `<g transform="rotate(${bearing} 120 120)"><path d="M120 30 L132 120 L120 112 L108 120 Z" fill="${t.gold}"/><rect x="111" y="14" width="18" height="18" rx="2" fill="#1C1608" stroke="${t.gold}" stroke-width="2"/></g>`}<circle cx="120" cy="120" r="6" fill="${t.gold}"/></svg>`,
    [t, bearing],
  );

  const useMyLocation = async () => {
    setLocating(true);
    setLocError(null);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Location was not allowed.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      update({ place: { name: 'My location', lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) } });
    } catch (e) {
      setLocError(`${(e as Error).message || 'Location is not available.'} You can choose your city in Settings instead.`);
    } finally {
      setLocating(false);
    }
  };

  const message =
    bearing == null
      ? 'Set your location to find the qibla from where you are.'
      : state === 'ask'
        ? 'Tap “Turn on the compass” and allow motion access, then hold the phone flat.'
        : state === 'denied'
          ? Platform.OS === 'web'
            ? 'Motion access wasn’t allowed, so the compass can’t turn. Close this page, open it again, tap “Turn on the compass” and choose Allow. Until then, face the bearing above.'
            : 'Location access wasn’t allowed, so the compass can’t find north. Tap “Try again”, or allow location for this app in your phone’s settings. Until then, face the bearing above.'
          : state === 'none'
          ? 'This device has no compass. Open this page on your phone, or face the bearing above using a compass.'
          : heading == null || off == null
            ? 'Hold the phone flat…'
            : facing
              ? 'You are facing the qibla.'
              : `Turn ${off > 0 ? 'right' : 'left'} ${Math.round(Math.abs(off))}° until the gold Ka‘bah arrow points straight up.`;

  return (
    <View style={{ flex: 1, backgroundColor: t.hero }}>
      <Stack.Screen options={{ title: 'Qibla' }} />
      <Pattern color={t.gold} opacity={0.16} />
      <View style={[column, { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 }]}>
        <Text style={{ color: t.gold, fontWeight: '700', letterSpacing: 1.4, fontSize: 12 }}>{place ? place.name.toUpperCase() : 'QIBLA'}</Text>
        <View style={{ width: 280, height: 280, transform: [{ rotate: `${shown.current}deg` }] }} accessibilityLabel={heading == null ? 'Compass' : `Compass, phone facing ${Math.round(heading)} degrees`}>
          <SvgXml xml={dial} width={280} height={280} />
        </View>
        {bearing != null && <Display style={{ color: t.heroText, fontSize: 30 }}>{Math.round(bearing)}° from north</Display>}
        <Text style={{ color: facing ? t.gold : t.heroMuted, textAlign: 'center', lineHeight: 22, fontWeight: facing ? '700' : '400', maxWidth: 360 }}>{message}</Text>
        {state === 'live' && accuracy != null && accuracy > 25 && <Text style={{ color: t.gold, fontSize: 13, textAlign: 'center' }}>The compass is unsure: move the phone in a figure-8 to calibrate, away from metal.</Text>}
        {(state === 'ask' || state === 'denied') && bearing != null && <Button label={state === 'denied' ? 'Try again' : 'Turn on the compass'} kind="gold" onPress={allow} />}
        {bearing == null && (
          <View style={{ gap: 10, width: '100%', maxWidth: 320 }}>
            <Button label={locating ? 'Finding you…' : 'Use my location'} kind="gold" onPress={() => !locating && void useMyLocation()} />
            <Button label="Choose my city" kind="secondary" onPress={() => router.push('/settings')} />
            {locError && <Text style={{ color: t.gold, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>{locError}</Text>}
          </View>
        )}
      </View>
    </View>
  );
}
