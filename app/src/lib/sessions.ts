import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// Khutbahs the listener followed (live or with their own phone), saved on
// the device with the transcript, the verses quoted and, once made, the
// analysis. Nothing leaves the phone unless the listener shares it.

export type SavedVerse = { key: string; surahName?: string; ar: string; tr: Record<string, string> };
export type SavedLine = { ar: string; tr: Record<string, string>; verses?: SavedVerse[]; refs?: string[] };
export type Analysis = {
  lang: string;
  title: string;
  summary: string;
  lessons: string[];
  action: string;
  questions: string[];
  topics: string[];
  source: 'claude' | 'device';
};
export type SavedKhutbah = {
  id: string;
  title: string;
  mosque?: string;
  source: 'live' | 'phone' | 'sample';
  startedAt: number;
  endedAt: number;
  lines: SavedLine[];
  analysis?: Analysis;
  /** Reflection: whether the listener did this week's action, and their own notes. */
  actionDone?: boolean;
  note?: string;
};

const KEY = 'khutbah.saved.v1';
let listeners: (() => void)[] = [];

export async function listSaved(): Promise<SavedKhutbah[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedKhutbah[]) : [];
  } catch {
    return [];
  }
}

async function write(all: SavedKhutbah[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(all.slice(0, 100)));
  } catch {
    /* storage can be unavailable in private browsing; the session still shows until the page closes */
  }
  memory = all;
  listeners.forEach((l) => l());
}

// Fallback when storage is unavailable, so a just-saved khutbah can still be opened.
let memory: SavedKhutbah[] | null = null;

export async function getSaved(id: string) {
  const all = memory ?? (await listSaved());
  return all.find((k) => k.id === id) ?? (await listSaved()).find((k) => k.id === id);
}

/**
 * Changes the saved list one write at a time, each starting from the latest list. Without this,
 * two quick updates (a reflection being typed and the notes arriving) start from the same
 * snapshot and the later write undoes the earlier one.
 */
let chain: Promise<unknown> = Promise.resolve();
function change(fn: (all: SavedKhutbah[]) => SavedKhutbah[]): Promise<void> {
  const run = chain.then(async () => {
    const all = memory ?? (await listSaved());
    await write(fn(all));
  });
  chain = run.catch(() => {});
  return run;
}

export async function saveKhutbah(k: Omit<SavedKhutbah, 'id'>): Promise<string> {
  const id = `k${k.startedAt.toString(36)}`;
  await change((all) => [{ ...k, id }, ...all.filter((x) => x.id !== id)]);
  return id;
}

export async function updateSaved(id: string, patch: Partial<SavedKhutbah>) {
  await change((all) => all.map((k) => (k.id === id ? { ...k, ...patch } : k)));
}

export async function deleteSaved(id: string) {
  await change((all) => all.filter((k) => k.id !== id));
}

export function useSavedKhutbahs() {
  const [items, setItems] = useState<SavedKhutbah[] | null>(null);
  useEffect(() => {
    const load = () => listSaved().then((all) => setItems(all.length || !memory ? all : memory));
    load();
    listeners.push(load);
    return () => {
      listeners = listeners.filter((l) => l !== load);
    };
  }, []);
  return items;
}

export const formatClock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Removes every saved khutbah from this device. */
export async function clearSaved() {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
  memory = [];
  listeners.forEach((l) => l());
}
