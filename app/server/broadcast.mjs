// Mosque live sessions: the imam's console sends what is said, listeners and the TV receive it.
//
//   console  --ws /broadcast/CODE?key=KEY-->  server  --ws /live/CODE-->  listener phones, TV screens
//
// The console (the imam's or the mosque's computer) recognises the speech, finds Qur'an verses
// and khutbah formulas on the device, and sends each sentence. The server shows the Arabic to every
// listener at once, then translates it into the mosque's languages (translation memory, then the
// model) and sends each translation when it is ready, so slow translation never holds the live
// text back. Sessions live in memory; their history (and transcript) is kept in SQLite.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { db } from './db.mjs';
import { LANGUAGE_NAMES, translateText } from './translate.mjs';

db.exec(`
  create table if not exists live_sessions (
    code text primary key, mosque text not null, masjid_id text, title text not null, imam text,
    languages text not null, started_at integer not null, ended_at integer, lines integer not null default 0,
    transcript text
  );
`);
const putRow = db.prepare('insert into live_sessions (code, mosque, masjid_id, title, imam, languages, started_at) values (?, ?, ?, ?, ?, ?, ?)');
const saveRow = db.prepare('update live_sessions set lines = ?, transcript = ?, ended_at = ? where code = ?');
const listRows = db.prepare('select code, mosque, masjid_id as masjidId, title, imam, languages, started_at as startedAt, ended_at as endedAt, lines from live_sessions order by started_at desc limit 100');

const LIMITS = { mosque: 120, title: 160, imam: 80, ar: 4000, partial: 2000 };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to read out and type
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** code -> session. Each: public fields, the console's key, what was said, who is connected. */
const live = new Map();

/** True when the request may manage sessions: ADMIN_TOKEN (app/.env) in the x-admin-token header, or no token set (local demo). */
export function adminOk(req) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return true;
  const a = Buffer.from(String(req.headers['x-admin-token'] ?? ''));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const publicSession = (s) => ({ code: s.code, mosque: s.mosque, masjidId: s.masjidId, title: s.title, imam: s.imam, languages: s.languages, onHold: s.onHold });

function newCode() {
  for (;;) {
    const bytes = randomBytes(6);
    const code = [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    if (code !== 'DEMO01' && !live.has(code)) return code;
  }
}

/** POST /api/live-sessions {mosque, title, imam?, masjidId?, languages[]} -> {code, key, session}. */
export function createSession(b) {
  const languages = (Array.isArray(b.languages) ? b.languages : []).filter((l) => l in LANGUAGE_NAMES);
  const mosque = str(b.mosque, LIMITS.mosque);
  const title = str(b.title, LIMITS.title) || 'Jumu‘ah khutbah';
  if (!mosque) return { status: 400, error: 'mosque is needed' };
  if (!languages.length) return { status: 400, error: 'choose at least one language' };
  const s = {
    code: newCode(),
    key: randomBytes(18).toString('base64url'),
    mosque,
    title,
    imam: str(b.imam, LIMITS.imam) || undefined,
    masjidId: str(b.masjidId, 40) || undefined,
    languages,
    startedAt: Date.now(),
    finals: [],
    partial: '',
    nextId: 1,
    context: [],
    seen: new Set(),
    onHold: false,
    ended: false,
    listeners: new Set(),
    consoles: new Set(),
  };
  // One live khutbah per masjid: a new one ends any earlier broadcast left running there.
  if (s.masjidId) for (const old of live.values()) if (old.masjidId === s.masjidId && !old.ended) endSession(old);
  live.set(s.code, s);
  putRow.run(s.code, s.mosque, s.masjidId ?? null, s.title, s.imam ?? null, JSON.stringify(languages), s.startedAt);
  return { code: s.code, key: s.key, session: publicSession(s) };
}

/** Live and recently ended sessions, for the directory's "live now" and the join screen. */
export const activeSessions = () =>
  [...live.values()].filter((s) => !s.ended).map((s) => ({ ...publicSession(s), startedAt: s.startedAt, listeners: s.listeners.size }));

/** Session history for the mosque dashboard (admin only). */
export const sessionHistory = () =>
  listRows.all().map((r) => ({ ...r, languages: JSON.parse(r.languages), live: live.has(r.code) && !live.get(r.code).ended }));

export const hasSession = (code) => live.has(code);

const send = (ws, msg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg));
function toListeners(s, msg) {
  const data = JSON.stringify(msg);
  for (const ws of s.listeners) if (ws.readyState === ws.OPEN) ws.send(data);
}
const viewers = (s) => s.consoles.forEach((ws) => send(ws, { type: 'viewers', n: s.listeners.size }));

let saveTimer = null;
const dirty = new Set();
/** The transcript is written at most every 2 s (and at the end), not on every sentence. */
function persist(s, now = false) {
  dirty.add(s);
  const flush = () => {
    saveTimer = null;
    for (const x of dirty) saveRow.run(x.finals.length, JSON.stringify(x.finals.map(({ id, ar, tr, verses, recited }) => ({ id, ar, tr, verses, recited }))), x.endedAt ?? null, x.code);
    dirty.clear();
  };
  if (now) {
    if (saveTimer) clearTimeout(saveTimer);
    return flush();
  }
  saveTimer ??= setTimeout(flush, 2000);
}

/** A listener (phone or TV) joined: everything said so far, then every new word. */
export function joinListener(ws, code) {
  const s = live.get(code);
  if (!s) return false;
  s.listeners.add(ws);
  send(ws, { type: 'hello', session: publicSession(s), finals: s.finals, ended: s.ended });
  if (s.partial && !s.ended) send(ws, { type: 'partial', id: s.nextId, ar: s.partial });
  viewers(s);
  ws.on('close', () => {
    s.listeners.delete(ws);
    viewers(s);
  });
  return true;
}

/** The imam's console. Returns false when the code or key is wrong. */
export function joinConsole(ws, code, key) {
  const s = live.get(code);
  if (!s || typeof key !== 'string') return false;
  const a = Buffer.from(key);
  const b = Buffer.from(s.key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  s.consoles.add(ws);
  send(ws, { type: 'welcome', session: publicSession(s), lines: s.finals.length, ended: s.ended, translator: s.languages });
  viewers(s);
  ws.on('close', () => s.consoles.delete(ws));
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    onConsole(s, ws, msg);
  });
  return true;
}

function onConsole(s, ws, msg) {
  if (s.ended && msg.type !== 'end') return;
  switch (msg.type) {
    case 'partial': {
      s.partial = str(msg.ar, LIMITS.partial);
      toListeners(s, { type: 'partial', id: s.nextId, ar: s.partial });
      return;
    }
    case 'final': {
      // The console resends sentences it sent while offline; each client id is taken once.
      const cid = str(msg.cid, 40);
      if (cid && s.seen.has(cid)) return send(ws, { type: 'ack', cid });
      const ar = str(msg.ar, LIMITS.ar);
      if (!ar) return;
      if (cid) s.seen.add(cid);
      const at = (Date.now() - s.startedAt) / 1000;
      const seg = {
        id: s.nextId++,
        start: s.finals.at(-1)?.end ?? 0,
        end: at,
        ar,
        tr: cleanTr(msg.tr, s.languages),
        pieces: cleanPieces(msg.pieces),
        verses: cleanVerses(msg.verses),
        recited: msg.recited === true,
      };
      seg.done = seg.recited || s.languages.every((l) => seg.tr[l]);
      s.partial = '';
      s.finals.push(seg);
      toListeners(s, { type: 'final', segment: seg });
      send(ws, { type: 'ack', cid, id: seg.id });
      persist(s);
      if (!seg.done) void translateSegment(s, seg);
      return;
    }
    case 'hold':
      s.onHold = msg.on === true;
      toListeners(s, { type: 'hold', on: s.onHold });
      return;
    case 'end':
      return endSession(s);
  }
}

function endSession(s) {
  if (s.ended) return;
  s.ended = true;
  s.endedAt = Date.now();
  s.partial = '';
  toListeners(s, { type: 'ended' });
  persist(s, true);
  // Late joiners see "ended" for a while; then the code is free again.
  setTimeout(() => live.delete(s.code), 6 * 3600_000).unref?.();
}

// A broadcast whose console has been gone for 3 hours (browser closed, never ended) is ended.
const ABANDONED_MS = 3 * 3600_000;
setInterval(() => {
  const now = Date.now();
  for (const s of live.values()) {
    if (s.ended) continue;
    if (s.consoles.size) s.lastConsole = now;
    else if (now - (s.lastConsole ?? s.startedAt) > ABANDONED_MS) endSession(s);
  }
}, 60_000).unref?.();

async function translateSegment(s, seg) {
  const context = s.context.slice(-4);
  s.context.push(seg.ar);
  const langs = s.languages.filter((l) => !seg.tr[l]);
  const out = {};
  await Promise.all(
    langs.map(async (lang) => {
      const r = await translateText({ text: seg.ar, lang, languageName: LANGUAGE_NAMES[lang], context });
      if (r.text) out[lang] = r.text;
    }),
  );
  Object.assign(seg.tr, out);
  seg.done = true;
  toListeners(s, { type: 'tr', id: seg.id, tr: out, done: true });
  persist(s);
}

// What the console sends is checked and trimmed: it reaches every listener's screen.
function cleanTr(tr, languages) {
  const out = {};
  if (tr && typeof tr === 'object') for (const l of languages) if (typeof tr[l] === 'string' && tr[l].trim()) out[l] = tr[l].slice(0, 4000);
  return out;
}
function cleanPieces(pieces) {
  if (!Array.isArray(pieces)) return undefined;
  const out = pieces.slice(0, 40).filter((p) => p && typeof p.text === 'string').map((p) => (p.quran ? { text: p.text.slice(0, 4000), quran: true } : { text: p.text.slice(0, 4000) }));
  return out.length ? out : undefined;
}
function cleanVerses(verses) {
  if (!Array.isArray(verses)) return undefined;
  const out = verses
    .slice(0, 12)
    .filter((v) => v && /^\d{1,3}:\d{1,3}$/.test(v.key))
    .map((v) => ({ key: v.key, surahName: str(v.surahName, 60) || undefined, tr: cleanTr(v.tr, Object.keys(LANGUAGE_NAMES)) }));
  return out.length ? out : undefined;
}
