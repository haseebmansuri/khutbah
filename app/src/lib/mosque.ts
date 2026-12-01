import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { api } from './account';
import { API_URL, HAS_SERVER } from './config';
import type { LiveSession } from './types';

// The mosque side of the app: its profile and timings (a draft on this device; published to the
// masjid's page by its signed-in committee), live sessions, the directory's review queue and search.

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

// ---- the khutbah server: live sessions, the directory and the committee -------------------
// Calls that need a sign-in go through account.ts (a mosque account, or the server's admin token).

export type NewSession = { mosque: string; title: string; imam?: string; masjidId?: string; languages: string[] };
export const createLiveSession = (s: NewSession) => api<{ code: string; key: string; session: LiveSession }>('/api/live-sessions', { method: 'POST', json: s });

export type HistoryRow = { code: string; mosque: string; masjidId?: string; title: string; imam?: string; languages: string[]; startedAt: number; endedAt?: number; lines: number; live: boolean };
export const sessionHistory = (masjidId?: string) => api<HistoryRow[]>(`/api/live-sessions/history${masjidId ? `?masjid=${encodeURIComponent(masjidId)}` : ''}`);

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

/** Publishes the masjid's details for everyone (its committee, signed in). */
export const publishProfile = (p: MosqueProfile) => api<MosqueProfile>(`/api/masjid-profiles/${encodeURIComponent(p.masjidId ?? '')}`, { method: 'PUT', json: p });

/** "We run this masjid": a super-admin approves it. */
export const claimMasjid = (id: string, note?: string) => api<{ status: 'pending' }>(`/api/masjids/${encodeURIComponent(id)}/claim`, { method: 'POST', json: { note } });

export type NewMasjid = { name: string; city: string; address?: string; lat: number; lng: number; note?: string };
/** A masjid not in the directory: listed once a super-admin approves it. */
export const submitMasjid = (m: NewMasjid) => api<{ id: string; status: 'pending' }>('/api/masjids', { method: 'POST', json: m });

export type Member = { id: string; email?: string; phone?: string; name?: string; role: 'admin' | 'member'; status: 'pending' | 'active' };
export const listMembers = (masjidId: string) => api<Member[]>(`/api/masjids/${encodeURIComponent(masjidId)}/members`);
export const addMember = (masjidId: string, identifier: string, role: 'admin' | 'member') => api<Member>(`/api/masjids/${encodeURIComponent(masjidId)}/members`, { method: 'POST', json: { identifier, role } });
export const removeMember = (masjidId: string, userId: string) => api(`/api/masjids/${encodeURIComponent(masjidId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });

export type Verification = {
  id: number;
  kind: 'masjid_claim' | 'masjid_submission';
  entityId: string;
  createdAt: string;
  detail: { note?: string; name?: string; city?: string };
  masjidName?: string;
  city?: string;
  address?: string;
  lat?: number;
  lng?: number;
  email?: string;
  phone?: string;
  requesterName?: string;
};
/** Requests waiting for a super-admin. */
export const pendingVerifications = () => api<Verification[]>('/api/admin/verifications');
export const decideVerification = (id: number, decision: 'approve' | 'reject', note?: string) => api(`/api/admin/verifications/${id}`, { method: 'POST', json: { decision, note } });

export type TranscriptHit = { code: string; title: string; mosque: string; masjidId?: string; imam?: string; startedAt: number; seq: number; ar: string; tr: Record<string, string> };
/** Sentences from mosque broadcasts that match (Arabic without harakat, or any translation). */
export async function searchBroadcasts(q: string): Promise<TranscriptHit[]> {
  if (!HAS_SERVER || q.trim().length < 2) return [];
  try {
    const r = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(q.trim())}`, { signal: AbortSignal.timeout(5000) });
    return r.ok ? r.json() : [];
  } catch {
    return [];
  }
}

// ---- timings published to the directory -------------------------------------------------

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
