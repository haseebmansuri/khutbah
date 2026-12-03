import type { Family } from './content/heart';
import { dayKey, deviceStore } from './local-store';

// Check-ins and private journal lines. They stay on this phone: never sent, never synced.

export type JournalEntry = { at: number; mood: string; text: string };
export type HeartLog = {
  /** The last feeling named each day, by date. */
  days: Record<string, { mood: string; family: Family }>;
  journal: JournalEntry[];
};

const store = deviceStore<HeartLog>('khutbah.heart.v1', { days: {}, journal: [] });

export const useHeartLog = store.useValue;

export function logFeeling(mood: string, family: Family) {
  return store.update((s) => {
    // Keep the last 60 days only.
    const days = Object.fromEntries(Object.entries({ ...s.days, [dayKey()]: { mood, family } }).sort().slice(-60));
    return { ...s, days };
  });
}

export function addJournal(mood: string, text: string) {
  return store.update((s) => ({ ...s, journal: [{ at: Date.now(), mood, text }, ...s.journal].slice(0, 200) }));
}

export function deleteJournal(at: number) {
  return store.update((s) => ({ ...s, journal: s.journal.filter((j) => j.at !== at) }));
}

/** The last seven days, oldest first, with the family named that day if any. */
export function lastWeek(log: HeartLog, now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    return { date: d, today: i === 6, entry: log.days[dayKey(d)] };
  });
}
