import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

// Where the reader stopped in the Qur'an, and the ayat they bookmarked. Kept on the device.

export type QuranProgress = { last?: { surah: number; ayah: number; at: number }; bookmarks: string[] };

const KEY = 'khutbah.quran.v1';
let state: QuranProgress = { bookmarks: [] };
let loading: Promise<QuranProgress> | undefined;
let listeners: ((p: QuranProgress) => void)[] = [];
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function load() {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = { bookmarks: [], ...JSON.parse(raw) };
    })
    .catch(() => {
      /* start empty */
    })
    .then(() => state);
  return loading;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

// The reading place waits a moment before it is written; leaving the page or the app writes it at once.
const flush = () => {
  if (saveTimer) save();
};
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
} else AppState.addEventListener('change', (s) => s !== 'active' && flush());

/** `lazy` waits a moment before writing, so scrolling through a surah saves once, not on every ayah. */
function set(next: QuranProgress, lazy = false) {
  state = next;
  if (!lazy) save();
  else if (!saveTimer) saveTimer = setTimeout(save, 1000);
  listeners.forEach((l) => l(next));
}

// Changes wait for the saved progress to load, so an early bookmark tap can't overwrite the stored list.
export async function setLastRead(surah: number, ayah: number) {
  await load();
  if (state.last?.surah === surah && state.last.ayah === ayah) return;
  set({ ...state, last: { surah, ayah, at: Date.now() } }, true);
}

export async function toggleBookmark(key: string) {
  await load();
  const has = state.bookmarks.includes(key);
  set({ ...state, bookmarks: has ? state.bookmarks.filter((k) => k !== key) : [key, ...state.bookmarks] });
}

/** Re-renders with every change, including each new reading place. */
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

/** Just the bookmarks. The reader uses this so moving through a surah doesn't re-render it on every ayah. */
export function useBookmarks() {
  const [b, setB] = useState(state.bookmarks);
  useEffect(() => {
    const on = (p: QuranProgress) => setB(p.bookmarks);
    load().then(on);
    listeners.push(on);
    return () => {
      listeners = listeners.filter((l) => l !== on);
    };
  }, []);
  return b;
}

/** Forgets the last-read place and every bookmark. */
export async function clearProgress() {
  await load();
  set({ bookmarks: [] });
}
