import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { API_URL, HAS_SERVER } from './config';

// Mosque accounts (Phase 2). Committees, reviewers and super-admins sign in with a one-time code
// sent to their email or phone; listeners never need an account. The session token is kept on
// this device and sent as "Authorization: Bearer". The server's ADMIN_TOKEN still works for its
// operator (kept separately, sent as x-admin-token).

export type Role = 'member' | 'reviewer' | 'super_admin';
export type User = { id: string; email?: string; phone?: string; name?: string; role: Role };
export type MyMasjid = { id: string; name: string; city: string; role: 'admin' | 'member'; status: 'pending' | 'active'; masjidStatus: 'listed' | 'pending' | 'rejected' };
export type Account = { user: User; masjids: MyMasjid[] };
export type AccountState = { status: 'checking' | 'signed-out' | 'signed-in' | 'offline'; account: Account | null };

const TOKEN_KEY = 'khutbah.auth.v1';
const ADMIN_KEY = 'khutbah.admin.v1';

let state: AccountState = { status: 'checking', account: null };
let loaded = false;
const listeners = new Set<(s: AccountState) => void>();
const set = (s: AccountState) => {
  state = s;
  listeners.forEach((l) => l(s));
};

async function read(key: string) {
  try {
    return (await AsyncStorage.getItem(key)) ?? '';
  } catch {
    return '';
  }
}

export async function authHeaders(): Promise<Record<string, string>> {
  const [token, admin] = await Promise.all([read(TOKEN_KEY), read(ADMIN_KEY)]);
  return { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(admin ? { 'x-admin-token': admin } : {}) };
}

/** A call to the khutbah server with this device's sign-in. Throws the server's message on failure. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  if (!HAS_SERVER) throw new Error('The khutbah server isn’t reachable from here.');
  const { json, ...rest } = init ?? {};
  const r = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...(await authHeaders()), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(body?.error ?? `Request failed (${r.status})`), { status: r.status });
  return body as T;
}

/** Asks the server who this device is signed in as. */
export async function refreshAccount() {
  if (!HAS_SERVER) return set({ status: 'offline', account: null });
  const headers = await authHeaders();
  if (!Object.keys(headers).length) return set({ status: 'signed-out', account: null });
  try {
    const r = await fetch(`${API_URL}/api/me`, { headers, signal: AbortSignal.timeout(5000) });
    if (r.status === 401) return set({ status: 'signed-out', account: null });
    if (!r.ok) return set({ status: 'offline', account: null });
    set({ status: 'signed-in', account: (await r.json()) as Account });
  } catch {
    set({ status: 'offline', account: null });
  }
}

/** The device's sign-in, shared by every screen that uses it. */
export function useAccount() {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    if (!loaded) {
      loaded = true;
      void refreshAccount();
    } else setS(state);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return { ...s, refresh: refreshAccount, isSuper: s.account?.user.role === 'super_admin' };
}

/** Step 1: send a code. Returns where it went ("b***@example.org"); devCode only from a development server. */
export const startSignIn = (identifier: string) => api<{ sent: true; kind: 'email' | 'phone'; to: string; devCode?: string }>('/api/auth/start', { method: 'POST', json: { identifier } });

/** Step 2: the code. Signs this device in. */
export async function verifyCode(identifier: string, code: string, name?: string) {
  const r = await api<{ token: string; user: User }>('/api/auth/verify', { method: 'POST', json: { identifier, code, name } });
  await AsyncStorage.setItem(TOKEN_KEY, r.token);
  await AsyncStorage.removeItem(ADMIN_KEY);
  await refreshAccount();
  return r.user;
}

/** For the server's operator: sign in with ADMIN_TOKEN instead of an account. Returns false when it is wrong. */
export async function signInWithAdminToken(token: string) {
  await AsyncStorage.setItem(ADMIN_KEY, token.trim());
  await refreshAccount();
  if (state.status !== 'signed-in') {
    await AsyncStorage.removeItem(ADMIN_KEY);
    await refreshAccount();
    return false;
  }
  return true;
}

export async function signOut() {
  try {
    await api('/api/auth/sign-out', { method: 'POST' });
  } catch {
    /* signed out on this device anyway */
  }
  await AsyncStorage.multiRemove([TOKEN_KEY, ADMIN_KEY]);
  await refreshAccount();
}

/** "a***@example.org" style label for the signed-in person. */
export const accountLabel = (a: Account | null) => (a ? a.user.name || a.user.email || a.user.phone || 'Server admin token' : '');
