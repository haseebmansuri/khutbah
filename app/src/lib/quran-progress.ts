import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// Where the reader stopped in the Qur'an, and the ayat they bookmarked. Kept on the device.

export type QuranProgress = { last?: { surah: number; ayah: number; at: number }; bookmarks: string[] };

const KEY = 'khutbah.quran.v1';
let state: QuranProgress = { bookmarks: [] };
let loaded = false;
let listeners: ((p: QuranProgress) => void)[] = [];

async function load() {
  if (loaded) return state;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { bookmarks: [], ...JSON.parse(raw) };
  } catch {
    /* start empty */
  }
  loaded = true;
  return state;
}

function set(next: QuranProgress) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

export function setLastRead(surah: number, ayah: number) {
  if (state.last?.surah === surah && state.last.ayah === ayah) return;
  set({ ...state, last: { surah, ayah, at: Date.now() } });
}

export function toggleBookmark(key: string) {
  const has = state.bookmarks.includes(key);
  set({ ...state, bookmarks: has ? state.bookmarks.filter((k) => k !== key) : [key, ...state.bookmarks] });
}

export function useQuranProgress() {
  const [p, setP] = useState<QuranProgress>(state);
  useEffect(() => {
    load().then(setP);
    listeners.push(setP);
    return () => {
      listeners = listeners.filter((l) => l !== setP);
    };
  }, []);
  return p;
}

/** Forgets the last-read place and every bookmark. */
export function clearProgress() {
  set({ bookmarks: [] });
}
