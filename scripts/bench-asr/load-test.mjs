// Load test for a live broadcast: one console and N listener phones (plain WebSockets, as the app's
// own). The console sends real khutbah sentences at a fast speaking pace; every listener must get
// every sentence and its translations. Reports delivery, delay and dropped connections.
//   ADMIN_TOKEN=... node load-test.mjs [server=https://khutbah-server-production.up.railway.app] [listeners=200] [sentences=20] [every=3000]
// Needs ADMIN_TOKEN (the server operator's). Creates a broadcast named "Load test", ends it at the end.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { HERE, OUT } from './files.mjs';

const WebSocket = createRequire(join(HERE, '..', '..', 'app', 'server', 'package.json'))('ws');
const SERVER = (process.argv[2] ?? 'https://khutbah-server-production.up.railway.app').replace(/\/$/, '');
const N = Number(process.argv[3] ?? 200);
const SENTENCES = Number(process.argv[4] ?? 20);
const EVERY = Number(process.argv[5] ?? 3000);
const TOKEN = process.env.ADMIN_TOKEN;
if (!TOKEN) throw new Error('ADMIN_TOKEN is not set');
const LANGS = ['en', 'ur', 'hi', 'ur-Latn'];
const WS = SERVER.replace(/^http/, 'ws');

// Real sentences: Whisper's transcript of the juma recording, ~15 words each.
const segs = JSON.parse(readFileSync(join(OUT, 'whisper.juma.json'), 'utf8')).segments;
const lines = [];
let cur = [];
for (const s of segs) {
  cur.push(s.text.trim());
  if (cur.join(' ').split(/\s+/).length >= 13) (lines.push(cur.join(' ')), (cur = []));
}
const toSend = lines.slice(0, SENTENCES);

const r = await fetch(`${SERVER}/api/live-sessions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-admin-token': TOKEN },
  body: JSON.stringify({ mosque: 'Load test', title: 'Load test (automatic, ended at once)', languages: LANGS }),
});
if (!r.ok) throw new Error(`create: ${r.status} ${await r.text()}`);
const { code, key } = await r.json();
console.log(`broadcast ${code}; opening ${N} listeners…`);

const sentAt = new Map(); // ar -> ms
const listeners = [];
let dropped = 0;
let connectFailed = 0;
const t0 = Date.now();
await Promise.all(
  Array.from({ length: N }, (_, i) =>
    new Promise((resolve) => {
      setTimeout(() => {
        const L = { got: new Map(), tr: new Map(), idToAr: new Map(), open: false };
        const ws = new WebSocket(`${WS}/live/${code}`);
        L.ws = ws;
        ws.on('open', () => ((L.open = true), resolve()));
        ws.on('error', () => (L.open || connectFailed++, resolve()));
        ws.on('close', () => L.open && !L.closing && dropped++);
        ws.on('message', (data) => {
          const now = Date.now();
          let m;
          try {
            m = JSON.parse(String(data));
          } catch {
            return;
          }
          if (m.type === 'final' && m.segment) {
            L.got.set(m.segment.ar, now);
            L.idToAr.set(m.segment.id, m.segment.ar);
            if (m.segment.tr && LANGS.every((l) => m.segment.tr[l])) L.tr.set(m.segment.ar, now);
          } else if (m.type === 'tr' && m.done) {
            const ar = L.idToAr.get(m.id);
            if (ar && !L.tr.has(ar)) L.tr.set(ar, now);
          }
        });
        listeners.push(L);
      }, i * 15);
    }),
  ),
);
const open = listeners.filter((l) => l.open).length;
console.log(`${open} of ${N} listeners connected in ${((Date.now() - t0) / 1000).toFixed(1)} s (${connectFailed} failed)`);

const consoleWs = new WebSocket(`${WS}/broadcast/${code}?key=${encodeURIComponent(key)}`);
const acked = new Set();
await new Promise((res, rej) => (consoleWs.on('open', res), consoleWs.on('error', rej)));
consoleWs.on('message', (d) => {
  try {
    const m = JSON.parse(String(d));
    if (m.type === 'ack') acked.add(m.cid);
  } catch {}
});
for (const [i, ar] of toSend.entries()) {
  sentAt.set(ar, Date.now());
  consoleWs.send(JSON.stringify({ type: 'final', cid: `load-${i}`, ar }));
  await new Promise((res) => setTimeout(res, EVERY));
}
// Translations of the last sentences.
await new Promise((res) => setTimeout(res, 20_000));

const pct = (xs, p) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : NaN);
const s = (ms) => (ms / 1000).toFixed(1) + ' s';
const arrive = [];
const translated = [];
let missing = 0;
let missingTr = 0;
for (const L of listeners.filter((l) => l.open))
  for (const ar of toSend) {
    const g = L.got.get(ar);
    if (g === undefined) missing++;
    else arrive.push(g - sentAt.get(ar));
    const t = L.tr.get(ar);
    if (t === undefined) missingTr++;
    else translated.push(t - sentAt.get(ar));
  }
const total = open * toSend.length;
const result = {
  server: SERVER, listeners: N, connected: open, sentences: toSend.length, everyMs: EVERY,
  acked: acked.size,
  arabic: { delivered: `${total - missing}/${total}`, p50: s(pct(arrive, 0.5)), p95: s(pct(arrive, 0.95)), max: s(Math.max(...arrive)) },
  translation4langs: { delivered: `${total - missingTr}/${total}`, p50: s(pct(translated, 0.5)), p95: s(pct(translated, 0.95)), max: s(Math.max(...translated)) },
  droppedConnections: dropped,
};
console.log(JSON.stringify(result, null, 1));

consoleWs.send(JSON.stringify({ type: 'end' }));
await new Promise((res) => setTimeout(res, 2000));
for (const L of listeners) ((L.closing = true), L.ws.close());
consoleWs.close();
const fs = await import('node:fs');
fs.writeFileSync(join(OUT, `load-test.${N}.json`), JSON.stringify(result, null, 1));
setTimeout(() => process.exit(0), 500);
