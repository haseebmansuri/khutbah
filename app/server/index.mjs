// Demo backend for the khutbah starter app.
// Serves recorded khutbahs over REST, a silent placeholder audio file, a
// simulated live caption stream over WebSocket, and translation and notes for
// "Listen with my phone" (model + translation memory; see claude.mjs, db.mjs).
// In production the simulator is replaced by the caption worker
// (STT -> Qur'an matcher -> translation).
import './env.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { activeSessions, adminOk, createSession, hasSession, joinConsole, joinListener, sessionHistory } from './broadcast.mjs';
import * as claude from './claude.mjs';
import { notesKey, recallNotes, rememberNotes, stats } from './db.mjs';
import { listProfiles, putProfile } from './profiles.mjs';
import { adminAllowed, adminPage, overview, record } from './telemetry.mjs';
import { translateText } from './translate.mjs';

const PORT = Number(process.env.PORT ?? 4000);
const khutbah = JSON.parse(readFileSync(new URL('./data/demo-khutbah.json', import.meta.url)));
const khutbahs = new Map([[khutbah.id, khutbah]]);
const LANGUAGES = ['en', 'hi', 'ur', 'ur-Latn', 'bn', 'ml', 'ta'];

// One demo live session that loops the sample khutbah.
const sessions = new Map([
  ['DEMO01', { code: 'DEMO01', mosque: khutbah.mosque, title: khutbah.title, languages: LANGUAGES }],
]);

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
}

/** Reads a JSON request body (up to 1 MB). */
function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

// POST /api/translate {text, lang, languageName, from?, context?}
// Translation memory first (instant, free), then the model; 503 when neither can answer.
async function translateRoute(req, res) {
  const b = await body(req);
  const text = str(b.text, 2000).trim();
  const lang = str(b.lang, 16);
  const languageName = str(b.languageName, 60);
  const from = str(b.from, 30) || 'Arabic';
  if (!text || !lang || !languageName) return json(res, 400, { error: 'text, lang and languageName are needed' });
  const context = Array.isArray(b.context) ? b.context.slice(-4).map((c) => str(c, 600)) : [];
  const out = await translateText({ text, lang, languageName, from, context });
  return out.text ? json(res, 200, out) : json(res, out.status, { error: out.error });
}

// POST /api/notes {lines: [{ar, tr?, verses?}], lang, languageName}
async function notesRoute(req, res) {
  const b = await body(req);
  const lang = str(b.lang, 16);
  const languageName = str(b.languageName, 60);
  const lines = Array.isArray(b.lines) ? b.lines.slice(0, 600) : [];
  if (!lines.length || !lang || !languageName) return json(res, 400, { error: 'lines, lang and languageName are needed' });
  const transcript = lines
    .map((l, i) => `${i + 1}. ${str(l.ar, 1500)}${Array.isArray(l.verses) && l.verses.length ? ` [Qur'an ${l.verses.map((v) => str(v, 12)).join(', ')}]` : ''}${l.tr ? `\n   ${str(l.tr, 1500)}` : ''}`)
    .join('\n');
  const key = notesKey(transcript, lang);
  const memo = recallNotes(key);
  if (memo) return json(res, 200, { ...memo, source: 'memory' });
  if (!claude.available()) return json(res, 503, { error: 'no model: add ANTHROPIC_API_KEY to app/.env' });
  try {
    const out = await claude.notes({ transcript, languageName });
    if (!out) return json(res, 502, { error: 'the model declined' });
    rememberNotes(key, lang, out);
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

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  let m;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS', 'access-control-allow-headers': 'content-type, x-admin-token' });
    return res.end();
  }
  // Diagnostics from apps (sent as text/plain or JSON; navigator.sendBeacon can't set headers).
  if (path === '/api/telemetry' && req.method === 'POST') {
    try {
      return json(res, 202, { kept: record(await body(req)) });
    } catch {
      return json(res, 400, { error: 'bad batch' });
    }
  }
  // The private dashboard: only with ADMIN_TOKEN (app/.env), via ?token= once, then a cookie.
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
  try {
    if (path === '/api/capabilities') return json(res, 200, { translate: claude.available(), notes: claude.available(), model: claude.status(), memory: stats() });
    if (path === '/api/translate' && req.method === 'POST') return await translateRoute(req, res);
    if (path === '/api/notes' && req.method === 'POST') return await notesRoute(req, res);
    // Mosque live sessions (broadcast.mjs). Starting one and the history need ADMIN_TOKEN when it is set.
    // A plain yes/no (200 either way): asking whether you are signed in is not an error.
    if (path === '/api/admin/check') return json(res, 200, { ok: adminOk(req), open: !process.env.ADMIN_TOKEN });
    if (path === '/api/live-sessions' && req.method === 'POST') {
      if (!adminOk(req)) return json(res, 401, { error: 'wrong admin token' });
      const out = createSession(await body(req));
      return out.error ? json(res, out.status, { error: out.error }) : json(res, 201, out);
    }
    if (path === '/api/live-sessions') return json(res, 200, activeSessions());
    // Masjid timings for the directory (profiles.mjs): everyone reads, the masjid writes.
    if (path === '/api/masjid-profiles') return json(res, 200, listProfiles());
    if ((m = path.match(/^\/api\/masjid-profiles\/([\w-]+)$/)) && req.method === 'PUT') {
      if (!adminOk(req)) return json(res, 401, { error: 'wrong admin token' });
      const out = putProfile(m[1], await body(req));
      return out.error ? json(res, out.status, { error: out.error }) : json(res, 200, out.profile);
    }
    if (path === '/api/live-sessions/history') return adminOk(req) ? json(res, 200, sessionHistory()) : json(res, 401, { error: 'wrong admin token' });
  } catch {
    return json(res, 400, { error: 'bad request' });
  }
  if (path === '/api/khutbahs') return json(res, 200, [...khutbahs.values()].map(listItem));
  if ((m = path.match(/^\/api\/khutbahs\/([\w-]+)$/))) {
    const k = khutbahs.get(m[1]);
    if (!k) return json(res, 404, { error: 'not found' });
    return json(res, 200, { ...listItem(k), ...k, audioUrl: `/audio/${k.id}.wav` });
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
  if ((m = path.match(/^\/api\/live\/(\w+)$/))) {
    const code = m[1].toUpperCase();
    const s = sessions.get(code) ?? activeSessions().find((x) => x.code === code) ?? (hasSession(code) ? { code, ended: true } : null);
    return s ? json(res, 200, s) : json(res, 404, { error: 'No live khutbah with that code' });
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

const wss = new WebSocketServer({ server });
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x');
  // The imam's console: /broadcast/CODE?key=KEY
  const bc = url.pathname.match(/^\/broadcast\/(\w+)$/)?.[1]?.toUpperCase();
  if (bc) {
    if (!joinConsole(ws, bc, url.searchParams.get('key'))) ws.close(4403, 'wrong code or key');
    return;
  }
  const code = url.pathname.match(/^\/live\/(\w+)/)?.[1]?.toUpperCase();
  if (code && code !== 'DEMO01' && hasSession(code)) {
    joinListener(ws, code);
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
  console.log(`Demo server on http://localhost:${PORT}`);
  console.log(`TV caption screen + QR: http://localhost:${PORT}/tv/DEMO01`);
});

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
