// Anonymous diagnostics from the app, and the private dashboard that shows them.
//
// What arrives (see app/src/lib/telemetry.ts): errors with their stack and
// screen, listening-session quality (duration, words, reconnects, speech
// errors, latencies, verses detected, how sentences were translated, how the
// session ended), screens opened, and device/browser/app version. An install
// is a random id made on the device; there are no names, emails or accounts,
// and the IP address is not stored. Never audio. Khutbah text only arrives
// when the listener has turned on "Help improve accuracy" in Settings.
//
// POST /api/telemetry   batch of events (no auth: it is how apps report)
// GET  /admin           dashboard, needs ADMIN_TOKEN (app/.env); off when unset
// GET  /admin/data.json the same numbers as JSON
import { timingSafeEqual } from 'node:crypto';
import { db } from './db.mjs';

const RETENTION_DAYS = Number(process.env.TELEMETRY_RETENTION_DAYS ?? 90);

db.exec(`
  create table if not exists events (
    id integer primary key autoincrement,
    ts integer not null,          -- when it happened on the device (ms)
    received integer not null,    -- when the server got it (ms)
    install text not null, session text not null,
    name text not null, route text, platform text, version text,
    props text, ctx text
  );
  create index if not exists events_ts on events (ts);
  create index if not exists events_name on events (name, ts);
  create index if not exists events_session on events (session, ts);
`);
db.prepare('delete from events where received < ?').run(Date.now() - RETENTION_DAYS * 86400e3);

const insert = db.prepare('insert into events (ts, received, install, session, name, route, platform, version, props, ctx) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
const NAME = /^[a-z][a-z0-9_.:-]{0,63}$/;
const ID = /^[A-Za-z0-9_-]{6,64}$/;
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);

// A device that floods the endpoint is slowed down (per install, per minute).
const buckets = new Map();
function allowed(install, n) {
  const now = Date.now();
  const b = buckets.get(install) ?? { start: now, count: 0 };
  if (now - b.start > 60_000) Object.assign(b, { start: now, count: 0 });
  b.count += n;
  buckets.set(install, b);
  if (buckets.size > 50_000) buckets.clear();
  return b.count <= 600;
}

/** Stores a batch: {install, session, ctx, events: [{t, name, route?, props?}]}. Returns how many were kept. */
export function record(batch) {
  const install = clip(batch?.install, 64);
  const session = clip(batch?.session, 64);
  const events = Array.isArray(batch?.events) ? batch.events.slice(0, 200) : [];
  if (!install || !session || !ID.test(install) || !ID.test(session) || !events.length) return 0;
  if (!allowed(install, events.length)) return 0;
  const ctx = batch.ctx && typeof batch.ctx === 'object' ? batch.ctx : {};
  const ctxJson = JSON.stringify(ctx).slice(0, 2000);
  const now = Date.now();
  let kept = 0;
  db.exec('begin');
  try {
    for (const e of events) {
      if (!e || !NAME.test(e.name ?? '')) continue;
      const ts = Number.isFinite(e.t) && Math.abs(e.t - now) < 7 * 86400e3 ? Math.round(e.t) : now;
      const props = e.props && typeof e.props === 'object' ? JSON.stringify(e.props).slice(0, e.name === 'listen.text' ? 60_000 : 8000) : null;
      insert.run(ts, now, install, session, e.name, clip(e.route, 200), clip(ctx.platform, 20), clip(ctx.version, 20), props, ctxJson);
      kept++;
    }
    db.exec('commit');
  } catch (err) {
    db.exec('rollback');
    throw err;
  }
  return kept;
}

// ---- the dashboard ------------------------------------------------------------

export function adminAllowed(req, url) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  const given = url.searchParams.get('token') ?? (req.headers.cookie ?? '').match(/(?:^|;\s*)admin=([^;]+)/)?.[1] ?? '';
  const a = Buffer.from(decodeURIComponent(given));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const all = (sql, ...p) => db.prepare(sql).all(...p);
const parse = (s) => {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
};

/** The numbers behind the dashboard. */
export function overview() {
  const now = Date.now();
  const day = now - 86400e3;
  // One row per device: its current screen, and whether it is listening right now.
  const live = all(
    `select install, platform, version, max(ts) as last, count(*) as n,
            (select route from events r where r.install = e.install order by ts desc limit 1) as route,
            (select sum(name = 'listen.start') - sum(name = 'listen.end') from events s
              where s.session = (select session from events q where q.install = e.install order by ts desc limit 1)) as listening
     from events e where ts > ? group by install order by last desc limit 50`,
    now - 120_000,
  );
  const totals = all(
    `select count(distinct install) as installs, count(distinct session) as sessions,
            sum(name = 'listen.start') as listens, sum(name = 'error') as errors, count(*) as events
     from events where ts > ?`,
    day,
  )[0];
  const byName = all('select name, count(*) as n from events where ts > ? group by name order by n desc limit 40', day);
  const platforms = all('select platform, count(distinct install) as installs from events where ts > ? group by platform order by installs desc', day);
  const errors = all(
    `select json_extract(props, '$.message') as message, json_extract(props, '$.source') as source,
            count(*) as n, count(distinct install) as installs, max(ts) as last,
            group_concat(distinct platform) as platforms,
            (select props from events x where x.name = 'error' and json_extract(x.props, '$.message') = json_extract(e.props, '$.message') order by ts desc limit 1) as sample,
            (select route from events x where x.name = 'error' and json_extract(x.props, '$.message') = json_extract(e.props, '$.message') order by ts desc limit 1) as route
     from events e where name = 'error' and ts > ? group by message, source order by n desc limit 30`,
    now - 7 * 86400e3,
  ).map((r) => ({ ...r, stack: parse(r.sample).stack ?? '', sample: undefined }));
  const listens = all(`select ts, install, platform, version, props from events where name = 'listen.end' order by ts desc limit 40`).map((r) => ({ ...r, ...parse(r.props), props: undefined }));
  const recent = all('select ts, name, route, platform, install, props from events order by id desc limit 120');
  const quality = (() => {
    const xs = listens.filter((l) => l.durationMs > 30_000);
    const avg = (k) => (xs.length ? xs.reduce((n, l) => n + (Number(l[k]) || 0), 0) / xs.length : null);
    return { sessions: xs.length, avgMinutes: avg('durationMs') && avg('durationMs') / 60000, avgWordsPerMin: avg('wordsPerMin'), avgReconnects: avg('reconnects'), avgFirstWordMs: avg('firstWordMs'), avgTranslateMs: avg('avgTranslateMs') };
  })();
  return { now, live, totals, byName, platforms, errors, listens, recent, quality };
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ago = (ts, now) => {
  const s = Math.round((now - ts) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`;
};
const num = (v, d = 0) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '–' : Number(v).toFixed(d));

/** The private dashboard page (auto-refreshes every 5 s). Everything from devices is escaped. */
export function adminPage() {
  const o = overview();
  const row = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  const table = (head, rows, empty) => (rows.length ? `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<p class="muted">${empty}</p>`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="5"><title>Khutbah · diagnostics</title>
<style>
:root{--bg:#f5efe3;--card:#fffcf5;--text:#1c2a22;--muted:#5c6a5e;--line:#e3d8c0;--accent:#1e5a43;--bad:#b4442c;--ok:#2f7a4f}
@media (prefers-color-scheme:dark){:root{--bg:#0d1813;--card:#14231c;--text:#f2eada;--muted:#aeb9a9;--line:#24382d;--accent:#7dbe9b;--bad:#e9785e;--ok:#7cc59a}}
body{margin:0;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,sans-serif}
main{max-width:1200px;margin:0 auto;padding:16px}
h1{font-size:20px;margin:4px 0 12px}h2{font-size:15px;margin:22px 0 8px;color:var(--accent)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.card b{display:block;font-size:22px}.muted{color:var(--muted)}.bad{color:var(--bad)}.ok{color:var(--ok)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:13px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600}
.scroll{overflow-x:auto}pre{white-space:pre-wrap;margin:4px 0 0;font-size:11px;color:var(--muted);max-height:120px;overflow:auto}
code{font-size:12px}
</style></head><body><main>
<h1>Khutbah · diagnostics <span class="muted" style="font-size:13px">updated ${new Date(o.now).toISOString().slice(11, 19)} UTC · refreshes every 5 s</span></h1>
<div class="cards">
<div class="card"><span class="muted">Using it now</span><b>${o.live.length}</b></div>
<div class="card"><span class="muted">Listening now</span><b>${o.live.filter((l) => l.listening > 0).length}</b></div>
<div class="card"><span class="muted">Devices (24 h)</span><b>${num(o.totals.installs)}</b></div>
<div class="card"><span class="muted">Khutbahs listened (24 h)</span><b>${num(o.totals.listens)}</b></div>
<div class="card"><span class="muted">Errors (24 h)</span><b class="${o.totals.errors ? 'bad' : 'ok'}">${num(o.totals.errors)}</b></div>
<div class="card"><span class="muted">Avg words/min heard</span><b>${num(o.quality.avgWordsPerMin)}</b></div>
<div class="card"><span class="muted">Avg reconnects</span><b>${num(o.quality.avgReconnects, 1)}</b></div>
<div class="card"><span class="muted">Avg first words</span><b>${o.quality.avgFirstWordMs === null ? '–' : num(o.quality.avgFirstWordMs / 1000, 1) + ' s'}</b></div>
</div>
<h2>Live now (last 2 minutes)</h2><div class="scroll">${table(['Device', 'Platform', 'Screen', 'Listening', 'Events', 'Last'], o.live.map((l) => row([`<code>${esc(l.install.slice(0, 8))}</code>`, esc(l.platform), esc(l.route), l.listening > 0 ? '<b class="ok">yes</b>' : '', esc(l.n), ago(l.last, o.now)])), 'Nobody right now.')}</div>
<h2>Errors (7 days)</h2><div class="scroll">${table(['Error', 'Where', 'Times', 'Devices', 'Platforms', 'Last'], o.errors.map((e) => row([`<b>${esc(e.message)}</b><pre>${esc(String(e.stack).slice(0, 1500))}</pre>`, `${esc(e.source)}<br><span class="muted">${esc(e.route)}</span>`, esc(e.n), esc(e.installs), esc(e.platforms), ago(e.last, o.now)])), 'No errors.')}</div>
<h2>Listening sessions (latest 40)</h2><div class="scroll">${table(['When', 'Device', 'Mode', 'Minutes', 'Words', 'Words/min', 'First words', 'Translation time', 'Reconnects', 'Speech errors', 'Verses', 'Formulas', 'Model', 'Arabic only', 'Ended'], o.listens.map((l) => row([ago(l.ts, o.now), `<code>${esc(String(l.install).slice(0, 8))}</code> ${esc(l.platform)}`, `${esc(l.source)} ${esc(l.speaker)}→${esc(l.lang)} ${esc(l.engine ?? '')}`, num((l.durationMs ?? 0) / 60000, 1), num(l.words), num(l.wordsPerMin), l.firstWordMs ? `${num(l.firstWordMs / 1000, 1)} s` : '–', l.avgTranslateMs ? `${num(l.avgTranslateMs / 1000, 1)} s` : '–', num(l.reconnects), esc(Object.entries(l.speechErrors ?? {}).map(([k, v]) => `${k}×${v}`).join(' ')), esc((l.verses ?? []).join(' ')), num(l.phrasebook), num(l.modelTranslated), num(l.arabicOnly), esc(l.endedBy)])), 'No sessions yet.')}</div>
<h2>Events (24 h)</h2><div class="scroll">${table(['Event', 'Count'], o.byName.map((b) => row([esc(b.name), esc(b.n)])), 'None.')}</div>
<h2>Devices (24 h)</h2><div class="scroll">${table(['Platform', 'Devices'], o.platforms.map((p) => row([esc(p.platform), esc(p.installs)])), 'None.')}</div>
<h2>Latest events</h2><div class="scroll">${table(['When', 'Event', 'Screen', 'Device', 'Details'], o.recent.map((e) => row([ago(e.ts, o.now), esc(e.name), esc(e.route), `<code>${esc(e.install.slice(0, 8))}</code> ${esc(e.platform)}`, `<code>${esc(String(e.props ?? '').slice(0, 300))}</code>`])), 'None.')}</div>
<p class="muted">Anonymous: random device ids, no names, emails, IP addresses or audio. Kept ${RETENTION_DAYS} days. JSON: <code>/admin/data.json</code></p>
</main></body></html>`;
}
