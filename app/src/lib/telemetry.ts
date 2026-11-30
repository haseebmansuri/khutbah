import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Dimensions, Platform } from 'react-native';

import { API_URL, HAS_SERVER } from './config';

// Anonymous diagnostics, sent in the background to the khutbah server
// (server/telemetry.mjs) so problems can be found and fixed: errors with their
// stack and screen, listening-session quality, screens opened, and the
// device/browser/app version. Never audio, names or accounts: an install is a
// random id made on this device. Khutbah text is only included when the
// listener has turned on "Help improve accuracy" in Settings.
// Nothing is shown to the listener; if the server can't be reached, events are
// dropped after a few tries. With nowhere to send them (the published web app
// has no server and no EXPO_PUBLIC_TELEMETRY_URL), nothing is kept or sent.

type Props = Record<string, unknown>;
type Event = { t: number; name: string; route?: string; props?: Props };

const URL_ = process.env.EXPO_PUBLIC_TELEMETRY_URL || (HAS_SERVER ? `${API_URL}/api/telemetry` : '');
const MAX_QUEUE = 300;
const FLUSH_MS = 10_000;

const rid = () => Array.from({ length: 22 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[Math.floor(Math.random() * 62)]).join('');

let install = '';
const session = rid();
let route = '';
let enabled = true;
let shareText = false;
let queue: Event[] = [];
let failures = 0;
let started = false;
const extra: Props = {};

function context() {
  const { width, height } = Dimensions.get('window');
  const nav = typeof navigator !== 'undefined' ? (navigator as { userAgent?: string; language?: string }) : {};
  return {
    platform: Platform.OS,
    version: Constants.expoConfig?.version ?? '',
    ua: Platform.OS === 'web' ? (nav.userAgent ?? '').slice(0, 300) : `${Platform.OS} ${String(Platform.Version)}`,
    screen: `${Math.round(width)}x${Math.round(height)}`,
    locale: nav.language ?? '',
    ...extra,
  };
}

/** Records an event (cheap; sent in the background). */
export function track(name: string, props?: Props) {
  if (!enabled || !URL_) return;
  queue.push({ t: Date.now(), name, route, props });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (queue.length >= 40) void flush();
}

/** Records an error with its stack and where it happened. */
export function trackError(error: unknown, source: string, props?: Props) {
  // Off, or nowhere to send: do nothing (and never let a strange thrown value break the app's own error handling).
  if (!enabled || !URL_) return;
  let text: string;
  try {
    text = typeof error === 'string' ? error : JSON.stringify(error);
  } catch {
    text = String(error);
  }
  const e = error instanceof Error ? error : new Error(text);
  track('error', { message: String(e.message).slice(0, 300), stack: String(e.stack ?? '').slice(0, 4000), source, ...props });
}

/** The screen the listener is on, attached to every event. */
export function setRoute(path: string) {
  if (path === route) return;
  route = path;
  track('screen', { path });
}

/** Facts about this listener's setup (language, text size…) attached to every batch. */
export function setContext(props: Props) {
  Object.assign(extra, props);
}

/** The listener's privacy choices (Settings). */
export function setConsent({ diagnostics, text }: { diagnostics: boolean; text: boolean }) {
  enabled = diagnostics;
  shareText = diagnostics && text;
  if (!enabled) queue = [];
  // Text sharing turned off: khutbah text still waiting to be sent is dropped too.
  else if (!shareText) queue = queue.filter((e) => e.name !== 'listen.text');
}

/** Whether khutbah text may be sent ("Help improve accuracy"). */
export const canShareText = () => shareText;

/** Sends what is queued. On the web, `beacon` uses navigator.sendBeacon so it survives closing the tab. */
/** Events being sent right now: not sent twice by an overlapping flush or the closing-tab beacon. */
const inFlight = new Set<Event>();

export async function flush(beacon = false) {
  if (!install || !URL_) return;
  if (!shareText) queue = queue.filter((e) => e.name !== 'listen.text');
  const events = queue.filter((e) => !inFlight.has(e)).slice(0, 100);
  if (!events.length) return;
  const body = JSON.stringify({ install, session, ctx: context(), events });
  // Sent events leave the queue by identity, so events added meanwhile are kept.
  const sent = () => {
    const done = new Set(events);
    queue = queue.filter((e) => !done.has(e));
  };
  // text/plain keeps it a "simple" request: no CORS preflight, and sendBeacon allows it.
  if (beacon && Platform.OS === 'web' && typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
    if ((navigator as Navigator).sendBeacon(URL_, new Blob([body], { type: 'text/plain' }))) sent();
    return;
  }
  events.forEach((e) => inFlight.add(e));
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'text/plain' }, body, keepalive: body.length < 60_000 });
    if (!r.ok && r.status !== 202) throw new Error(`HTTP ${r.status}`);
    sent();
    failures = 0;
  } catch {
    // No server reachable: keep a little, then give up so the app never piles up data.
    if (++failures >= 5) {
      queue = [];
      failures = 0;
    }
  } finally {
    events.forEach((e) => inFlight.delete(e));
  }
}

/** Starts diagnostics once: device id, error handlers, periodic sending. */
export function startTelemetry() {
  if (started) return;
  started = true;
  // `first` is true only when this device had no install id yet, so new installs can be counted.
  let first = false;
  AsyncStorage.getItem('khutbah.install.v1')
    .then((v) => {
      install = v ?? rid();
      first = !v;
      if (!v) AsyncStorage.setItem('khutbah.install.v1', install).catch(() => {});
    })
    .catch(() => (install = rid()))
    .finally(() => track('app.open', { first }));

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('error', (e) => trackError(e.error ?? e.message, 'window.onerror', { file: String(e.filename ?? '').slice(-120), line: e.lineno }));
    window.addEventListener('unhandledrejection', (e) => trackError(e.reason, 'unhandledrejection'));
    window.addEventListener('pagehide', () => void flush(true));
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush(true));
  } else {
    const g = globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } };
    const prev = g.ErrorUtils?.getGlobalHandler();
    g.ErrorUtils?.setGlobalHandler((e, fatal) => {
      trackError(e, fatal ? 'fatal' : 'global');
      void flush();
      prev?.(e, fatal);
    });
  }
  setInterval(() => void flush(), FLUSH_MS);
}
