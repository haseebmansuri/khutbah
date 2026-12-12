// The masjid directory and who manages each masjid.
//   * The OpenStreetMap layer (ODbL) is loaded at start-up from server/data/masjids-gujarat.json,
//     a copy of the app's app/src/data/masjids-gujarat.json kept inside server/ because hosts
//     build the server from app/server alone. The API tests fail when the two copies differ.
//   * A masjid not in it can be added by its committee; it is listed once a super-admin approves it.
//   * A committee claims a listed masjid; a super-admin approves the claim. Approved admins add
//     their committee members by email or phone.
//   * Timings and details are published by the masjid's own committee only (DECISIONS A-10).
// Every request and decision is kept in `verifications` (who asked, who decided, why).
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { findOrCreateUser, masjidRole, normalizeIdentifier, publicUser, requireMasjid } from './auth.mjs';
import { fail, str } from './http.mjs';
import { audit, one, q, tx } from './store.mjs';
import { LANGUAGE_NAMES } from './translate.mjs';

const SEED = new URL('./data/masjids-gujarat.json', import.meta.url);

/** Loads (or refreshes) the OSM layer. Masjid-submitted rows are never touched. */
export async function seedDirectory() {
  const { masjids } = JSON.parse(readFileSync(SEED, 'utf8'));
  await tx(async (t) => {
    for (const m of masjids) {
      await t.query(
        `insert into masjids (id, source_id, status, name, local_name, name_ur, name_gu, city, address, lat, lng, denomination, wheelchair, website, osm_url)
         values ($1, 'osm', 'listed', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         on conflict (id) do update set name = excluded.name, local_name = excluded.local_name, name_ur = excluded.name_ur, name_gu = excluded.name_gu,
           city = excluded.city, address = excluded.address, lat = excluded.lat, lng = excluded.lng, denomination = excluded.denomination,
           wheelchair = excluded.wheelchair, website = excluded.website, osm_url = excluded.osm_url, updated_at = now()
         where masjids.source_id = 'osm'`,
        [m.id, m.name, m.localName ?? null, m.nameUr ?? null, m.nameGu ?? null, m.city, m.address ?? null, m.lat, m.lng, m.denomination ?? null, m.wheelchair ?? null, m.website ?? null, m.osm ?? null],
      );
    }
  });
  return masjids.length;
}

const COLUMNS = `id, source_id as source, status, name, local_name as "localName", name_ur as "nameUr", name_gu as "nameGu", city, address, lat, lng,
  denomination, wheelchair, website, osm_url as osm`;
const clean = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null));

/** GET /api/masjids?source=&q=&city= : listed masjids (both layers). */
export async function listMasjids({ source, q: text, city } = {}) {
  const where = [`status = 'listed'`];
  const params = [];
  if (source === 'osm' || source === 'masjid') where.push(`source_id = $${params.push(source)}`);
  if (city) where.push(`lower(city) = lower($${params.push(String(city).slice(0, 80))})`);
  if (text) {
    const like = `%${String(text).slice(0, 80).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(`(name ilike $${params.push(like)} or coalesce(local_name, '') ilike $${params.length} or coalesce(address, '') ilike $${params.length} or city ilike $${params.length})`);
  }
  return (await q(`select ${COLUMNS} from masjids where ${where.join(' and ')} order by city, name limit 500`, params)).map(clean);
}

export async function getMasjid(id) {
  const r = await one(`select ${COLUMNS} from masjids where id = $1`, [id]);
  return r ? clean(r) : null;
}

async function request(t, kind, entityId, userId, detail) {
  return t.query(`insert into verifications (kind, entity_id, requested_by, detail) values ($1, $2, $3, $4) returning id`, [kind, entityId, userId, JSON.stringify(detail ?? {})]);
}

/** POST /api/masjids {name, city, address?, lat, lng}: a committee adds its masjid (listed after approval). */
export async function submitMasjid(a, b) {
  if (!a.user) fail(400, 'Sign in with your own account to add a masjid.');
  const name = str(b.name, 120);
  const city = str(b.city, 80);
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!name) fail(400, 'Write the masjid’s name.');
  if (!city) fail(400, 'Write the city.');
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) fail(400, 'Add the masjid’s location (latitude and longitude).');
  const pending = await one(`select count(*)::int as n from masjids where submitted_by = $1 and status = 'pending'`, [a.user.id]);
  if (pending.n >= 3) fail(429, 'You already have 3 masjids waiting for approval.');
  const id = `m-${randomBytes(5).toString('hex')}`;
  await tx(async (t) => {
    await t.query(`insert into masjids (id, source_id, status, name, city, address, lat, lng, submitted_by) values ($1, 'masjid', 'pending', $2, $3, $4, $5, $6, $7)`, [id, name, city, str(b.address, 200) || null, lat, lng, a.user.id]);
    await t.query(`insert into masjid_members (masjid_id, user_id, role, status) values ($1, $2, 'admin', 'pending')`, [id, a.user.id]);
    await request(t, 'masjid_submission', id, a.user.id, { name, city, note: str(b.note, 300) || undefined });
  });
  await audit(a, 'masjid.submit', id, { name, city });
  return { id, status: 'pending' };
}

/** POST /api/masjids/:id/claim {note?}: "we run this masjid" (approved by a super-admin). */
export async function claimMasjid(a, id, b) {
  if (!a.user) fail(400, 'Sign in with your own account to manage a masjid.');
  const m = await one(`select status from masjids where id = $1`, [id]);
  if (!m || m.status !== 'listed') fail(404, 'No such masjid in the directory.');
  const existing = await one(`select status from masjid_members where masjid_id = $1 and user_id = $2`, [id, a.user.id]);
  if (existing?.status === 'active') fail(409, 'You already manage this masjid.');
  if (existing?.status === 'pending') return { status: 'pending' };
  await tx(async (t) => {
    await t.query(
      `insert into masjid_members (masjid_id, user_id, role, status) values ($1, $2, 'admin', 'pending')
       on conflict (masjid_id, user_id) do update set status = 'pending', role = 'admin', created_at = now()`,
      [id, a.user.id],
    );
    await request(t, 'masjid_claim', id, a.user.id, { note: str(b?.note, 300) || undefined });
  });
  await audit(a, 'masjid.claim', id);
  return { status: 'pending' };
}

/** GET /api/admin/verifications?status=pending (super-admins). */
export async function listVerifications(status = 'pending') {
  const rows = await q(
    `select v.id, v.kind, v.entity_id as "entityId", v.status, v.detail, v.note, v.created_at as "createdAt", v.decided_at as "decidedAt",
            m.name as "masjidName", m.city, m.address, m.lat, m.lng, m.source_id as source,
            u.email, u.phone, u.name as "requesterName"
     from verifications v left join masjids m on m.id = v.entity_id left join users u on u.id = v.requested_by
     where v.status = $1 order by v.created_at limit 200`,
    [['pending', 'approved', 'rejected'].includes(status) ? status : 'pending'],
  );
  return rows.map(clean);
}

/** POST /api/admin/verifications/:id {decision: 'approve'|'reject', note?} (super-admins). */
export async function decide(a, id, b) {
  const decision = b.decision === 'approve' ? 'approved' : b.decision === 'reject' ? 'rejected' : null;
  if (!decision) fail(400, 'decision must be approve or reject');
  const v = await one(`select * from verifications where id = $1`, [Number(id) || 0]);
  if (!v) fail(404, 'No such request.');
  if (v.status !== 'pending') fail(409, `Already ${v.status}.`);
  await tx(async (t) => {
    await t.query(`update verifications set status = $2, reviewer_id = $3, note = $4, decided_at = now() where id = $1`, [v.id, decision, a.user?.id ?? null, str(b.note, 300) || null]);
    const member = decision === 'approved' ? 'active' : 'rejected';
    if (v.requested_by) await t.query(`update masjid_members set status = $3 where masjid_id = $1 and user_id = $2 and status = 'pending'`, [v.entity_id, v.requested_by, member]);
    if (v.kind === 'masjid_submission') await t.query(`update masjids set status = $2, updated_at = now() where id = $1 and status = 'pending'`, [v.entity_id, decision === 'approved' ? 'listed' : 'rejected']);
  });
  await audit(a, `verification.${decision}`, v.entity_id, { id: v.id, kind: v.kind });
  return { id: v.id, status: decision };
}

/** GET /api/masjids/:id/members (the masjid's admins, or super-admins). */
export async function listMembers(a, id) {
  await requireMasjid(a, id, ['super', 'admin']);
  const rows = await q(
    `select u.id, u.email, u.phone, u.name, mm.role, mm.status, mm.created_at as "since" from masjid_members mm join users u on u.id = mm.user_id
     where mm.masjid_id = $1 and mm.status <> 'rejected' order by mm.created_at`,
    [id],
  );
  return rows.map((r) => ({ ...publicUser({ ...r, role: undefined }), role: r.role, status: r.status, since: r.since }));
}

/** POST /api/masjids/:id/members {identifier, role}: an admin adds a committee member (active at once). */
export async function addMember(a, id, b) {
  await requireMasjid(a, id, ['super', 'admin']);
  const ident = normalizeIdentifier(b.identifier);
  if (!ident) fail(400, 'Enter their email address or mobile number.');
  const role = b.role === 'admin' ? 'admin' : 'member';
  const u = await findOrCreateUser(ident);
  await q(
    `insert into masjid_members (masjid_id, user_id, role, status) values ($1, $2, $3, 'active')
     on conflict (masjid_id, user_id) do update set role = excluded.role, status = 'active'`,
    [id, u.id, role],
  );
  await audit(a, 'member.add', id, { user: u.id, role });
  return { id: u.id, role, status: 'active' };
}

/** DELETE /api/masjids/:id/members/:userId */
export async function removeMember(a, id, userId) {
  await requireMasjid(a, id, ['super', 'admin']);
  if (a.user?.id === userId) {
    const admins = await one(`select count(*)::int as n from masjid_members where masjid_id = $1 and role = 'admin' and status = 'active'`, [id]);
    if (admins.n <= 1) fail(409, 'You are the only admin. Add another admin first.');
  }
  await q(`delete from masjid_members where masjid_id = $1 and user_id = $2`, [id, userId]);
  await audit(a, 'member.remove', id, { user: userId });
  return { removed: true };
}

// ---- published details (timings, imam, languages, facilities) -----------------------------

const PRAYERS = ['fajr', 'zuhr', 'asr', 'maghrib', 'isha'];
const time = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');

/** PUT /api/masjid-profiles/:id : the masjid's committee (or a super-admin) only. */
export async function putProfile(a, id, b) {
  if (!/^[\w-]{1,40}$/.test(id)) fail(400, 'bad masjid id');
  const m = await one(`select status from masjids where id = $1`, [id]);
  if (!m) fail(404, 'No such masjid in the directory.');
  await requireMasjid(a, id);
  const name = str(b?.name, 120);
  if (!name) fail(400, 'name is needed');
  const profile = {
    name,
    masjidId: id,
    area: str(b.area, 120),
    city: str(b.city, 80),
    imam: str(b.imam, 80),
    jumuah: (Array.isArray(b.jumuah) ? b.jumuah : []).map(time).filter(Boolean).slice(0, 3),
    jamaat: Object.fromEntries(PRAYERS.map((p) => [p, time(b.jamaat?.[p])])),
    languages: (Array.isArray(b.languages) ? b.languages : []).filter((l) => l in LANGUAGE_NAMES),
    facilities: (Array.isArray(b.facilities) ? b.facilities : []).map((f) => str(f, 40)).filter(Boolean).slice(0, 12),
    updatedAt: Date.now(),
  };
  await q(
    `insert into masjid_profiles (masjid_id, profile, updated_by) values ($1, $2, $3)
     on conflict (masjid_id) do update set profile = excluded.profile, updated_by = excluded.updated_by, updated_at = now()`,
    [id, JSON.stringify(profile), a.user?.id ?? null],
  );
  await audit(a, 'profile.publish', id);
  return profile;
}

/** GET /api/masjid-profiles -> { [masjidId]: profile } for listed masjids. */
export async function listProfiles() {
  const rows = await q(`select p.masjid_id as id, p.profile from masjid_profiles p join masjids m on m.id = p.masjid_id where m.status = 'listed'`);
  return Object.fromEntries(rows.map((r) => [r.id, r.profile]));
}

export { masjidRole };
