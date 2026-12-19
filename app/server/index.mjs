// The khutbah backend: REST API + WebSocket relay (one Node process).
//   * Postgres (pg.mjs): masjids, accounts, mosque broadcasts and transcripts, translation memory,
//     notes, review queue, audit log. Migrations run at start-up.
//   * Live: the imam's console -> listeners and TV screens (broadcast.mjs), plus the DEMO01 loop
//     of the sample khutbah.
//   * Translation and notes for "Listen with my phone" (model + translation memory).
//   * Anonymous diagnostics (telemetry.mjs, SQLite) and their private dashboard.
// Settings come from app/.env: see app/.env.example.
import './env.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { actor, cleanUp, me, requireActor, signInAvailable, signInWith, signOut, startSignIn, verifySignIn } from './auth.mjs';
import { scheduleBackups } from './backup.mjs';
import * as asr from './asr.mjs';
import { openStream, provider as liveAsrProvider, streamAvailable } from './asr-stream.mjs';
import { activeSessions, consoleAllowed, createSession, findSession, flushWrites, joinConsole, joinListener, restoreSessions, searchTranscripts, sessionHistory } from './broadcast.mjs';
import * as claude from './claude.mjs';
import { addMember, claimMasjid, decide, getMasjid, listMasjids, listMembers, listProfiles, listVerifications, putProfile, removeMember, seedDirectory, submitMasjid } from './directory.mjs';
import { body, clientIp, rawBody, fail, HttpError, json, limit, logError, logRequest, preflight, str } from './http.mjs';
import { connect, migrateUp, migrationStatus } from './pg.mjs';
import { notesKey, recallNotes, rememberNotes, stats, store } from './store.mjs';
import { adminAllowed, adminPage, overview, record } from './telemetry.mjs';
import { canTranslate, translateText, translatorStatus } from './translate.mjs';

const db = await connect();
store.db = db;
if (process.env.MIGRATE_ON_START !== '0') await migrateUp(db);
await seedDirectory();
const restored = await restoreSessions();
scheduleBackups(db);
setInterval(() => cleanUp().catch((e) => logError('clean-up', e)), 3600_000).unref?.();

const PORT = Number(process.env.PORT ?? 4000);
const khutbah = JSON.parse(readFileSync(new URL('./data/demo-khutbah.json', import.meta.url)));
const khutbahs = new Map([[khutbah.id, khutbah]]);
const LANGUAGES = ['en', 'hi', 'ur', 'ur-Latn', 'bn', 'ml', 'ta'];

// One demo live session that loops the sample khutbah.
const sessions = new Map([
  ['DEMO01', { code: 'DEMO01', mosque: khutbah.mosque, title: khutbah.title, languages: LANGUAGES }],
]);

// POST /api/translate {text, lang, languageName, from?, context?}
// Translation memory first (instant, free), then the model; 503 when neither can answer.
async function translateRoute(req, res) {
  limit('translate', clientIp(req), 240, 60_000);
  const b = await body(req);
  const text = str(b.text, 2000).trim();
  const lang = str(b.lang, 16);
  const languageName = str(b.languageName, 60);
  const from = str(b.from, 30) || 'Arabic';
  if (!text || !lang || !languageName) return json(res, 400, { error: 'text, lang and languageName are needed' });
  const context = Array.isArray(b.context) ? b.context.slice(-4).map((c) => str(c, 600)) : [];
  const out = await translateText({ text, lang, languageName, from, context, best: b.best === true });
  return out.text ? json(res, 200, out) : json(res, out.status, { error: out.error });
}

// POST /api/asr?code=&key=  body: 16 kHz mono 16-bit PCM (2 to 45 s) -> {text, ms, skipped?}
// Only for a running broadcast's console: the recogniser is one CPU-heavy model on this computer.
async function asrRoute(req, res, url) {
  const code = str(url.searchParams.get('code'), 12).toUpperCase();
  if (!consoleAllowed(code, url.searchParams.get('key'))) return json(res, 403, { error: 'only the console of a running broadcast can use the recogniser' });
  limit('asr', code, 20, 60_000);
  if (!asr.available()) return json(res, 503, { error: 'the recogniser is not running' });
  const pcm = await rawBody(req, 45 * 16000 * 2);
  if (pcm.length < 2 || pcm.length % 2) return json(res, 400, { error: 'send 16 kHz 16-bit mono PCM' });
  try {
    return json(res, 200, await asr.transcribe(pcm));
  } catch {
    return json(res, 502, { error: 'the recogniser failed' });
  }
}

// POST /api/notes {lines: [{ar, tr?, verses?}], lang, languageName}
async function notesRoute(req, res) {
  limit('notes', clientIp(req), 10, 60_000);
  const b = await body(req);
  const lang = str(b.lang, 16);
  const languageName = str(b.languageName, 60);
  const lines = Array.isArray(b.lines) ? b.lines.slice(0, 600) : [];
  if (!lines.length || !lang || !languageName) return json(res, 400, { error: 'lines, lang and languageName are needed' });
  const transcript = lines
    .map((l, i) => `${i + 1}. ${str(l.ar, 1500)}${Array.isArray(l.verses) && l.verses.length ? ` [Qur'an ${l.verses.map((v) => str(v, 12)).join(', ')}]` : ''}${l.tr ? `\n   ${str(l.tr, 1500)}` : ''}`)
    .join('\n');
  const key = notesKey(transcript, lang);
  const memo = await recallNotes(key);
  if (memo) return json(res, 200, { ...memo, source: 'memory' });
  if (!claude.available()) return json(res, 503, { error: 'no model: add ANTHROPIC_API_KEY to app/.env' });
  try {
    const out = await claude.notes({ transcript, languageName });
    if (!out) return json(res, 502, { error: 'the model declined' });
    await rememberNotes(key, lang, out).catch((e) => logError('notes memory', e));
    return json(res, 200, { ...out, source: 'model' });
  } catch {
    return json(res, 502, { error: 'notes failed' });
  }
}

// 8 kHz, 8-bit mono silence, long enough to cover the transcript.
function silentWav(seconds) {
  const rate = 8000;
  const n = rate * seconds;
  const buf = Buffer.alloc(44 + n, 128);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n, 40);
  return buf;
}

const listItem = ({ id, title, speaker, mosque, date, segments }) => ({
  id, title, speaker, mosque, date, duration: segments.at(-1).end, languages: LANGUAGES,
});

/** GET /healthz: the process and the database answer. */
async function health(res) {
  try {
    await db.query('select 1');
    const migrations = await migrationStatus(db);
    return json(res, 200, { ok: true, db: db.kind, migrations: migrations.filter((m) => m.applied).map((m) => m.version), pending: migrations.filter((m) => !m.applied).length });
  } catch (e) {
    logError('health', e);
    return json(res, 503, { ok: false });
  }
}

const requireSuper = async (req) => {
  const a = await requireActor(req);
  if (!a.isSuper) fail(403, 'Only a super-admin can do this.');
  return a;
};

/**
 * The API. Each route: [method, path pattern, handler(req, res, match, url)]. A handler returns
 * a value to send as JSON (200, or {status, body}) or answers itself; errors it throws with a
 * status (http.mjs fail) become {error}.
 */
const routes = [
  ['GET', /^\/healthz$/, (req, res) => health(res)],
  ['GET', /^\/api\/capabilities$/, async () => ({ translate: canTranslate(), notes: claude.available(), model: translatorStatus(), memory: await stats(), signIn: signInAvailable(), signInWith: signInWith(), asr: asr.available(), asrStream: streamAvailable() })],
  ['POST', /^\/api\/asr$/, (req, res, m, url) => asrRoute(req, res, url)],
  ['POST', /^\/api\/translate$/, (req, res) => translateRoute(req, res)],
  ['POST', /^\/api\/notes$/, (req, res) => notesRoute(req, res)],

  // Accounts (auth.mjs)
  ['POST', /^\/api\/auth\/start$/, async (req) => startSignIn(await body(req, 4000), clientIp(req))],
  ['POST', /^\/api\/auth\/verify$/, async (req) => verifySignIn(await body(req, 4000), clientIp(req))],
  ['POST', /^\/api\/auth\/sign-out$/, async (req) => (await signOut(req), { signedOut: true })],
  ['GET', /^\/api\/me$/, async (req) => me(await requireActor(req))],
  // Phase 1 clients ask this; a plain yes/no (200 either way).
  ['GET', /^\/api\/admin\/check$/, async (req) => ({ ok: !!(await actor(req)), open: false })],

  // Mosque broadcasts (broadcast.mjs)
  ['POST', /^\/api\/live-sessions$/, async (req) => {
    const a = await requireActor(req);
    limit('live-create', a.user?.id ?? clientIp(req), 30, 3600_000);
    return { status: 201, body: await createSession(a, await body(req, 20_000)) };
  }],
  ['GET', /^\/api\/live-sessions$/, () => activeSessions()],
  ['GET', /^\/api\/live-sessions\/history$/, async (req, res, m, url) => sessionHistory(await requireActor(req), str(url.searchParams.get('masjid'), 40) || undefined)],
  ['GET', /^\/api\/search$/, async (req, res, m, url) => {
    limit('search', clientIp(req), 60, 60_000);
    return searchTranscripts(url.searchParams.get('q'), { masjidId: str(url.searchParams.get('masjid'), 40) || undefined, limit: url.searchParams.get('limit') });
  }],

  // The directory (directory.mjs)
  ['GET', /^\/api\/masjids$/, (req, res, m, url) => listMasjids({ source: url.searchParams.get('source'), q: url.searchParams.get('q'), city: url.searchParams.get('city') })],
  ['POST', /^\/api\/masjids$/, async (req) => {
    limit('masjid-submit', clientIp(req), 10, 3600_000);
    return { status: 201, body: await submitMasjid(await requireActor(req), await body(req, 8000)) };
  }],
  ['GET', /^\/api\/masjids\/([\w-]+)$/, async (req, res, m) => (await getMasjid(m[1])) ?? fail(404, 'No such masjid.')],
  ['POST', /^\/api\/masjids\/([\w-]+)\/claim$/, async (req, res, m) => claimMasjid(await requireActor(req), m[1], await body(req, 4000))],
  ['GET', /^\/api\/masjids\/([\w-]+)\/members$/, async (req, res, m) => listMembers(await requireActor(req), m[1])],
  ['POST', /^\/api\/masjids\/([\w-]+)\/members$/, async (req, res, m) => addMember(await requireActor(req), m[1], await body(req, 4000))],
  ['DELETE', /^\/api\/masjids\/([\w-]+)\/members\/([\w-]+)$/, async (req, res, m) => removeMember(await requireActor(req), m[1], m[2])],
  ['GET', /^\/api\/masjid-profiles$/, () => listProfiles()],
  ['PUT', /^\/api\/masjid-profiles\/([\w-]+)$/, async (req, res, m) => putProfile(await requireActor(req), m[1], await body(req, 20_000))],
  ['GET', /^\/api\/admin\/verifications$/, async (req, res, m, url) => (await requireSuper(req), listVerifications(url.searchParams.get('status') ?? 'pending'))],
  ['POST', /^\/api\/admin\/verifications\/(\d+)$/, async (req, res, m) => decide(await requireSuper(req), m[1], await body(req, 4000))],

  // Recorded khutbahs (demo data) and the live caption feed by code
  ['GET', /^\/api\/khutbahs$/, () => [...khutbahs.values()].map(listItem)],
  ['GET', /^\/api\/khutbahs\/([\w-]+)$/, (req, res, m) => {
    const k = khutbahs.get(m[1]);
    return k ? { ...listItem(k), ...k, audioUrl: `/audio/${k.id}.wav` } : fail(404, 'not found');
  }],
  ['GET', /^\/api\/live\/(\w+)$/, async (req, res, m) => {
    const code = m[1].toUpperCase();
    return sessions.get(code) ?? (await findSession(code)) ?? fail(404, 'No live khutbah with that code');
  }],
];

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;
  let m;

  if (req.method === 'OPTIONS') return preflight(req, res);
  // Diagnostics from apps (sent as text/plain or JSON; navigator.sendBeacon can't set headers).
  if (path === '/api/telemetry' && req.method === 'POST') {
    try {
      return json(res, 202, { kept: record(await body(req)) });
    } catch {
      return json(res, 400, { error: 'bad batch' });
    }
  }
  // The private diagnostics page: only with ADMIN_TOKEN (app/.env), via ?token= once, then a cookie.
  if (path === '/admin' || path === '/admin/data.json') {
    if (!process.env.ADMIN_TOKEN) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('The dashboard is off. Set ADMIN_TOKEN in app/.env and restart the server.');
    }
    if (!adminAllowed(req, url)) {
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not allowed. Open /admin?token=YOUR_ADMIN_TOKEN');
    }
    const cookie = `admin=${encodeURIComponent(process.env.ADMIN_TOKEN)}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=2592000`;
    if (path === '/admin/data.json') {
      res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': cookie, 'cache-control': 'no-store' });
      return res.end(JSON.stringify(overview()));
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'set-cookie': cookie, 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" });
    return res.end(adminPage());
  }

  const matching = routes.filter(([, re]) => re.test(path));
  if (matching.length) {
    const route = matching.find(([method]) => method === req.method);
    if (!route) return json(res, 405, { error: 'method not allowed' });
    try {
      const out = await route[2](req, res, path.match(route[1]), url);
      if (res.headersSent || out === undefined) return;
      return out && typeof out === 'object' && 'status' in out && 'body' in out ? json(res, out.status, out.body) : json(res, 200, out);
    } catch (e) {
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      logError(`${req.method} ${path}`, e);
      return res.headersSent ? res.end() : json(res, 500, { error: 'something went wrong on the server' });
    }
  }

  if ((m = path.match(/^\/audio\/([\w-]+)\.wav$/)) && khutbahs.has(m[1])) {
    const wav = silentWav(khutbahs.get(m[1]).segments.at(-1).end + 2);
    // Range support is required for seeking (browsers, iOS AVPlayer).
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = range[1] ? Number(range[1]) : wav.length - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
      res.writeHead(206, {
        'content-type': 'audio/wav',
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${wav.length}`,
        'content-length': end - start + 1,
      });
      return res.end(wav.subarray(start, end + 1));
    }
    res.writeHead(200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': wav.length });
    return res.end(wav);
  }
  if ((m = path.match(/^\/tv\/(\w+)$/)) && sessions.has(m[1].toUpperCase())) {
    const code = m[1].toUpperCase();
    const qr = await QRCode.toDataURL(`khutbah://live/${code}`, { margin: 1, width: 240 });
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(tvPage(code, qr, url.searchParams.get('lang') ?? 'en'));
  }
  if (path === '/') {
    res.writeHead(302, { location: '/tv/DEMO01' });
    return res.end();
  }
  json(res, 404, { error: 'not found' });
}

const server = createServer((req, res) => {
  const t0 = performance.now();
  res.on('finish', () => logRequest(req, res.statusCode, Math.round(performance.now() - t0)));
  handle(req, res).catch((e) => {
    logError('request', e);
    if (!res.headersSent) json(res, 500, { error: 'something went wrong on the server' });
  });
});

// ---- Simulated live stream ----------------------------------------------
// A shared clock loops the sample khutbah so every listener sees the same
// moment, and late joiners receive the lines already spoken.
const segs = khutbah.segments;
const PAUSE = 12; // seconds of "ended" between loops
const CYCLE = segs.at(-1).end + PAUSE;
const startedAt = Date.now();
const clients = new Map(); // ws -> session code
let last = { cycle: -1, segIdx: -1, words: -1 };

function stateAt(ms) {
  const t = ((ms - startedAt) / 1000) % CYCLE;
  const cycle = Math.floor((ms - startedAt) / 1000 / CYCLE);
  const segIdx = segs.findIndex((s) => t >= s.start && t < s.end);
  if (segIdx === -1) return { cycle, segIdx: segs.length, words: 0 };
  const s = segs[segIdx];
  const total = s.ar.split(' ').length;
  // Words arrive over the first 80% of the segment, as streaming STT would.
  const words = Math.min(total, Math.ceil(((t - s.start) / ((s.end - s.start) * 0.8)) * total));
  return { cycle, segIdx, words };
}

/** The demo loop goes to DEMO01's listeners only; mosque sessions have their own rooms (broadcast.mjs). */
function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of clients.keys()) if (ws.readyState === ws.OPEN) ws.send(data);
}

setInterval(() => {
  const now = stateAt(Date.now());
  if (now.cycle !== last.cycle && last.cycle !== -1) broadcast({ type: 'reset' });
  if (now.segIdx !== last.segIdx || now.cycle !== last.cycle) {
    // Finalize every segment we moved past since the last tick.
    const from = now.cycle !== last.cycle ? 0 : Math.max(last.segIdx, 0);
    for (let i = from; i < Math.min(now.segIdx, segs.length); i++) broadcast({ type: 'final', segment: segs[i] });
    if (now.segIdx === segs.length) broadcast({ type: 'ended' });
  }
  if (now.segIdx < segs.length && now.words !== last.words) {
    const s = segs[now.segIdx];
    broadcast({ type: 'partial', id: s.id, ar: s.ar.split(' ').slice(0, now.words).join(' ') });
  }
  last = now;
}, 300);

/** One live recognition stream per broadcast: a console that reconnects replaces its old stream. */
const asrStreams = new Map();
const ASR_MAX_MS = 3 * 60 * 60_000;
function liveAsr(ws, code, key) {
  if (!consoleAllowed(code, key)) return ws.close(4403, 'wrong code or key');
  if (!streamAvailable()) return ws.close(4503, 'no live recogniser');
  asrStreams.get(code)?.close(4409, 'replaced');
  asrStreams.set(code, ws);
  const say = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  let stream;
  try {
    stream = openStream({
      ready: () => say({ type: 'ready', provider: liveAsrProvider() }),
      partial: (text) => say({ type: 'partial', text }),
      final: (text) => say({ type: 'final', text }),
      // A failed recogniser is dropped at once (not left to the provider), so the console can switch to its own.
      error: (message) => {
        logError('live asr', new Error(message));
        say({ type: 'error', message: 'the recogniser had a problem' });
        if (ws.readyState === 1) ws.close(1011, 'recogniser failed');
      },
      closed: () => ws.readyState === 1 && ws.close(1000, 'done'),
    }, 'ar');
  } catch (e) {
    logError('live asr', e);
    return ws.close(1011, 'recogniser unavailable');
  }
  // The broadcast ended, or the stream ran for hours: stop paying for audio nobody follows.
  const check = setInterval(() => {
    if (!consoleAllowed(code, key) || Date.now() - opened > ASR_MAX_MS) ws.close(4410, 'broadcast over');
  }, 30_000);
  const opened = Date.now();
  // Audio seconds streamed, for the log: the free tier is counted in hours a month.
  let bytes = 0;
  ws.on('message', (data, isBinary) => {
    if (isBinary) return (bytes += data.length), stream.send(data);
    if (String(data).includes('"end"')) stream.end();
  });
  ws.on('close', () => {
    clearInterval(check);
    if (asrStreams.get(code) === ws) asrStreams.delete(code);
    stream.close();
    console.log(JSON.stringify({ t: new Date().toISOString(), level: 'info', msg: 'live asr', provider: liveAsrProvider(), code, audioSeconds: Math.round(bytes / 32000) }));
  });
}

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  // Without an 'error' listener, a bad frame (too large, unmasked, invalid UTF-8) would crash the process.
  ws.on('error', (e) => logError('websocket', e));
  let url;
  try {
    url = new URL(req.url, 'http://x');
  } catch {
    return ws.close(4400, 'bad url');
  }
  // The console's microphone for live recognition on the server: /asr/CODE?key=KEY
  const asrCode = url.pathname.match(/^\/asr\/(\w+)$/)?.[1]?.toUpperCase();
  if (asrCode) return liveAsr(ws, asrCode, url.searchParams.get('key'));
  // The imam's console: /broadcast/CODE?key=KEY
  const bc = url.pathname.match(/^\/broadcast\/(\w+)$/)?.[1]?.toUpperCase();
  if (bc) {
    if (!joinConsole(ws, bc, url.searchParams.get('key'))) ws.close(4403, 'wrong code or key');
    return;
  }
  const code = url.pathname.match(/^\/live\/(\w+)/)?.[1]?.toUpperCase();
  if (code && code !== 'DEMO01') {
    joinListener(ws, code).then(
      (ok) => ok || ws.close(4404, 'unknown session'),
      (e) => {
        logError('listener join', e);
        ws.close(1011, 'server error');
      },
    );
    return;
  }
  const session = code && sessions.get(code);
  if (!session) return ws.close(4404, 'unknown session');
  clients.set(ws, code);
  const now = stateAt(Date.now());
  ws.send(JSON.stringify({
    type: 'hello',
    session,
    finals: segs.slice(0, now.segIdx),
    ended: now.segIdx === segs.length,
  }));
  ws.on('close', () => clients.delete(ws));
});

server.listen(PORT, '0.0.0.0', () => {
  const port = server.address().port;
  console.log(`Demo server on http://localhost:${port} (database: ${db.kind}${restored ? `, ${restored} live broadcast(s) restored` : ''})`);
  console.log(`TV caption screen + QR: http://localhost:${port}/tv/DEMO01`);
});

// Stop cleanly: finish writing broadcasts, then close the database (PGlite flushes to disk).
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close();
  for (const ws of wss.clients) ws.close(1001, 'server restarting');
  try {
    await flushWrites();
    await db.close();
  } catch (e) {
    logError('shutdown', e);
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function tvPage(code, qr, lang) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${session(code).mosque} · Live khutbah</title>
<style>
body{margin:0;background:#0b1f1a;color:#f3efe3;font-family:system-ui,sans-serif;display:flex;min-height:100vh}
main{flex:1;padding:40px;display:flex;flex-direction:column;justify-content:flex-end;gap:18px;overflow:hidden}
aside{width:280px;padding:32px;background:#10302a;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center}
.ar{font-size:44px;direction:rtl;text-align:right;line-height:1.6;font-family:'Amiri','Noto Naskh Arabic',serif}
.tr{font-size:30px;color:#d7c58f}.tr[dir=rtl]{text-align:right}
.old{opacity:.35}.partial{color:#9fb7ae}
img{border-radius:8px;background:#fff;padding:8px}h1{font-size:20px;margin:0}small{color:#9fb7ae}
</style></head><body>
<main id="lines"></main>
<aside><h1>${session(code).mosque}</h1><small>Scan to follow in your language</small>
<img src="${qr}" width="220" height="220" alt="QR code"><div>Code <b>${code}</b></div>
<small>Automatic captions may contain errors</small></aside>
<script>
const lang=${JSON.stringify(lang).replace(/</g, '\\u003c')},rtl=['ur','ar'].includes(lang),el=document.getElementById('lines');
let finals=[],partial='';
// Caption text comes from speech recognition: escape it before it touches the page.
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(){const recent=finals.slice(-2);el.innerHTML=recent.map((s,i)=>
'<div class="'+(i<recent.length-1||partial?'old':'')+'"><div class="ar">'+esc(s.ar)+'</div><div class="tr" dir="'+(rtl?'rtl':'ltr')+'">'+esc(s.tr[lang]||s.tr.en)+'</div></div>').join('')+
(partial?'<div class="ar partial">'+esc(partial)+'</div>':'');}
function connect(){const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live/${code}');
ws.onmessage=e=>{const m=JSON.parse(e.data);
if(m.type==='hello'){finals=m.finals;partial=''}
else if(m.type==='partial')partial=m.ar;
else if(m.type==='final'){finals.push(m.segment);partial=''}
else if(m.type==='reset'){finals=[];partial=''}
render()};ws.onclose=()=>setTimeout(connect,2000);}
connect();
</script></body></html>`;
}

function session(code) {
  return sessions.get(code);
}
// A parent process (the API tests) can ask for the same clean stop; Windows has no SIGTERM for children.
process.on('message', (m) => m === 'shutdown' && shutdown());
