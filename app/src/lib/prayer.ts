import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla } from 'adhan';

import type { Place } from './languages';

// Prayer times calculated on the phone (no network), with the University of
// Islamic Sciences, Karachi method used across India and the Hanafi Asr by
// default. Mosques set their own jama'at times; these are the start times.

export const CITIES: Place[] = [
  { name: 'Delhi', lat: 28.6139, lng: 77.209, tz: 'Asia/Kolkata' },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777, tz: 'Asia/Kolkata' },
  { name: 'Hyderabad', lat: 17.385, lng: 78.4867, tz: 'Asia/Kolkata' },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, tz: 'Asia/Kolkata' },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707, tz: 'Asia/Kolkata' },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639, tz: 'Asia/Kolkata' },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462, tz: 'Asia/Kolkata' },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714, tz: 'Asia/Kolkata' },
  { name: 'Pune', lat: 18.5204, lng: 73.8567, tz: 'Asia/Kolkata' },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873, tz: 'Asia/Kolkata' },
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126, tz: 'Asia/Kolkata' },
  { name: 'Patna', lat: 25.5941, lng: 85.1376, tz: 'Asia/Kolkata' },
  { name: 'Srinagar', lat: 34.0837, lng: 74.7973, tz: 'Asia/Kolkata' },
  { name: 'Aligarh', lat: 27.8974, lng: 78.088, tz: 'Asia/Kolkata' },
  { name: 'Kozhikode', lat: 11.2588, lng: 75.7804, tz: 'Asia/Kolkata' },
  { name: 'Malappuram', lat: 11.051, lng: 76.0711, tz: 'Asia/Kolkata' },
  { name: 'Kochi', lat: 9.9312, lng: 76.2673, tz: 'Asia/Kolkata' },
  { name: 'Mangaluru', lat: 12.9141, lng: 74.856, tz: 'Asia/Kolkata' },
  { name: 'Nagpur', lat: 21.1458, lng: 79.0882, tz: 'Asia/Kolkata' },
  { name: 'Aurangabad', lat: 19.8762, lng: 75.3433, tz: 'Asia/Kolkata' },
  { name: 'Guwahati', lat: 26.1445, lng: 91.7362, tz: 'Asia/Kolkata' },
  { name: 'Dubai', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai' },
  { name: 'Riyadh', lat: 24.7136, lng: 46.6753, tz: 'Asia/Riyadh' },
  { name: 'Dhaka', lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka' },
  { name: 'London', lat: 51.5074, lng: -0.1278, tz: 'Europe/London' },
];

export const PRAYERS = [
  { key: 'fajr', name: 'Fajr', ar: 'الفجر' },
  { key: 'sunrise', name: 'Sunrise', ar: 'الشروق' },
  { key: 'dhuhr', name: 'Dhuhr', ar: 'الظهر' },
  { key: 'asr', name: 'Asr', ar: 'العصر' },
  { key: 'maghrib', name: 'Maghrib', ar: 'المغرب' },
  { key: 'isha', name: 'Isha', ar: 'العشاء' },
] as const;
export type PrayerKey = (typeof PRAYERS)[number]['key'];

export function prayerTimes(place: Place, madhab: 'hanafi' | 'shafi', date = new Date()) {
  const params = CalculationMethod.Karachi();
  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const pt = new PrayerTimes(new Coordinates(place.lat, place.lng), date, params);
  return PRAYERS.map((p) => ({ ...p, time: pt[p.key] as Date }));
}

/** The next prayer from now (tomorrow's Fajr after Isha), skipping sunrise. */
export function nextPrayer(place: Place, madhab: 'hanafi' | 'shafi', now = new Date()) {
  const today = prayerTimes(place, madhab, now).filter((p) => p.key !== 'sunrise');
  const next = today.find((p) => p.time > now);
  if (next) return next;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  return prayerTimes(place, madhab, tomorrow)[0];
}

export function formatTime(d: Date, tz?: string) {
  try {
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz });
  } catch {
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
}

export function formatIn(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

type Translate = (s: string, vars?: Record<string, string | number>) => string;

/** "in 1 h 5 min" as one sentence in the app language (`T` from useT). */
export function countdown(ms: number, T: Translate) {
  const m = Math.max(0, Math.round(ms / 60000));
  const span = m >= 60 ? `${Math.floor(m / 60)} ${T('h')} ${m % 60} ${T('min')}` : `${m} ${T('min')}`;
  // T keeps {t} left to right, which is right for a time like "1:30 pm" but
  // reverses "58 منٹ" inside Urdu. These words already follow the sentence's
  // own direction, so drop that isolate and let the sentence order them.
  return T('in {t}', { t: span }).replace(/[⁦⁩]/g, '');
}

/** Direction of the Ka'bah in degrees clockwise from true north. */
export const qiblaBearing = (place: Place) => Qibla(new Coordinates(place.lat, place.lng));

export function nearestCity(lat: number, lng: number) {
  let best = CITIES[0];
  let bestD = Infinity;
  for (const c of CITIES) {
    const d = (c.lat - lat) ** 2 + (c.lng - lng) ** 2;
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return { city: best, near: bestD < 0.25 };
}

/** "13:30" → "1:30 pm" */
export function formatHHMM(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}
