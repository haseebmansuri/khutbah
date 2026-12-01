import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { API_URL, HAS_SERVER } from './config';
import type { LiveSession } from './types';

// The mosque side of the app: its profile and timings (kept on this device until accounts arrive
// in Phase 2), the admin sign-in for the khutbah server, and the server's live sessions.

export type PrayerTimes = { fajr: string; zuhr: string; asr: string; maghrib: string; isha: string };
export type MosqueProfile = {
  name: string;
  /** Directory entry (masjids/[id]) this mosque is, if chosen. */
  masjidId?: string;
  area: string;
  city: string;
  imam: string;
  /** Jumu'ah jama'at times, "HH:MM", one or more. */
  jumuah: string[];
  jamaat: PrayerTimes;
  languages: string[];
  facilities: string[];
  updatedAt?: number;
};

export const EMPTY_PROFILE: MosqueProfile = {
  name: '',
  area: '',
  city: '',
  imam: '',
  jumuah: ['13:30'],
  jamaat: { fajr: '', zuhr: '', asr: '', maghrib: '', isha: '' },
  languages: ['en', 'hi', 'ur', 'ur-Latn', 'bn', 'ml', 'ta'],
  facilities: [],
};

export const FACILITIES = ['Wudu area', 'Women’s area', 'Wheelchair access', 'Parking', 'Madrasa', 'Library', 'Translation screen'];

const PROFILE_KEY = 'khutbah.mosque.v1';
const TOKEN_KEY = 'khutbah.admin.v1';

export async function loadProfile(): Promise<MosqueProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    return raw ? { ...EMPTY_PROFILE, ...(JSON.parse(raw) as Partial<MosqueProfile>) } : null;
  } catch {
    return null;
  }
}

export async function saveProfile(p: MosqueProfile) {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ ...p, updatedAt: Date.now() }));
}

export function useMosqueProfile() {
  const [profile, setProfile] = useState<MosqueProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(() => {
    loadProfile().then((p) => {
      setProfile(p);
      setLoaded(true);
    });
  }, []);
  useEffect(reload, [reload]);
  return { profile, loaded, reload };
}

/** "HH:MM" (24 h) or '' — what the timings editor accepts. */
export const validTime = (s: string) => s === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** "13:30" -> "1:30 pm". */
export function formatTime(hhmm: string) {
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}

// ---- the khutbah server: admin sign-in and live sessions ----------------------------------

export async function getAdminToken() {
  try {
    return (await AsyncStorage.getItem(TOKEN_KEY)) ?? '';
  } catch {
    return '';
  }
}
export const setAdminToken = (t: string) => (t ? AsyncStorage.setItem(TOKEN_KEY, t) : AsyncStorage.removeItem(TOKEN_KEY));

/** 'ok': signed in (or the server needs no token); 'denied': wrong or missing token; 'offline': no server. */
export async function checkAdmin(token: string): Promise<'ok' | 'denied' | 'offline'> {
  if (!HAS_SERVER) return 'offline';
  try {
    const r = await fetch(`${API_URL}/api/admin/check`, { headers: { 'x-admin-token': token }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return 'offline';
    return ((await r.json()) as { ok?: boolean }).ok ? 'ok' : 'denied';
  } catch {
    return 'offline';
  }
}

async function call<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API_URL}${path}`, { ...init, headers: { 'content-type': 'application/json', 'x-admin-token': token, ...(init?.headers ?? {}) } });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.error ?? `Request failed (${r.status})`);
  return body as T;
}

export type NewSession = { mosque: string; title: string; imam?: string; masjidId?: string; languages: string[] };
export const createLiveSession = (s: NewSession, token: string) =>
  call<{ code: string; key: string; session: LiveSession }>('/api/live-sessions', token, { method: 'POST', body: JSON.stringify(s) });

export type HistoryRow = { code: string; mosque: string; masjidId?: string; title: string; imam?: string; languages: string[]; startedAt: number; endedAt?: number; lines: number; live: boolean };
export const sessionHistory = (token: string) => call<HistoryRow[]>('/api/live-sessions/history', token);

export type ActiveSession = LiveSession & { startedAt: number; listeners: number };
/** Live khutbahs right now (public): for the directory's "Live now" and the join screen. */
export async function activeSessions(): Promise<ActiveSession[]> {
  if (!HAS_SERVER) return [];
  try {
    const r = await fetch(`${API_URL}/api/live-sessions`, { signal: AbortSignal.timeout(4000) });
    return r.ok ? r.json() : [];
  } catch {
    return [];
  }
}

// ---- timings published to the directory (server: profiles.mjs) --------------------------

/** Publishes the masjid's details for everyone (needs the admin token and a directory link). */
export const publishProfile = (p: MosqueProfile, token: string) =>
  call<MosqueProfile>(`/api/masjid-profiles/${encodeURIComponent(p.masjidId ?? '')}`, token, { method: 'PUT', body: JSON.stringify(p) });

/** Every masjid's published details, by directory id ({} without a server). */
export function useMasjidProfiles() {
  const [profiles, setProfiles] = useState<Record<string, MosqueProfile>>({});
  useEffect(() => {
    if (!HAS_SERVER) return;
    let on = true;
    fetch(`${API_URL}/api/masjid-profiles`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? r.json() : {}))
      .then((x) => on && setProfiles({ ...x }), () => {});
    return () => {
      on = false;
    };
  }, []);
  return profiles;
}
