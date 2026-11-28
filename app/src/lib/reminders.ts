import type { Settings } from './languages';
import { formatHHMM, formatTime, prayerTimes } from './prayer';

// Which reminders to send over the next week, worked out on the phone from the
// saved city and options. The platform files (notify.ts, notify.native.ts) deliver them.

export type ReminderKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type Reminders = Record<ReminderKey, boolean> & {
  /** 45 minutes before the masjid's Jumu'ah jama'at. */
  jumuah: boolean;
  /** Friday morning, to read Surah Al-Kahf. */
  kahf: boolean;
  /** Minutes before each prayer time: 0 means at the time. */
  before: number;
};

export const NO_REMINDERS: Reminders = { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false, jumuah: false, kahf: false, before: 0 };

export type Planned = { id: string; at: Date; title: string; body: string; url?: string };

const DAYS = 7;
const JUMUAH_LEAD_MIN = 45;
const KAHF_HOUR = 9;

export const anyReminder = (r: Reminders) => r.fajr || r.dhuhr || r.asr || r.maghrib || r.isha || r.jumuah || r.kahf;

export function planReminders(s: Pick<Settings, 'place' | 'madhab' | 'jumuahTime' | 'reminders'>, now = new Date()): Planned[] {
  const r = s.reminders;
  const out: Planned[] = [];
  for (let d = 0; d < DAYS; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12);
    const friday = day.getDay() === 5;
    const stamp = day.toISOString().slice(0, 10);

    if (s.place) {
      for (const p of prayerTimes(s.place, s.madhab, day)) {
        if (p.key === 'sunrise' || !r[p.key as ReminderKey]) continue;
        // On Friday the Jumu'ah reminder takes the place of Dhuhr when both are on.
        if (friday && p.key === 'dhuhr' && r.jumuah) continue;
        const at = new Date(p.time.getTime() - r.before * 60000);
        const when = formatTime(p.time, s.place.tz);
        out.push({
          id: `${stamp}-${p.key}`,
          at,
          title: r.before ? `${p.name} in ${r.before} minutes` : `Time for ${p.name}`,
          body: r.before ? `${p.name} begins at ${when} in ${s.place.name}.` : `${p.name} has begun in ${s.place.name} (${when}).`,
        });
      }
    }
    if (friday && r.jumuah) {
      const [h, m] = s.jumuahTime.split(':').map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m - JUMUAH_LEAD_MIN);
      out.push({
        id: `${stamp}-jumuah`,
        at,
        title: `Jumu‘ah at ${formatHHMM(s.jumuahTime)}`,
        body: 'Ghusl, your best clothes, and arrive before the khutbah begins. Open the app to follow it in your language.',
        url: '/khutbah',
      });
    }
    if (friday && r.kahf) {
      out.push({
        id: `${stamp}-kahf`,
        at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), KAHF_HOUR, 0),
        title: 'Read Surah Al-Kahf today',
        body: 'Whoever reads it on Friday has light between the two Fridays (Hakim, Bayhaqi).',
        url: '/quran/18',
      });
    }
  }
  return out.filter((x) => x.at > now).sort((a, b) => a.at.getTime() - b.at.getTime());
}
