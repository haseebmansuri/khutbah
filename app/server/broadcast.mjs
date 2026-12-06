// Mosque live sessions: the imam's console sends what is said, listeners and the TV receive it.
//
//   console  --ws /broadcast/CODE?key=KEY-->  server  --ws /live/CODE-->  listener phones, TV screens
//
// The console (the imam's or the mosque's computer) recognises the speech, finds Qur'an verses
// and khutbah formulas on the device, and sends each sentence. The server shows the Arabic to every
// listener at once, then translates it into the mosque's languages (translation memory, then the
// model) and sends each translation when it is ready, so slow translation never holds the live
// text back (DECISIONS A-8).
//
// Live sessions are kept in memory for speed and written to Postgres as they happen
// (live_sessions, transcript_segments). After a server restart, broadcasts still running are
// restored, so the console reconnects with its key and resends what it queued; an ended broadcast
// can still be opened by its code, from the database.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { normalizeArabic } from './arabic.mjs';
import { requireMasjid } from './auth.mjs';
import { fail, logError, str } from './http.mjs';
import { audit, one, q } from './store.mjs';
import { freeOn, freeTranslate, LANGUAGE_NAMES, translateText, translator } from './translate.mjs';

const LIMITS = { mosque: 120, title: 160, imam: 80, ar: 4000, partial: 2000 };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to read out and type
const keyHash = (key) => createHash('sha256').update(String(key)).digest('hex');

/** code -> session. Each: public fields, what was said, who is connected. */
const live = new Map();

const publicSession = (s) => ({ code: s.code, mosque: s.mosque, masjidId: s.masjidId, title: s.title, imam: s.imam, languages: s.languages, onHold: s.onHold });
const rowSession = (row) => ({ code: row.code, mosque: row.mosque, masjidId: row.masjid_id ?? undefined, title: row.title, imam: row.imam ?? undefined, languages: row.languages });

async function newCode() {
  for (;;) {
    const code = [...randomBytes(6)].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    if (code !== 'DEMO01' && !live.has(code) && !(await one('select 1 from live_sessions where code = $1', [code]))) return code;
  }
}

function memorySession(row) {
  return {
    ...rowSession(row),
    keyHash: row.console_key_hash,
    startedAt: new Date(row.started_at).getTime(),
    finals: [],
    partial: '',
    nextId: 1,
    context: [],
    seen: new Set(),
    // Sentences whose database write failed, by client id: a resend retries the write.
    unsaved: new Map(),
    onHold: row.on_hold === true,
    ended: false,
    listeners: new Set(),
    consoles: new Set(),
    writes: Promise.resolve(),
  };
}

/**
 * Database writes for one session happen in order (a sentence is stored before its translation).
 * Resolves true when this write succeeded, false when it failed (logged; the chain carries on).
 */
function write(s, fn) {
  const done = s.writes.then(fn).then(
    () => true,
    (e) => {
      logError(`saving broadcast ${s.code}`, e);
      return false;
    },
  );
  s.writes = done;
  return done;
}

/**
 * Stores a sentence, then tells the console it is safe: the console drops a sentence from its
 * resend queue only on this ack, so nothing acknowledged can be lost. A failed write is not
 * acknowledged; the console resends it and the write is tried again.
 */
function saveSegment(s, seg, ws) {
  return write(s, () =>
    q(
      `insert into transcript_segments (session_code, seq, cid, at_seconds, ar, ar_norm, tr, pieces, verses, recited) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (session_code, seq) do nothing`,
      [s.code, seg.id, seg.cid ?? null, seg.end, seg.ar, normalizeArabic(seg.ar), JSON.stringify(seg.tr), seg.pieces ? JSON.stringify(seg.pieces) : null, seg.verses ? JSON.stringify(seg.verses) : null, seg.recited],
    ),
  ).then((ok) => {
    if (ok) {
      if (seg.cid) s.unsaved.delete(seg.cid);
      send(ws, { type: 'ack', cid: seg.cid, id: seg.id });
    } else if (seg.cid) s.unsaved.set(seg.cid, seg);
  });
}

/**
 * POST /api/live-sessions {mosque, title, imam?, masjidId?, languages[]} -> {code, key, session}.
 * A broadcast for a masjid needs one of its committee (or a super-admin); one without a masjid
 * needs a super-admin.
 */
export async function createSession(a, b) {
  const languages = (Array.isArray(b.languages) ? b.languages : []).filter((l) => l in LANGUAGE_NAMES);
  const mosque = str(b.mosque, LIMITS.mosque);
  const title = str(b.title, LIMITS.title) || 'Jumu‘ah khutbah';
  const masjidId = str(b.masjidId, 40) || undefined;
  if (!mosque) fail(400, 'mosque is needed');
  if (!languages.length) fail(400, 'choose at least one language');
  if (masjidId) {
    const m = await one(`select status from masjids where id = $1`, [masjidId]);
    if (!m || m.status !== 'listed') fail(404, 'No such masjid in the directory.');
    await requireMasjid(a, masjidId);
  } else if (!a.isSuper) fail(403, 'Choose the masjid you manage.');
  const key = randomBytes(18).toString('base64url');
  const row = await one(
    `insert into live_sessions (code, masjid_id, mosque, title, imam, languages, console_key_hash, started_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
    [await newCode(), masjidId ?? null, mosque, title, str(b.imam, LIMITS.imam) || null, JSON.stringify(languages), keyHash(key), a.user?.id ?? null],
  );
  const s = memorySession(row);
  // One live khutbah per masjid: a new one ends any earlier broadcast left running there (A-9).
  if (s.masjidId) for (const old of live.values()) if (old.masjidId === s.masjidId && !old.ended) endSession(old);
  live.set(s.code, s);
  await audit(a, 'broadcast.start', s.code, { masjidId });
  return { code: s.code, key, session: publicSession(s) };
}

/** Live sessions, for the directory's "live now" and the join screen. */
export const activeSessions = () =>
  [...live.values()].filter((s) => !s.ended).map((s) => ({ ...publicSession(s), startedAt: s.startedAt, listeners: s.listeners.size }));

/** Session history for the mosque dashboard: every masjid for a super-admin, else the caller's masjids. */
export async function sessionHistory(a, masjidId) {
  const params = [];
  const where = [];
  if (masjidId) where.push(`s.masjid_id = $${params.push(masjidId)}`);
  if (!a.isSuper) where.push(`s.masjid_id in (select masjid_id from masjid_members where user_id = $${params.push(a.user?.id ?? null)} and status = 'active')`);
  const rows = await q(
    `select s.code, s.mosque, s.masjid_id as "masjidId", s.title, s.imam, s.languages, s.started_at as "startedAt", s.ended_at as "endedAt",
            (select count(*)::int from transcript_segments t where t.session_code = s.code) as lines
     from live_sessions s ${where.length ? `where ${where.join(' and ')}` : ''} order by s.started_at desc limit 100`,
    params,
  );
  return rows.map((r) => ({
    ...r,
    imam: r.imam ?? undefined,
    masjidId: r.masjidId ?? undefined,
    startedAt: new Date(r.startedAt).getTime(),
    endedAt: r.endedAt ? new Date(r.endedAt).getTime() : undefined,
    live: live.has(r.code) && !live.get(r.code).ended,
  }));
}

const findRow = (code) => one('select code, mosque, masjid_id, title, imam, languages from live_sessions where code = $1', [code]);

/** GET /api/live/:code for a mosque session: live, or ended (also from the database). */
export async function findSession(code) {
  const s = live.get(code);
  if (s) return s.ended ? { ...publicSession(s), ended: true } : publicSession(s);
  const row = await findRow(code);
  return row ? { ...rowSession(row), ended: true } : null;
}

/** Everything said in a session, as listeners receive it. */
async function storedSegments(code) {
  const rows = await q('select seq, cid, at_seconds, ar, tr, pieces, verses, recited from transcript_segments where session_code = $1 order by seq', [code]);
  let prev = 0;
  return rows.map((r) => {
    const seg = { id: r.seq, start: prev, end: r.at_seconds, ar: r.ar, tr: r.tr ?? {}, pieces: r.pieces ?? undefined, verses: r.verses ?? undefined, recited: r.recited, done: true, cid: r.cid ?? undefined };
    prev = r.at_seconds;
    return seg;
  });
}

const send = (ws, msg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg));
function toListeners(s, msg) {
  const data = JSON.stringify(msg);
  for (const ws of s.listeners) if (ws.readyState === ws.OPEN) ws.send(data);
}
const viewers = (s) => s.consoles.forEach((ws) => send(ws, { type: 'viewers', n: s.listeners.size }));
const outward = ({ cid, ...seg }) => seg;

/** A listener (phone or TV) joined: everything said so far, then every new word. False when the code is unknown. */
export async function joinListener(ws, code) {
  const s = live.get(code);
  if (!s) {
    // An ended broadcast, from the database: its transcript, marked ended.
    const row = await findRow(code);
    if (!row) return false;
    send(ws, { type: 'hello', session: rowSession(row), finals: (await storedSegments(code)).map(outward), ended: true });
    return true;
  }
  s.listeners.add(ws);
  send(ws, { type: 'hello', session: publicSession(s), finals: s.finals.map(outward), ended: s.ended });
  if (s.partial && !s.ended) send(ws, { type: 'partial', id: s.nextId, ar: s.partial });
  viewers(s);
  ws.on('close', () => {
    s.listeners.delete(ws);
    viewers(s);
  });
  return true;
}

/** The running broadcast whose console key this is, or null. */
function withKey(code, key) {
  const s = live.get(code);
  if (!s || typeof key !== 'string' || key.length > 200) return null;
  const a = Buffer.from(keyHash(key));
  const b = Buffer.from(s.keyHash);
  return a.length === b.length && timingSafeEqual(a, b) ? s : null;
}

/** True for the console of a broadcast that has not ended (for console-only services such as the recogniser). */
export const consoleAllowed = (code, key) => !!withKey(code, key) && !live.get(code).ended;

/** The imam's console. Returns false when the code or key is wrong. */
export function joinConsole(ws, code, key) {
  const s = withKey(code, key);
  if (!s) return false;
  // Already ended (here or elsewhere): the console shows that rather than staying "live".
  if (s.ended) {
    send(ws, { type: 'ended' });
    ws.close(4410, 'ended');
    return true;
  }
  s.consoles.add(ws);
  s.lastConsole = Date.now();
  send(ws, { type: 'welcome', session: publicSession(s), lines: s.finals.length, ended: s.ended, translator: s.languages });
  viewers(s);
  ws.on('close', () => {
    s.consoles.delete(ws);
    s.lastConsole = Date.now();
  });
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
  // JSON.parse accepts null, numbers and arrays; only objects are messages.
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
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
      if (cid && s.seen.has(cid)) {
        // Taken before: retry its write if that failed, else ack once it is stored.
        const unsaved = s.unsaved.get(cid);
        if (unsaved) void saveSegment(s, unsaved, ws);
        else void s.writes.then(() => send(ws, { type: 'ack', cid }));
        return;
      }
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
        cid: cid || undefined,
      };
      seg.done = seg.recited || s.languages.every((l) => seg.tr[l]);
      s.partial = '';
      s.finals.push(seg);
      toListeners(s, { type: 'final', segment: outward(seg) });
      void saveSegment(s, seg, ws);
      if (!seg.done) void translateSegment(s, seg);
      return;
    }
    case 'hold':
      s.onHold = msg.on === true;
      toListeners(s, { type: 'hold', on: s.onHold });
      // Kept, so a paused broadcast is still paused after a server restart.
      write(s, () => q('update live_sessions set on_hold = $2 where code = $1', [s.code, s.onHold]));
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
  // The consoles too: ended by its own End, a newer broadcast at the same masjid, or the
  // 3-hour timer. After the pending writes, so every ack reaches the console first.
  void write(s, () => q('update live_sessions set ended_at = now() where code = $1 and ended_at is null', [s.code])).then(() => {
    for (const ws of s.consoles) {
      send(ws, { type: 'ended' });
      ws.close(4410, 'ended');
    }
  });
  // Late joiners see "ended" from memory for a while; after that, from the database.
  setTimeout(() => live.delete(s.code), 6 * 3600_000).unref?.();
}

/**
 * After a restart: broadcasts that were running come back (their consoles reconnect with their
 * keys and resend what they queued); ones started more than 12 hours ago are closed.
 */
export async function restoreSessions() {
  await q(`update live_sessions set ended_at = now() where ended_at is null and started_at < now() - interval '12 hours'`);
  const rows = await q('select * from live_sessions where ended_at is null');
  for (const row of rows) {
    const s = memorySession(row);
    s.finals = await storedSegments(s.code);
    for (const f of s.finals) {
      if (f.cid) s.seen.add(f.cid);
      // A translation still running when the server stopped is done again.
      f.done = f.recited || s.languages.every((l) => f.tr[l]);
    }
    s.nextId = (s.finals.at(-1)?.id ?? 0) + 1;
    s.context = s.finals.slice(-4).map((f) => f.ar);
    s.lastConsole = Date.now();
    live.set(s.code, s);
    for (const f of s.finals) if (!f.done) void translateSegment(s, f);
  }
  return rows.length;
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
  // With a model running, the free translator's line (under a second) is shown first and the model's
  // better one (several seconds) replaces it; without a model, translateText uses the free one.
  const quickFirst = !!translator() && freeOn();
  await Promise.all(
    langs.map(async (lang) => {
      let settled = false;
      // A moment's wait first: a line already in the translation memory needs no quick version.
      if (quickFirst)
        setTimeout(() => {
          if (settled) return;
          void freeTranslate(seg.ar, lang).then((quick) => {
            if (!quick || settled || out[lang]) return;
            seg.tr[lang] = quick;
            toListeners(s, { type: 'tr', id: seg.id, tr: { [lang]: quick } });
          });
        }, 300);
      const r = await translateText({ text: seg.ar, lang, languageName: LANGUAGE_NAMES[lang], context, best: quickFirst });
      settled = !!r.text;
      if (r.text) out[lang] = r.text;
    }),
  );
  Object.assign(seg.tr, out);
  seg.done = true;
  toListeners(s, { type: 'tr', id: seg.id, tr: out, done: true });
  if (Object.keys(seg.tr).length) write(s, () => q('update transcript_segments set tr = $3 where session_code = $1 and seq = $2', [s.code, seg.id, JSON.stringify(seg.tr)]));
}

/** Waits for every pending database write (tests, shutdown). */
export const flushWrites = () => Promise.all([...live.values()].map((s) => s.writes));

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

// ---- search over what was said (the khutbah library) --------------------------------------

/** GET /api/search?q=&masjid= : sentences from mosque broadcasts, Arabic (harakat-insensitive) or any translation. */
export async function searchTranscripts(text, { masjidId, limit = 30 } = {}) {
  const query = String(text ?? '').trim().slice(0, 200);
  if (query.length < 2) return [];
  const ar = normalizeArabic(query);
  const params = [query, ar || query];
  const tsq = `(websearch_to_tsquery('english', $1) || websearch_to_tsquery('simple', $1) || websearch_to_tsquery('arabic', $2))`;
  const where = [`t.search @@ ${tsq}`];
  if (masjidId) where.push(`s.masjid_id = $${params.push(masjidId)}`);
  const rows = await q(
    `select s.code, s.title, s.mosque, s.masjid_id as "masjidId", s.imam, s.started_at as "startedAt", t.seq, t.ar, t.tr, t.verses
     from transcript_segments t join live_sessions s on s.code = t.session_code
     where ${where.join(' and ')} order by ts_rank(t.search, ${tsq}) desc, s.started_at desc limit ${Math.min(Math.max(Number(limit) || 30, 1), 100)}`,
    params,
  );
  return rows.map((r) => ({ ...r, masjidId: r.masjidId ?? undefined, imam: r.imam ?? undefined, verses: r.verses ?? undefined, startedAt: new Date(r.startedAt).getTime() }));
}
