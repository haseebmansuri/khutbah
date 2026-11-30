import demo from '@/data/demo-khutbah.json';
import { API_URL, HAS_SERVER } from './config';
import type { Khutbah, KhutbahSummary, LiveSession } from './types';

// Talks to the khutbah server. When no server answers (for example the web
// preview), it falls back to the bundled demo khutbah so the app still works.

const DEMO_LANGUAGES = ['en', 'hi', 'ur', 'ur-Latn', 'bn', 'ml', 'ta'];
const demoKhutbah = demo as unknown as Khutbah;
const demoSummary = (): KhutbahSummary => ({
  id: demoKhutbah.id,
  title: demoKhutbah.title,
  speaker: demoKhutbah.speaker,
  mosque: demoKhutbah.mosque,
  date: demoKhutbah.date,
  duration: demoKhutbah.segments.at(-1)!.end,
  languages: DEMO_LANGUAGES,
});
export const DEMO_SESSION: LiveSession = {
  code: 'DEMO01',
  mosque: demoKhutbah.mosque,
  title: demoKhutbah.title,
  languages: DEMO_LANGUAGES,
};

let offline: Promise<boolean> | null = null;
/** True when the server can't be reached; checked once per app launch. With no server at all, answers at once. */
export function isOffline() {
  offline ??= !HAS_SERVER
    ? Promise.resolve(true)
    : fetch(`${API_URL}/api/khutbahs`, { signal: AbortSignal.timeout(2500) }).then(
        (r) => !r.ok,
        () => true,
      );
  return offline;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  khutbahs: async () => ((await isOffline()) ? [demoSummary()] : get<KhutbahSummary[]>('/api/khutbahs')),
  khutbah: async (id: string): Promise<Khutbah> => {
    if (await isOffline()) {
      if (id !== demoKhutbah.id) throw new Error('This khutbah is not available offline.');
      return { ...demoKhutbah, ...demoSummary(), audioUrl: undefined };
    }
    const k = await get<Khutbah>(`/api/khutbahs/${encodeURIComponent(id)}`);
    return { ...k, audioUrl: `${API_URL}${k.audioUrl}` };
  },
  liveSession: async (code: string) => {
    if (await isOffline()) {
      if (code === DEMO_SESSION.code) return DEMO_SESSION;
      throw new Error('No live khutbah with that code. Try DEMO01.');
    }
    return get<LiveSession>(`/api/live/${encodeURIComponent(code)}`);
  },
  demoKhutbah,
};
