import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/**
 * A small value kept on this device only, shared by every screen that reads it.
 * Changes wait for the saved value to load, so an early tap can't overwrite it.
 */
export function deviceStore<T extends object>(key: string, initial: T) {
  let state = initial;
  let loading: Promise<T> | undefined;
  const listeners = new Set<(v: T) => void>();

  const load = () =>
    (loading ??= AsyncStorage.getItem(key)
      .then((raw) => {
        if (raw) state = { ...initial, ...JSON.parse(raw) };
      })
      .catch(() => {
        /* start fresh */
      })
      .then(() => {
        listeners.forEach((l) => l(state));
        return state;
      }));

  const update = async (change: (v: T) => T) => {
    await load();
    state = change(state);
    AsyncStorage.setItem(key, JSON.stringify(state)).catch(() => {});
    listeners.forEach((l) => l(state));
  };

  function useValue(): T {
    const [v, setV] = useState(state);
    useEffect(() => {
      listeners.add(setV);
      // Read the value after loading, not what the first load returned: it may have changed since.
      load().then(() => setV(state));
      return () => {
        listeners.delete(setV);
      };
    }, []);
    return v;
  }

  return { load, update, useValue, get: () => state };
}

/** Today as YYYY-MM-DD in the device's own time zone. */
export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
