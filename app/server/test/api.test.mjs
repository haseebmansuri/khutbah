// API tests: run the real server (child process) on a random port against PGlite, and check
// sign-in, roles, the directory and its review queue, mosque broadcasts, search, restarts,
// backups, validation and CORS. No network, no paid services.
//   cd app/server && npm test
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect as netConnect, createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

import { connect, migrateDown, migrateUp, migrationStatus } from '../pg.mjs';

const SERVER = fileURLToPath(new URL('../index.mjs', import.meta.url));
const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const ADMIN_TOKEN = 'test-admin-token-0123456789';
const SUPER = 'boss@example.org';

const children = new Set();
// Whatever happens in a test, no server is left running.
process.on('exit', () => children.forEach((c) => c.kill('SIGKILL')));
after(() => children.forEach((c) => c.kill('SIGKILL')));

/** Starts the server; resolves with {url, ws, stop(), kill()} once it listens. */
function start(env = {}) {
  return new Promise((resolve, reject) => {
    const child = fork(SERVER, [], {
      env: {
        PATH: process.env.PATH,
        SYSTEMROOT: process.env.SYSTEMROOT,
        PORT: '0',
        PGLITE_DIR: 'memory://',
        ADMIN_TOKEN,
        AUTH_DEV_ECHO: '1',
        SUPER_ADMINS: SUPER,
        BACKUPS: 'off',
        LOG: 'off',
        ANTHROPIC_API_KEY: '',
        LOCAL_LLM_URL: '',
        LOCAL_ASR_URL: '',
        ASR_PROVIDER: '',
        SONIOX_API_KEY: '',
        SPEECHMATICS_API_KEY: '',
        DEEPGRAM_API_KEY: '',
        // Settings this computer's app/.env may hold (hosting, email) must not reach the tests.
        CORS_ORIGINS: '',
        DATABASE_URL: '',
        AUTH_DELIVERY: '',
        BREVO_API_KEY: '',
        SMTP_URL: '',
        SMTP_HOST: '',
        MAIL_FROM: '',
        FREE_TRANSLATE: '0', // the tests never call the free public translator
        KHUTBAH_DB: ':memory:',
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    children.add(child);
    child.once('exit', () => children.delete(child));
    let out = '';
    const timer = setTimeout(() => reject(new Error(`server did not start:\n${out}`)), 30_000);
    const onData = (d) => {
      out += d;
      const m = out.match(/Demo server on http:\/\/localhost:(\d+)/);
      if (m) {
        clearTimeout(timer);
        const url = `http://localhost:${m[1]}`;
        resolve({
          url,
          ws: url.replace('http', 'ws'),
          log: () => out,
          stop: () => new Promise((r) => (child.once('exit', r), child.send('shutdown'))),
          kill: () => new Promise((r) => (child.once('exit', r), child.kill('SIGKILL'))),
        });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      if (!out.includes('Demo server on')) reject(new Error(`server exited (${code}):\n${out}`));
    });
  });
}

function api(base) {
  return async (method, path, { token, admin, body, headers = {}, raw } = {}) => {
    const r = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(admin ? { 'x-admin-token': ADMIN_TOKEN } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const text = await r.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { status: r.status, body: json, headers: r.headers };
  };
}

async function signIn(call, identifier) {
  const s = await call('POST', '/api/auth/start', { body: { identifier } });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const v = await call('POST', '/api/auth/verify', { body: { identifier, code: s.body.devCode } });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return v.body.token;
}

function socket(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    const waiters = [];
    const add = (m) => {
      messages.push(m);
      for (const w of [...waiters]) if (w.pred(m)) (waiters.splice(waiters.indexOf(w), 1), w.resolve(m));
    };
    ws.on('message', (d) => add(JSON.parse(String(d))));
    ws.on('open', () =>
      resolve({
        ws,
        messages,
        send: (m) => ws.send(JSON.stringify(m)),
        next: (pred, ms = 5000) =>
          new Promise((res, rej) => {
            const hit = messages.find(pred);
            if (hit) return res(hit);
            const w = { pred, resolve: res };
            waiters.push(w);
            setTimeout(() => rej(new Error('no matching message')), ms);
          }),
        close: () => ws.close(),
      }),
    );
    ws.on('unexpected-response', (_, r) => reject(new Error(`ws ${r.statusCode}`)));
    ws.on('error', reject);
    ws.on('close', (code) => add({ type: '__closed', code }));
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ALL_MIGRATIONS = ['001_init', '002_signin_ip_hold'];
const OSM_A = 'osm-w323895529'; // Ahmed Shah Mosque (Ahmedabad), from the OSM layer
const OSM_B = 'osm-w605637928';

describe('the masjid seed', () => {
  test('the server copy matches the app copy (hosts build the server from app/server alone)', () => {
    const server = readFileSync(new URL('../data/masjids-gujarat.json', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../../src/data/masjids-gujarat.json', import.meta.url), 'utf8');
    assert.equal(server, app, 'copy app/src/data/masjids-gujarat.json to app/server/data/');
  });
});

describe('migrations', () => {
  test('run up, down and up again on an empty database', async () => {
    const db = await connect({ url: '', dir: 'memory://' });
    assert.deepEqual(await migrateUp(db), ALL_MIGRATIONS);
    assert.deepEqual(await migrateUp(db), [], 'nothing to apply twice');
    assert.deepEqual(await migrateDown(db, ALL_MIGRATIONS.length), [...ALL_MIGRATIONS].reverse());
    assert.equal((await db.query(`select count(*)::int as n from information_schema.tables where table_name = 'masjids'`))[0].n, 0);
    assert.deepEqual(await migrateUp(db), ALL_MIGRATIONS);
    assert.ok((await migrationStatus(db)).every((m) => m.applied));
    await db.close();
  });
});

describe('the API', () => {
  let srv;
  let call;
  before(async () => {
    srv = await start();
    call = api(srv.url);
  });
  after(() => srv?.stop());

  test('health, capabilities and the directory seed', async () => {
    const h = await call('GET', '/healthz');
    assert.equal(h.status, 200);
    assert.equal(h.body.db, 'pglite');
    assert.deepEqual(h.body.migrations, ALL_MIGRATIONS);
    const caps = await call('GET', '/api/capabilities');
    assert.equal(caps.body.signIn, true);
    assert.equal(caps.body.translate, false);
    const all = await call('GET', '/api/masjids');
    assert.ok(all.body.length >= 30, `seeded masjids: ${all.body.length}`);
    assert.ok(all.body.every((m) => m.source === 'osm' && m.status === 'listed'));
    const surat = await call('GET', '/api/masjids?city=Surat');
    assert.ok(surat.body.length > 0 && surat.body.every((m) => m.city === 'Surat'));
    const one = await call('GET', `/api/masjids/${OSM_A}`);
    assert.equal(one.body.name, 'Ahmed Shah Mosque');
    assert.equal((await call('GET', '/api/masjids/nope')).status, 404);
  });

  test('validation: bad JSON, too large, unknown route, wrong method', async () => {
    assert.equal((await call('POST', '/api/auth/start', { raw: '{not json' })).status, 400);
    assert.equal((await call('POST', '/api/auth/start', { raw: JSON.stringify({ identifier: 'x'.repeat(5000) }) })).status, 413);
    assert.equal((await call('GET', '/api/nothing-here')).status, 404);
    assert.equal((await call('DELETE', '/api/masjids')).status, 405);
    assert.equal((await call('POST', '/api/auth/start', { body: { identifier: 'not an email' } })).status, 400);
    assert.equal((await call('POST', '/api/auth/verify', { body: { identifier: 'a@b.co', code: '12' } })).status, 400);
  });

  test('sign-in by code: wrong codes, lock-out, phone numbers, sign-out', async () => {
    const id = 'imam.one@example.org';
    const s = await call('POST', '/api/auth/start', { body: { identifier: 'Imam.One@Example.org' } });
    assert.equal(s.body.kind, 'email');
    assert.match(s.body.devCode, /^\d{6}$/);
    const wrong = s.body.devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/verify', { body: { identifier: id, code: wrong } })).status, 400);
    const locked = await call('POST', '/api/auth/verify', { body: { identifier: id, code: s.body.devCode } });
    assert.equal(locked.status, 429, 'locked after 5 wrong codes, even with the right one');
    const token = await signIn(call, id);
    const me = await call('GET', '/api/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, id);
    assert.equal(me.body.user.role, 'member');
    assert.deepEqual(me.body.masjids, []);
    const reused = await call('POST', '/api/auth/verify', { body: { identifier: id, code: s.body.devCode } });
    assert.notEqual(reused.status, 200, 'a code works once');
    await call('POST', '/api/auth/sign-out', { token });
    assert.equal((await call('GET', '/api/me', { token })).status, 401);

    const phone = await call('POST', '/api/auth/start', { body: { identifier: '98765 43210' } });
    assert.equal(phone.body.kind, 'phone');
    const v = await call('POST', '/api/auth/verify', { body: { identifier: '+919876543210', code: phone.body.devCode } });
    assert.equal(v.status, 200);
    assert.equal(v.body.user.phone, '+919876543210');
  });

  test('at most 5 codes an hour for one address', async () => {
    const id = 'flood@example.org';
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/start', { body: { identifier: id } })).status, 200);
    assert.equal((await call('POST', '/api/auth/start', { body: { identifier: id } })).status, 429);
  });

  test('anonymous and plain accounts cannot manage masjids', async () => {
    const token = await signIn(call, 'nobody@example.org');
    assert.equal((await call('POST', '/api/live-sessions', { body: { mosque: 'X', masjidId: OSM_A, languages: ['en'] } })).status, 401);
    assert.equal((await call('POST', '/api/live-sessions', { token, body: { mosque: 'X', masjidId: OSM_A, languages: ['en'] } })).status, 403);
    assert.equal((await call('POST', '/api/live-sessions', { token, body: { mosque: 'X', languages: ['en'] } })).status, 403, 'no masjid: super-admins only');
    assert.equal((await call('PUT', `/api/masjid-profiles/${OSM_A}`, { token, body: { name: 'X' } })).status, 403);
    assert.equal((await call('GET', '/api/admin/verifications', { token })).status, 403);
    assert.equal((await call('GET', `/api/masjids/${OSM_A}/members`, { token })).status, 403);
    assert.deepEqual((await call('GET', '/api/live-sessions/history', { token })).body, []);
    assert.equal((await call('GET', '/api/live-sessions/history')).status, 401);
    assert.equal((await call('GET', '/api/admin/check')).body.ok, false);
    assert.equal((await call('GET', '/api/admin/check', { admin: true })).body.ok, true, 'ADMIN_TOKEN still works');
  });

  test('claim a masjid, approval, then timings, committee and broadcasts', async () => {
    const boss = await signIn(call, SUPER);
    assert.equal((await call('GET', '/api/me', { token: boss })).body.user.role, 'super_admin');
    const imam = await signIn(call, 'committee@example.org');

    assert.deepEqual((await call('POST', `/api/masjids/${OSM_A}/claim`, { token: imam, body: { note: 'I am the mutawalli' } })).body, { status: 'pending' });
    assert.equal((await call('PUT', `/api/masjid-profiles/${OSM_A}`, { token: imam, body: { name: 'X' } })).status, 403, 'not before approval');
    const queue = await call('GET', '/api/admin/verifications', { token: boss });
    const req = queue.body.find((v) => v.entityId === OSM_A && v.kind === 'masjid_claim');
    assert.ok(req, 'the claim is in the queue');
    assert.equal(req.email, 'committee@example.org');
    assert.equal((await call('POST', `/api/admin/verifications/${req.id}`, { token: boss, body: { decision: 'maybe' } })).status, 400);
    assert.equal((await call('POST', `/api/admin/verifications/${req.id}`, { token: boss, body: { decision: 'approve' } })).body.status, 'approved');
    assert.equal((await call('POST', `/api/admin/verifications/${req.id}`, { token: boss, body: { decision: 'reject' } })).status, 409, 'decided once');

    const me = await call('GET', '/api/me', { token: imam });
    assert.deepEqual(me.body.masjids.map((m) => [m.id, m.role, m.status]), [[OSM_A, 'admin', 'active']]);

    const put = await call('PUT', `/api/masjid-profiles/${OSM_A}`, {
      token: imam,
      body: { name: 'Ahmed Shah Mosque', jumuah: ['13:30', '25:00', 'x'], jamaat: { fajr: '05:45', isha: 'late' }, languages: ['en', 'hi', 'xx'], facilities: ['Parking'] },
    });
    assert.equal(put.status, 200);
    assert.deepEqual(put.body.jumuah, ['13:30'], 'bad times dropped');
    assert.equal(put.body.jamaat.isha, '');
    assert.deepEqual(put.body.languages, ['en', 'hi']);
    assert.equal((await call('GET', '/api/masjid-profiles')).body[OSM_A].jamaat.fajr, '05:45');
    assert.equal((await call('PUT', `/api/masjid-profiles/${OSM_B}`, { token: imam, body: { name: 'Other' } })).status, 403, 'only their own masjid');

    // The committee: add a member, who can then broadcast; the only admin can't remove themself.
    assert.equal((await call('POST', `/api/masjids/${OSM_A}/members`, { token: imam, body: { identifier: 'helper@example.org', role: 'member' } })).status, 200);
    const members = await call('GET', `/api/masjids/${OSM_A}/members`, { token: imam });
    assert.deepEqual(members.body.map((m) => m.email).sort(), ['committee@example.org', 'helper@example.org']);
    const helper = await signIn(call, 'helper@example.org');
    assert.equal((await call('POST', `/api/masjids/${OSM_A}/members`, { token: helper, body: { identifier: 'x@example.org' } })).status, 403, 'members cannot add members');
    const imamId = members.body.find((m) => m.email === 'committee@example.org').id;
    assert.equal((await call('DELETE', `/api/masjids/${OSM_A}/members/${imamId}`, { token: imam })).status, 409);

    const live = await call('POST', '/api/live-sessions', { token: helper, body: { mosque: 'Ahmed Shah Mosque', masjidId: OSM_A, languages: ['en'] } });
    assert.equal(live.status, 201);
    assert.match(live.body.code, /^[A-Z2-9]{6}$/);
    assert.ok(live.body.key.length >= 20);
    const hist = await call('GET', '/api/live-sessions/history', { token: imam });
    assert.ok(hist.body.some((h) => h.code === live.body.code && h.live));
    const other = await signIn(call, 'other@example.org');
    assert.deepEqual((await call('GET', '/api/live-sessions/history', { token: other })).body, [], 'others see none');

    // A second broadcast for the same masjid ends the first (one live khutbah per masjid).
    const second = await call('POST', '/api/live-sessions', { token: imam, body: { mosque: 'Ahmed Shah Mosque', masjidId: OSM_A, languages: ['en'] } });
    const active = (await call('GET', '/api/live-sessions')).body.filter((s) => s.masjidId === OSM_A);
    assert.deepEqual(active.map((s) => s.code), [second.body.code]);
  });

  test('a new masjid is listed only after approval', async () => {
    const boss = await signIn(call, SUPER);
    const t = await signIn(call, 'newmasjid@example.org');
    assert.equal((await call('POST', '/api/masjids', { token: t, body: { name: 'Masjid-e-Noor', city: 'Surat' } })).status, 400, 'location needed');
    const sub = await call('POST', '/api/masjids', { token: t, body: { name: 'Masjid-e-Noor', city: 'Surat', address: 'Rander Road', lat: 21.2, lng: 72.8 } });
    assert.equal(sub.status, 201);
    assert.ok(!(await call('GET', '/api/masjids?q=Noor')).body.length, 'not listed while pending');
    assert.equal((await call('POST', '/api/live-sessions', { token: t, body: { mosque: 'Masjid-e-Noor', masjidId: sub.body.id, languages: ['en'] } })).status, 404);
    const req = (await call('GET', '/api/admin/verifications', { token: boss })).body.find((v) => v.entityId === sub.body.id);
    assert.equal(req.kind, 'masjid_submission');
    assert.equal(req.masjidName, 'Masjid-e-Noor');
    await call('POST', `/api/admin/verifications/${req.id}`, { token: boss, body: { decision: 'approve', note: 'checked by phone' } });
    const listed = (await call('GET', '/api/masjids?q=Noor')).body;
    assert.deepEqual(listed.map((m) => [m.name, m.source]), [['Masjid-e-Noor', 'masjid']]);
    assert.deepEqual((await call('GET', '/api/masjids?source=masjid')).body.map((m) => m.id), [sub.body.id]);
    assert.equal((await call('GET', '/api/me', { token: t })).body.masjids[0].status, 'active');
  });

  test('broadcast: console to listener, resends kept once, ended, then searchable', async () => {
    const created = await call('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', title: 'Sabr', languages: ['en'] } });
    assert.equal(created.status, 201);
    const { code, key } = created.body;
    const bad = await socket(`${srv.ws}/broadcast/${code}?key=wrong`);
    await bad.next((m) => m.type === '__closed');
    assert.equal(bad.messages.at(-1).code, 4403);

    const con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    await con.next((m) => m.type === 'welcome');
    const lis = await socket(`${srv.ws}/live/${code}`);
    await lis.next((m) => m.type === 'hello');
    await con.next((m) => m.type === 'viewers' && m.n === 1);

    con.send({ type: 'final', cid: 'c1', ar: 'إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', tr: { en: 'Indeed Allah is with the patient.' } });
    con.send({ type: 'final', cid: 'c1', ar: 'إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', tr: { en: 'Indeed Allah is with the patient.' } });
    con.send({ type: 'final', cid: 'c2', ar: 'والحمد لله رب العالمين', tr: { en: 'All praise is for Allah.' } });
    const f2 = await lis.next((m) => m.type === 'final' && m.segment.ar.startsWith('والحمد'));
    assert.equal(f2.segment.id, 2, 'the resent sentence was taken once');
    con.send({ type: 'end' });
    await lis.next((m) => m.type === 'ended');
    await wait(300);

    const late = await call('GET', `/api/live/${code}`);
    assert.equal(late.body.ended, true);
    // Harakat-insensitive Arabic search, and English (stemmed: "patience" finds "patient").
    const ar = await call('GET', `/api/search?q=${encodeURIComponent('الصابرين')}`);
    assert.deepEqual(ar.body.map((r) => [r.code, r.seq]), [[code, 1]]);
    assert.equal(ar.body[0].title, 'Sabr');
    const en = await call('GET', '/api/search?q=patient');
    assert.ok(en.body.some((r) => r.code === code && r.seq === 1));
    assert.deepEqual((await call('GET', '/api/search?q=x')).body, [], 'too short');
    con.close();
    lis.close();
  });

  test('hostile input over WebSocket and headers does not take the server down', async () => {
    const created = await call('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', title: 'Robust', languages: ['en'] } });
    const { code, key } = created.body;
    const con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    await con.next((m) => m.type === 'welcome');
    // Valid JSON that is not an object.
    for (const raw of ['null', '42', '[]', '"x"']) con.ws.send(raw);
    // A frame over maxPayload, from a listener and from a second console.
    const lis = await socket(`${srv.ws}/live/${code}`);
    lis.ws.send('x'.repeat(100 * 1024));
    await lis.next((m) => m.type === '__closed');
    // An upgrade request whose URL can't be parsed.
    await new Promise((resolve) => {
      const port = Number(new URL(srv.url).port);
      const sock = netConnect(port, 'localhost', () =>
        sock.write(`GET http://[zz/live/X HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`),
      );
      sock.on('data', () => sock.destroy());
      sock.on('error', () => {});
      sock.on('close', resolve);
      setTimeout(() => sock.destroy(), 1500);
    });
    // A non-ASCII admin token of the same length as the real one.
    const odd = await call('POST', '/api/live-sessions', { headers: { 'x-admin-token': 'é'.repeat(ADMIN_TOKEN.length) }, body: { mosque: 'X', title: 'Y' } });
    assert.ok(odd.status >= 400 && odd.status < 500, `status ${odd.status}`);
    await wait(200);
    assert.equal((await call('GET', '/healthz')).status, 200, 'the server is still up');
    con.send({ type: 'final', cid: 'r1', ar: 'الحمد لله' });
    await con.next((m) => m.type === 'ack' && m.cid === 'r1');
    con.close();
  });

  test('a console is told when its broadcast ends; an ended broadcast says so to a console', async () => {
    const { code, key } = (await call('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
    const url = `${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`;
    const a = await socket(url);
    await a.next((m) => m.type === 'welcome');
    const b = await socket(url);
    await b.next((m) => m.type === 'welcome');
    a.send({ type: 'final', cid: 'e1', ar: 'الحمد لله', tr: { en: 'Praise be to Allah' } });
    await a.next((m) => m.type === 'ack' && m.cid === 'e1');
    b.send({ type: 'end' }); // ended from another console (as by a newer broadcast or the 3-hour timer)
    await a.next((m) => m.type === 'ended');
    assert.equal((await a.next((m) => m.type === '__closed')).code, 4410);
    const late = await socket(url);
    await late.next((m) => m.type === 'ended');
    assert.equal((await late.next((m) => m.type === '__closed')).code, 4410);
  });

  test('CORS: any origin in development', async () => {
    const r = await call('GET', '/api/masjids?city=Surat', { headers: { origin: 'https://anywhere.example' } });
    assert.equal(r.headers.get('access-control-allow-origin'), '*');
  });
});

describe('restarts and backups', () => {
  const dir = mkdtempSync(join(tmpdir(), 'khutbah-pg-'));
  const backups = mkdtempSync(join(tmpdir(), 'khutbah-bak-'));
  after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(backups, { recursive: true, force: true });
  });

  test('accounts, timings and a live broadcast survive a restart; the console carries on', async () => {
    let srv = await start({ PGLITE_DIR: dir });
    let call = api(srv.url);
    const boss = await signIn(call, SUPER);
    await call('PUT', `/api/masjid-profiles/${OSM_B}`, { token: boss, body: { name: 'Baba Lului', jumuah: ['13:15'] } });
    const { code, key } = (await call('POST', '/api/live-sessions', { token: boss, body: { mosque: 'Baba Lului', masjidId: OSM_B, languages: ['en'] } })).body;
    let con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    await con.next((m) => m.type === 'welcome');
    con.send({ type: 'final', cid: 'a1', ar: 'بسم الله', tr: { en: 'In the name of Allah' } });
    await con.next((m) => m.type === 'ack' && m.cid === 'a1');
    await wait(200);
    await srv.stop();

    srv = await start({ PGLITE_DIR: dir });
    call = api(srv.url);
    assert.equal((await call('GET', '/api/me', { token: boss })).status, 200, 'still signed in');
    assert.deepEqual((await call('GET', '/api/masjid-profiles')).body[OSM_B].jumuah, ['13:15']);
    assert.ok((await call('GET', '/api/live-sessions')).body.some((s) => s.code === code), 'the broadcast is live again');
    con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    const welcome = await con.next((m) => m.type === 'welcome');
    assert.equal(welcome.lines, 1);
    con.send({ type: 'final', cid: 'a1', ar: 'بسم الله', tr: { en: 'In the name of Allah' } }); // resent from the console's queue
    con.send({ type: 'final', cid: 'a2', ar: 'الحمد لله', tr: { en: 'Praise be to Allah' } });
    const ack = await con.next((m) => m.type === 'ack' && m.cid === 'a2');
    assert.equal(ack.id, 2, 'numbering carries on and the resend was ignored');
    con.send({ type: 'end' });
    await wait(300);
    con.close();
    await srv.stop();

    // After the end, the transcript still opens by its code (from the database).
    srv = await start({ PGLITE_DIR: dir });
    const lis = await socket(`${srv.ws}/live/${code}`);
    const hello = await lis.next((m) => m.type === 'hello');
    assert.equal(hello.ended, true);
    assert.deepEqual(hello.finals.map((f) => f.ar), ['بسم الله', 'الحمد لله']);
    lis.close();
    await srv.stop();
  });

  test('a backup can be restored', async () => {
    const { spawnSync } = await import('node:child_process');
    const env = { ...process.env, PGLITE_DIR: dir, BACKUP_DIR: backups, DATABASE_URL: '' };
    const b = spawnSync(process.execPath, [CLI, 'backup'], { env, encoding: 'utf8' });
    assert.equal(b.status, 0, b.stderr);
    const file = b.stdout.match(/written: (.+\.tar\.gz)/)?.[1];
    assert.ok(file, b.stdout);
    const { readFileSync } = await import('node:fs');
    const db = await connect({ url: '', dir: 'memory://', loadDataDir: new Blob([readFileSync(file)]) });
    assert.equal((await db.query(`select count(*)::int as n from transcript_segments`))[0].n, 2);
    assert.equal((await db.query(`select profile from masjid_profiles where masjid_id = $1`, [OSM_B]))[0].profile.jumuah[0], '13:15');
    await db.close();
  });

  test('a broken backup file is refused and the database is left alone', async () => {
    const { spawnSync } = await import('node:child_process');
    const { writeFileSync } = await import('node:fs');
    const bad = join(backups, 'broken.tar.gz');
    writeFileSync(bad, 'not a backup');
    const r = spawnSync(process.execPath, [CLI, 'restore', bad], { env: { ...process.env, PGLITE_DIR: dir, DATABASE_URL: '' }, encoding: 'utf8' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /not a usable backup/);
    const db = await connect({ url: '', dir });
    assert.equal((await db.query(`select count(*)::int as n from transcript_segments`))[0].n, 2, 'the data is still there');
    await db.close();
  });

  test('after a restart: still paused, unfinished translations done; SUPER_ADMINS alone makes a super-admin', async () => {
    const model = createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'Be patient and persevere.' } }] }));
      });
    });
    await new Promise((r) => model.listen(0, r));
    try {
      // No translator yet: the sentence is stored untranslated, then the broadcast is paused.
      let srv = await start({ PGLITE_DIR: dir });
      let call = api(srv.url);
      const boss = await signIn(call, SUPER);
      const { code, key } = (await call('POST', '/api/live-sessions', { token: boss, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
      const con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
      await con.next((m) => m.type === 'welcome');
      con.send({ type: 'final', cid: 'p1', ar: 'اصبروا وصابروا' });
      await con.next((m) => m.type === 'ack' && m.cid === 'p1');
      con.send({ type: 'hold', on: true });
      await wait(300);
      con.close();
      await srv.stop();

      // Back with a translator, and with the super-admin taken off the list.
      srv = await start({ PGLITE_DIR: dir, LOCAL_LLM_URL: `http://localhost:${model.address().port}/v1`, SUPER_ADMINS: '' });
      call = api(srv.url);
      const lis = await socket(`${srv.ws}/live/${code}`);
      const hello = await lis.next((m) => m.type === 'hello');
      assert.equal(hello.session.onHold, true, 'still paused after the restart');
      const en = hello.finals[0].tr.en ?? (await lis.next((m) => m.type === 'tr' && m.id === 1, 10_000)).tr.en;
      assert.equal(en, 'Be patient and persevere.', 'the sentence was translated after the restart');
      lis.close();
      const me = await call('GET', '/api/me', { token: boss });
      assert.equal(me.body.user.role, 'member', 'no longer a super-admin');
      assert.equal((await call('GET', '/api/admin/verifications', { token: boss })).status, 403);
      await srv.stop();
    } finally {
      model.close();
    }
  });
});

describe('sign-in abuse', () => {
  let srv;
  let call;
  before(async () => {
    // Behind one proxy: the right-most X-Forwarded-For entry is the caller.
    srv = await start({ TRUST_PROXY: '1' });
    call = api(srv.url);
  });
  after(() => srv?.stop());
  const from = (ip) => ({ 'x-forwarded-for': ip });
  const ask = (identifier, ip) => call('POST', '/api/auth/start', { body: { identifier }, headers: from(ip) });

  test('a stranger can’t use up an address’s codes or cancel its code', async () => {
    const imam = '+919800000001';
    for (let i = 0; i < 4; i++) assert.equal((await ask(imam, '10.0.0.5')).status, 200);
    const mine = await ask(imam, '10.0.0.9');
    assert.equal(mine.status, 200, 'the imam still gets a code');
    assert.equal((await ask(imam, '10.0.0.5')).status, 200, 'a stranger asks again, after the imam');
    assert.equal((await ask(imam, '10.0.0.5')).status, 429, 'the stranger is capped');
    assert.equal((await ask(imam, '10.9.9.9, 10.0.0.5')).status, 429, 'a faked left-most X-Forwarded-For entry is ignored');
    const ok = await call('POST', '/api/auth/verify', { body: { identifier: imam, code: mine.body.devCode }, headers: from('10.0.0.9') });
    assert.equal(ok.status, 200, 'the imam’s own code still works after a newer one was asked for');
  });

  test('development codes are shown only to this computer or the local network', async () => {
    const pub = await ask('someone@example.org', '203.0.113.7');
    assert.equal(pub.status, 200);
    assert.equal(pub.body.devCode, undefined);
    assert.match((await ask('someone@example.org', '192.168.1.20')).body.devCode, /^\d{6}$/);
  });
});

describe('free local translation model', () => {
  let srv;
  let call;
  let model;
  const asked = [];
  before(async () => {
    // A stand-in for llama-server: an OpenAI-style chat endpoint on a random port.
    model = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        const j = JSON.parse(body);
        asked.push(j);
        // Noise from the recogniser gets a remark, not a translation.
        const noise = j.messages.at(-1).content === 'ضجيج';
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: noise ? '(No discernible speech detected)' : 'The Messenger of God said: be patient, peace be upon him.' } }] }));
      });
    });
    await new Promise((r) => model.listen(0, r));
    srv = await start({ LOCAL_LLM_URL: `http://localhost:${model.address().port}/v1` });
    call = api(srv.url);
  });
  after(async () => {
    await srv?.stop();
    model?.close();
  });

  test('translates with the local model, fixes terms, then serves from memory', async () => {
    const caps = await call('GET', '/api/capabilities');
    assert.equal(caps.body.translate, true);
    assert.equal(caps.body.model.using, 'local');
    const first = await call('POST', '/api/translate', { body: { text: 'قال رسول الله اصبروا', lang: 'en', languageName: 'English' } });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.text, 'The Messenger of Allah said: be patient, ﷺ');
    assert.equal(first.body.source, 'model');
    assert.match(asked[0].messages[0].content, /khutbah/);
    assert.equal(asked[0].messages.at(-1).content, 'قال رسول الله اصبروا');
    assert.equal(asked[0].messages.length, 1 + 8 + 1, 'system, 4 fixed examples, the line');
    const again = await call('POST', '/api/translate', { body: { text: 'قال رسول الله اصبروا', lang: 'en', languageName: 'English' } });
    assert.equal(again.body.source, 'memory');
    assert.equal(asked.length, 1, 'the second request did not reach the model');
    const noise = await call('POST', '/api/translate', { body: { text: 'ضجيج', lang: 'en', languageName: 'English' } });
    assert.equal(noise.status, 502, 'a remark about the input is not shown as a translation');
  });
});

describe('production settings', () => {
  let srv;
  let call;
  before(async () => {
    srv = await start({ NODE_ENV: 'production', AUTH_SECRET: 'x'.repeat(40), CORS_ORIGINS: 'https://app.example' });
    call = api(srv.url);
  });
  after(() => srv?.stop());

  test('CORS only for listed origins', async () => {
    const ok = await call('GET', '/api/masjids?city=Surat', { headers: { origin: 'https://app.example' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://app.example');
    const no = await call('GET', '/api/masjids?city=Surat', { headers: { origin: 'https://evil.example' } });
    assert.equal(no.headers.get('access-control-allow-origin'), null);
  });

  test('no development sign-in codes in production', async () => {
    const r = await call('POST', '/api/auth/start', { body: { identifier: 'a@example.org' } });
    assert.equal(r.status, 503);
    assert.equal(r.body.devCode, undefined);
    assert.equal((await call('GET', '/api/capabilities')).body.signIn, false);
  });

  test('refuses to start without AUTH_SECRET', async () => {
    await assert.rejects(start({ NODE_ENV: 'production', AUTH_SECRET: '' }), /AUTH_SECRET/);
  });

  test('a hosted database without NODE_ENV counts as production', async () => {
    await assert.rejects(start({ DATABASE_URL: 'postgres://user:pw@127.0.0.1:1/khutbah', AUTH_SECRET: '' }), /AUTH_SECRET/);
  });
});

/** A stand-in SMTP server on this computer: accepts every message and keeps it (raw text). */
function fakeSmtp() {
  const mails = [];
  const server = createNetServer((sock) => {
    let buf = '';
    let data = null;
    let rcpt = [];
    const reply = (line) => sock.write(`${line}\r\n`);
    reply('220 fake.smtp ESMTP');
    sock.on('data', (chunk) => {
      buf += chunk;
      for (;;) {
        if (data !== null) {
          const end = buf.indexOf('\r\n.\r\n');
          if (end < 0) return;
          mails.push({ to: rcpt, raw: data + buf.slice(0, end) });
          buf = buf.slice(end + 5);
          data = null;
          rcpt = [];
          reply('250 queued');
          continue;
        }
        const nl = buf.indexOf('\r\n');
        if (nl < 0) return;
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') reply('250 fake.smtp');
        else if (cmd === 'RCPT') (rcpt.push(line.match(/<(.*)>/)?.[1]), reply('250 ok'));
        else if (cmd === 'DATA') ((data = ''), reply('354 go ahead'));
        else if (cmd === 'QUIT') (reply('221 bye'), sock.end());
        else reply('250 ok');
      }
    });
    sock.on('error', () => {});
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, mails, close: () => new Promise((r) => server.close(r)) })));
}

describe('sign-in codes by email over SMTP (production)', () => {
  let srv, call, smtp;
  before(async () => {
    smtp = await fakeSmtp();
    srv = await start({
      NODE_ENV: 'production',
      AUTH_SECRET: 'y'.repeat(40),
      AUTH_DEV_ECHO: '',
      SMTP_URL: `smtp://127.0.0.1:${smtp.port}`,
      MAIL_FROM: 'Khutbah <codes@example.org>',
      LOG: '',
    });
    call = api(srv.url);
  });
  after(async () => {
    await srv?.stop();
    await smtp?.close();
  });

  test('the code arrives by email and signs in; it is never in the reply or the log', async () => {
    const caps = (await call('GET', '/api/capabilities')).body;
    assert.equal(caps.signIn, true);
    assert.deepEqual(caps.signInWith, ['email']);
    const id = 'committee@example.org';
    const s = await call('POST', '/api/auth/start', { body: { identifier: id } });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.devCode, undefined, 'no code in the reply in production');
    assert.equal(smtp.mails.length, 1);
    const mail = smtp.mails[0];
    assert.deepEqual(mail.to, [id]);
    assert.match(mail.raw, /^From: Khutbah <codes@example\.org>/m);
    const code = mail.raw.match(/^Subject: .*?(\d{6})/m)?.[1];
    assert.match(code ?? '', /^\d{6}$/, 'the subject carries the code');
    assert.ok(mail.raw.includes('text/plain') && mail.raw.includes('text/html'), 'plain text and HTML');
    const v = await call('POST', '/api/auth/verify', { body: { identifier: id, code } });
    assert.equal(v.status, 200, JSON.stringify(v.body));
    assert.equal(v.body.user.email, id);
    await wait(100);
    assert.ok(!srv.log().includes(code), 'the code is not logged');
  });
});

describe('sign-in codes by email through the Brevo API (production)', () => {
  let srv, call, brevo;
  const sent = [];
  let answer = 201;
  before(async () => {
    // A stand-in for api.brevo.com: keeps each request; a refusal repeats the email's text, as a
    // careless provider might, to check that the code is blanked out of the log.
    brevo = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const body = JSON.parse(raw);
        sent.push({ path: req.url, key: req.headers['api-key'], body });
        if (answer === 201) return res.writeHead(201, { 'content-type': 'application/json' }).end('{"messageId":"<1@fake>"}');
        res.writeHead(answer, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'invalid_parameter', message: `rejected: ${body.textContent}` }));
      });
    });
    await new Promise((r) => brevo.listen(0, '127.0.0.1', r));
    srv = await start({
      NODE_ENV: 'production',
      AUTH_SECRET: 'z'.repeat(40),
      AUTH_DEV_ECHO: '',
      BREVO_API_KEY: 'xkeysib-test',
      BREVO_API_URL: `http://127.0.0.1:${brevo.address().port}/v3/smtp/email`,
      MAIL_FROM: 'codes@example.org',
      LOG: '',
    });
    call = api(srv.url);
  });
  after(async () => {
    await srv?.stop();
    await new Promise((r) => brevo?.close(r));
  });

  test('the emailed code signs in; it is never in the reply or the log', async () => {
    const caps = (await call('GET', '/api/capabilities')).body;
    assert.equal(caps.signIn, true);
    assert.deepEqual(caps.signInWith, ['email']);
    const id = 'secretary@example.org';
    const s = await call('POST', '/api/auth/start', { body: { identifier: id } });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.devCode, undefined, 'no code in the reply in production');
    assert.equal(sent.length, 1);
    const { path, key, body } = sent[0];
    assert.equal(path, '/v3/smtp/email');
    assert.equal(key, 'xkeysib-test');
    assert.deepEqual(body.sender, { name: 'Khutbah', email: 'codes@example.org' });
    assert.deepEqual(body.to, [{ email: id }]);
    const code = body.subject.match(/(\d{6})/)?.[1];
    assert.match(code ?? '', /^\d{6}$/);
    assert.ok(body.textContent.includes(code) && body.htmlContent.includes(code), 'plain text and HTML carry the code');
    const v = await call('POST', '/api/auth/verify', { body: { identifier: id, code } });
    assert.equal(v.status, 200, JSON.stringify(v.body));
    assert.equal(v.body.user.email, id);
    await wait(100);
    assert.ok(!srv.log().includes(code), 'the code is not logged');
  });

  test('a phone number is told to use an email address', async () => {
    const before = sent.length;
    const r = await call('POST', '/api/auth/start', { body: { identifier: '98765 43210' } });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /Sign in with an email address/);
    assert.equal(sent.length, before, 'nothing sent');
  });

  test('a refusal from Brevo is reported, logged without the code, and no code is kept', async () => {
    answer = 400;
    const id = 'refused@example.org';
    const r = await call('POST', '/api/auth/start', { body: { identifier: id } });
    answer = 201;
    assert.equal(r.status, 502);
    assert.match(r.body.error, /could not be sent/);
    const code = sent.at(-1).body.subject.match(/(\d{6})/)[1];
    await wait(100);
    assert.match(srv.log(), /Brevo answered 400/, 'the refusal is logged');
    assert.ok(!srv.log().includes(code), 'the code is blanked out of the log');
    const v = await call('POST', '/api/auth/verify', { body: { identifier: id, code } });
    assert.match(v.body.error, /expired/, 'no code was stored');
  });
});

describe('the accurate recogniser (console only)', () => {
  let srv, call, fake, received;
  before(async () => {
    // A stand-in for app/asr/cohere_server.py: answers with the number of bytes it got.
    fake = createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        received = Buffer.concat(chunks).length;
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ text: 'الحمد لله رب العالمين', ms: 5 }));
      });
    });
    await new Promise((r) => fake.listen(0, r));
    srv = await start({ LOCAL_ASR_URL: `http://127.0.0.1:${fake.address().port}` });
    call = api(srv.url);
  });
  after(async () => {
    await srv?.stop();
    fake?.close();
  });

  test("only a running broadcast's console gets words back", async () => {
    assert.equal((await call('GET', '/api/capabilities')).body.asr, true);
    const { code, key } = (await call('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
    const pcm = new Uint8Array(32000 * 3);
    const asr = (k, raw = pcm) => call('POST', `/api/asr?code=${code}&key=${encodeURIComponent(k)}`, { headers: { 'content-type': 'application/octet-stream' }, raw });
    assert.equal((await asr('wrong')).status, 403);
    assert.equal((await call('POST', `/api/asr?code=NOPE&key=${encodeURIComponent(key)}`, { raw: pcm })).status, 403);
    const ok = await asr(key);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.text, 'الحمد لله رب العالمين');
    assert.equal(received, pcm.length, 'the audio reaches the recogniser unchanged');
    assert.equal((await asr(key, new Uint8Array(3))).status, 400, 'odd byte count is not 16-bit PCM');
    assert.equal((await asr(key, new Uint8Array(46 * 32000))).status, 413, 'over 45 s');
    const con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    await con.next((m) => m.type === 'welcome');
    con.send({ type: 'end' });
    await con.next((m) => m.type === 'ended');
    assert.equal((await asr(key)).status, 403, 'not after the end');
  });

  test('without a recogniser the console is told it is not running', async () => {
    const plain = await start();
    try {
      const c = api(plain.url);
      assert.equal((await c('GET', '/api/capabilities')).body.asr, false);
      const { code, key } = (await c('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
      assert.equal((await c('POST', `/api/asr?code=${code}&key=${encodeURIComponent(key)}`, { raw: new Uint8Array(64000) })).status, 503);
    } finally {
      await plain.stop();
    }
  });
});

describe('live recognition on the server (console only)', () => {
  let srv, call;
  before(async () => {
    srv = await start({ ASR_PROVIDER: 'mock' });
    call = api(srv.url);
  });
  after(() => srv?.stop());

  test('the console streams audio and gets words back; nobody else can', async () => {
    assert.equal((await call('GET', '/api/capabilities')).body.asrStream, true);
    const { code, key } = (await call('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
    const bad = await socket(`${srv.ws}/asr/${code}?key=wrong`);
    assert.equal((await bad.next((m) => m.type === '__closed')).code, 4403);
    const mic = await socket(`${srv.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
    await mic.next((m) => m.type === 'ready');
    // The mock hears one word per second of audio and ends a sentence every five words: 7 s of audio.
    for (let i = 0; i < 70; i++) mic.ws.send(new Uint8Array(3200));
    const first = await mic.next((m) => m.type === 'final');
    assert.equal(first.text, 'كلمة1 كلمة2 كلمة3 كلمة4 كلمة5');
    assert.ok(mic.messages.some((m) => m.type === 'partial' && m.text === 'كلمة1'), 'words arrive before the sentence ends');
    mic.send({ type: 'end' });
    assert.equal((await mic.next((m) => m.type === 'final' && m.text.startsWith('كلمة6'))).text, 'كلمة6 كلمة7', 'the last words come on end');
    await mic.next((m) => m.type === '__closed');
    // A second stream for the same broadcast replaces the first.
    const a = await socket(`${srv.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
    await a.next((m) => m.type === 'ready');
    const b = await socket(`${srv.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
    await b.next((m) => m.type === 'ready');
    assert.equal((await a.next((m) => m.type === '__closed')).code, 4409);
    b.close();
    // After the broadcast ends the console can't stream any more.
    const con = await socket(`${srv.ws}/broadcast/${code}?key=${encodeURIComponent(key)}`);
    await con.next((m) => m.type === 'welcome');
    con.send({ type: 'end' });
    await con.next((m) => m.type === 'ended');
    const late = await socket(`${srv.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
    assert.equal((await late.next((m) => m.type === '__closed')).code, 4403);
  });

  test('Speechmatics: the start settings, words back, and a provider failure reaches the console', async () => {
    // A stand-in Speechmatics: checks the key and the start message, then answers like the real one.
    const { WebSocketServer } = await import('ws');
    const fake = new WebSocketServer({ port: 0 });
    const seen = [];
    let failNext = false;
    fake.on('connection', (ws, req) => {
      seen.push({ auth: req.headers.authorization });
      ws.on('message', (raw, isBinary) => {
        if (isBinary) return;
        const m = JSON.parse(String(raw));
        seen.at(-1).start = m.message === 'StartRecognition' ? m : seen.at(-1).start;
        if (m.message !== 'StartRecognition') return;
        if (failNext) return ws.send(JSON.stringify({ message: 'Error', type: 'quota_exceeded', reason: 'Free hours used up' }));
        ws.send(JSON.stringify({ message: 'RecognitionStarted' }));
        ws.send(JSON.stringify({ message: 'AddPartialTranscript', metadata: { transcript: 'الحمد' } }));
        ws.send(JSON.stringify({ message: 'AddTranscript', metadata: { transcript: 'الحمد لله' } }));
        ws.send(JSON.stringify({ message: 'EndOfUtterance' }));
      });
    });
    const sm = await start({ SPEECHMATICS_API_KEY: 'test-key', SPEECHMATICS_URL: `ws://127.0.0.1:${fake.address().port}`, SPEECHMATICS_VOLUME: '3.4' });
    try {
      const c = api(sm.url);
      const { code, key } = (await c('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
      const mic = await socket(`${sm.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
      assert.equal((await mic.next((m) => m.type === 'ready')).provider, 'speechmatics');
      assert.equal((await mic.next((m) => m.type === 'final')).text, 'الحمد لله');
      assert.equal(seen[0].auth, 'Bearer test-key', 'the key goes to Speechmatics only, as a header');
      const cfg = seen[0].start.transcription_config;
      assert.equal(cfg.language, 'ar');
      assert.equal(cfg.audio_filtering_config.volume_threshold, 3.4);
      mic.close();
      // Speechmatics refuses (free hours used up): the console hears about it, so it can switch recognisers.
      failNext = true;
      const again = await socket(`${sm.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
      assert.equal((await again.next((m) => m.type === 'error')).type, 'error');
      await again.next((m) => m.type === '__closed');
      assert.ok(!again.messages.some((m) => m.type === 'ready'), 'never ready, so the console falls back');
    } finally {
      await sm.stop();
      fake.close();
    }
  });

  test('without a live recogniser the capability is off and the socket says so', async () => {
    const plain = await start();
    try {
      const c = api(plain.url);
      assert.equal((await c('GET', '/api/capabilities')).body.asrStream, false);
      const { code, key } = (await c('POST', '/api/live-sessions', { admin: true, body: { mosque: 'Test Masjid', languages: ['en'] } })).body;
      const s = await socket(`${plain.ws}/asr/${code}?key=${encodeURIComponent(key)}`);
      assert.equal((await s.next((m) => m.type === '__closed')).code, 4503);
    } finally {
      await plain.stop();
    }
  });
});
