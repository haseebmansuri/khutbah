// Accounts for mosque committees, reviewers and super-admins (listeners never need one).
//
// Sign-in is passwordless: POST /api/auth/start {identifier} sends a 6-digit code to an email
// address or a phone number; POST /api/auth/verify {identifier, code} returns a session token,
// sent back as "Authorization: Bearer TOKEN". Codes and tokens are stored only as keyed hashes.
//
// How the code reaches the person (AUTH_DELIVERY) is pluggable, because the choice between email
// and SMS (and the provider) is still the owner's decision (ROADMAP, Phase 2):
//   console  development only: the code is written to the server log (never in production)
//   brevo    email through Brevo's HTTPS API (mail.mjs: BREVO_API_KEY and MAIL_FROM). The default
//            when set; works on free hosts, which block SMTP ports.
//   smtp     email through any SMTP server (mail.mjs: SMTP_URL or SMTP_HOST..., and MAIL_FROM).
//            The default when SMTP is set and Brevo is not.
//   With email only, phone numbers get a clear "use an email address" until SMS is chosen.
// AUTH_DEV_ECHO=1 (or `npm run server:dev`) also returns the code in the response, so the sign-in
// screen shows it: for demos and automated tests on a development server, never in production.
//
// Roles: 'member' (default), 'reviewer', 'super_admin'. Masjid rights come from masjid_members
// (an active 'admin' or 'member' of that masjid). SUPER_ADMINS="a@x.org,+9198..." makes those
// accounts super-admins when they sign in. ADMIN_TOKEN (x-admin-token header) still works as a
// break-glass super-admin for the server's operator.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { fail, limit, logError } from './http.mjs';
import { brevoConfigured, sendCodeEmail, smtpConfigured } from './mail.mjs';
import { isPrivateIp, PROD } from './mode.mjs';
import { one, q } from './store.mjs';

if (PROD && !process.env.AUTH_SECRET) throw new Error('AUTH_SECRET must be set in production');
/** Development without AUTH_SECRET: a random secret kept in server/data/.auth-secret (git-ignored), so sign-ins survive restarts. */
function devSecret() {
  const file = fileURLToPath(new URL('./data/.auth-secret', import.meta.url));
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const s = randomBytes(32).toString('hex');
  mkdirSync(fileURLToPath(new URL('./data/', import.meta.url)), { recursive: true });
  writeFileSync(file, s, { mode: 0o600 });
  return s;
}
const SECRET = process.env.AUTH_SECRET || devSecret();
const CODE_TTL_MIN = 10;
const SESSION_DAYS = 30;
const MAX_TRIES = 5;
// Codes per hour for one address from one network, and from everywhere. Counting per network
// means a stranger asking for an imam's codes can't use up the imam's own allowance.
const CODES_PER_HOUR = 5;
const CODES_PER_HOUR_ALL = 15;

const hash = (s) => createHash('sha256').update(SECRET).update('\0').update(s).digest('hex');
// Compares fixed-length digests, so non-ASCII input can't throw and the secret's length doesn't leak.
const digest = (s) => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b));

/** An email address (lower-cased) or a phone number in E.164 (10-digit Indian numbers get +91). */
export function normalizeIdentifier(raw) {
  const s = String(raw ?? '').trim();
  if (s.includes('@')) {
    const e = s.toLowerCase();
    return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(e) ? { kind: 'email', value: e } : null;
  }
  const d = s.replace(/[\s\-().]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(d)) return { kind: 'phone', value: d };
  if (/^0?[6-9]\d{9}$/.test(d)) return { kind: 'phone', value: `+91${d.slice(-10)}` };
  return null;
}

const mask = (v) => (v.includes('@') ? v.replace(/^(.).*(@.*)$/, '$1***$2') : v.replace(/^(.*)(\d{3})$/, (_, a, b) => `${a.replace(/\d/g, '*')}${b}`));

const delivery = () => process.env.AUTH_DELIVERY || (brevoConfigured() ? 'brevo' : smtpConfigured() ? 'smtp' : PROD ? '' : 'console');
const emailReady = (mode) => (mode === 'brevo' && brevoConfigured()) || (mode === 'smtp' && smtpConfigured());
/** What people can sign in with on this server: ['email', 'phone'], ['email'] or [] (in /api/capabilities). */
export function signInWith() {
  const mode = delivery();
  if (mode === 'console' && !PROD) return ['email', 'phone'];
  if (emailReady(mode)) return ['email'];
  return [];
}
/** Whether this server can send sign-in codes at all (shown by /api/capabilities). */
export const signInAvailable = () => signInWith().length > 0;

async function deliver(id, code) {
  const mode = delivery();
  if (mode === 'console' && !PROD) {
    console.log(JSON.stringify({ t: new Date().toISOString(), level: 'info', msg: 'sign-in code (development delivery)', to: mask(id.value), code }));
    return;
  }
  if (emailReady(mode)) {
    try {
      await sendCodeEmail(mode, id.value, code, CODE_TTL_MIN);
    } catch (e) {
      // The provider's reply, with the code blanked out (mail.mjs).
      logError('sign-in email', e);
      fail(502, 'The email could not be sent. Try again in a minute.');
    }
    return;
  }
  fail(503, 'Sign-in by code is not set up on this server yet.');
}

/** POST /api/auth/start {identifier} */
export async function startSignIn(b, ip) {
  const id = normalizeIdentifier(b.identifier);
  if (!id) fail(400, 'Enter an email address or a mobile number.');
  const kinds = signInWith();
  if (kinds.length && !kinds.includes(id.kind)) fail(400, 'Sign in with an email address. Codes by text message are not available yet.');
  limit('auth-start-ip', ip, 20, 3600_000);
  const ipHash = hash(`ip:${ip}`);
  const recent = await one(
    `select count(*)::int as n, count(*) filter (where ip_hash = $2)::int as mine
     from sign_in_codes where identifier = $1 and created_at > now() - interval '1 hour'`,
    [id.value, ipHash],
  );
  if (recent.mine >= CODES_PER_HOUR || recent.n >= CODES_PER_HOUR_ALL) fail(429, 'Too many codes asked for. Try again in an hour.');
  const code = String(randomInt(0, 1e6)).padStart(6, '0');
  await deliver(id, code);
  await q(`insert into sign_in_codes (identifier, code_hash, expires_at, ip_hash) values ($1, $2, now() + interval '${CODE_TTL_MIN} minutes', $3)`, [
    id.value,
    hash(`${id.value}:${code}`),
    ipHash,
  ]);
  // Development only, and only to this computer or the local network: the code in the reply.
  const echo = (process.env.AUTH_DEV_ECHO === '1' || process.argv.includes('--dev-codes')) && !PROD && isPrivateIp(ip);
  return { sent: true, kind: id.kind, to: mask(id.value), ...(echo ? { devCode: code } : {}) };
}

/** POST /api/auth/verify {identifier, code} -> {token, user} */
export async function verifySignIn(b, ip) {
  const id = normalizeIdentifier(b.identifier);
  const code = String(b.code ?? '').replace(/\D/g, '');
  if (!id || code.length !== 6) fail(400, 'Enter the 6-digit code.');
  limit('auth-verify-ip', ip, 30, 600_000);
  // Every code still valid counts (someone else asking for a code doesn't cancel yours).
  const rows = await q(
    `select id, code_hash from sign_in_codes
     where identifier = $1 and used_at is null and expires_at > now() order by created_at desc limit ${CODES_PER_HOUR_ALL}`,
    [id.value],
  );
  if (!rows.length) fail(400, 'That code has expired. Ask for a new one.');
  // A guess is counted and checked in one statement, so parallel guesses can't exceed the limit.
  const counted = await one(`update sign_in_codes set attempts = attempts + 1 where id = $1 and attempts < $2 and used_at is null returning id`, [rows[0].id, MAX_TRIES]);
  if (!counted) fail(429, 'Too many wrong codes. Ask for a new one.');
  const given = hash(`${id.value}:${code}`);
  const match = rows.find((r) => same(r.code_hash, given));
  if (!match) fail(400, 'That code is not right.');
  // Used once: a second request with the same code loses the race here.
  const used = await one('update sign_in_codes set used_at = now() where id = $1 and used_at is null returning id', [match.id]);
  if (!used) fail(400, 'That code has already been used. Ask for a new one.');

  const user = await findOrCreateUser(id);
  // SUPER_ADMINS is the only source of the role: an address taken off the list is demoted.
  const role = isListedSuper(id.value) ? 'super_admin' : user.role === 'super_admin' ? 'member' : user.role;
  const name = typeof b.name === 'string' && b.name.trim() && !user.name ? b.name.trim().slice(0, 80) : user.name;
  await q('update users set last_sign_in = now(), role = $2, name = $3 where id = $1', [user.id, role, name]);
  const token = randomBytes(32).toString('base64url');
  await q(`insert into auth_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [hash(token), user.id]);
  return { token, user: publicUser({ ...user, role, name }) };
}

export async function findOrCreateUser(id) {
  const col = id.kind === 'email' ? 'email' : 'phone';
  const where = id.kind === 'email' ? 'lower(email) = $1' : 'phone = $1';
  const found = await one(`select * from users where ${where}`, [id.value]);
  if (found) return found;
  return one(`insert into users (${col}) values ($1) on conflict do nothing returning *`, [id.value]).then((u) => u ?? one(`select * from users where ${where}`, [id.value]));
}

export const publicUser = (u) => ({ id: u.id, email: u.email ?? undefined, phone: u.phone ?? undefined, name: u.name || undefined, role: u.role });

function bearer(req) {
  const m = String(req.headers.authorization ?? '').match(/^Bearer\s+([\w-]{20,200})$/);
  return m ? m[1] : null;
}

function adminTokenOk(req) {
  const token = process.env.ADMIN_TOKEN;
  const given = req.headers['x-admin-token'];
  return !!token && typeof given === 'string' && same(given, token);
}

/**
 * Who is calling: {kind: 'user', user, isSuper}, {kind: 'token', isSuper: true} for ADMIN_TOKEN,
 * or null (anonymous).
 */
export async function actor(req) {
  if (adminTokenOk(req)) return { kind: 'admin_token', user: null, isSuper: true };
  const token = bearer(req);
  if (!token) return null;
  const u = await one(
    `select u.*, s.last_seen < now() - interval '1 hour' as stale from auth_sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hash(token)],
  );
  if (!u) return null;
  if (u.stale) await q('update auth_sessions set last_seen = now() where token_hash = $1', [hash(token)]);
  // Checked against SUPER_ADMINS on every request, so removing an address takes effect at once.
  const isSuper = u.role === 'super_admin' && (isListedSuper(u.email) || isListedSuper(u.phone));
  return { kind: 'user', user: isSuper || u.role !== 'super_admin' ? u : { ...u, role: 'member' }, isSuper };
}

/** Whether this email or phone is in SUPER_ADMINS (read each time: the setting can change). */
function isListedSuper(value) {
  if (!value) return false;
  const v = normalizeIdentifier(value)?.value;
  return !!v && (process.env.SUPER_ADMINS ?? '').split(',').some((s) => normalizeIdentifier(s)?.value === v);
}

export async function requireActor(req) {
  const a = await actor(req);
  if (!a) fail(401, 'Sign in first.');
  return a;
}

/** 'super', 'admin', 'member' or null: what this caller may do for this masjid. */
export async function masjidRole(a, masjidId) {
  if (!a) return null;
  if (a.isSuper) return 'super';
  if (!a.user) return null;
  const m = await one(`select role from masjid_members where masjid_id = $1 and user_id = $2 and status = 'active'`, [masjidId, a.user.id]);
  return m?.role ?? null;
}

export async function requireMasjid(a, masjidId, roles = ['super', 'admin', 'member']) {
  const role = await masjidRole(a, masjidId);
  if (!role || !roles.includes(role)) fail(403, 'You don’t manage this masjid.');
  return role;
}

export async function signOut(req) {
  const token = bearer(req);
  if (token) await q('delete from auth_sessions where token_hash = $1', [hash(token)]);
}

/** GET /api/me */
export async function me(a) {
  if (a.kind === 'admin_token') return { user: { id: 'admin-token', role: 'super_admin', name: 'Server admin token' }, masjids: [] };
  const masjids = await q(
    `select m.id, m.name, m.city, m.status as "masjidStatus", mm.role, mm.status from masjid_members mm join masjids m on m.id = mm.masjid_id
     where mm.user_id = $1 and mm.status <> 'rejected' order by m.name`,
    [a.user.id],
  );
  return { user: publicUser(a.user), masjids };
}

// Old codes and expired sessions are removed every hour.
export async function cleanUp() {
  await q(`delete from sign_in_codes where created_at < now() - interval '1 day'`);
  await q('delete from auth_sessions where expires_at < now()');
}
