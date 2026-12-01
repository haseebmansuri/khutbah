// What masjids publish about themselves for the directory: Jumu'ah and jama'at times, imam,
// languages, facilities. Written from the mosque dashboard with the admin token (until mosque
// accounts arrive in Phase 2), read by everyone. Every field is checked: it reaches every visitor.
import { db } from './db.mjs';
import { LANGUAGE_NAMES } from './translate.mjs';

db.exec('create table if not exists masjid_profiles (masjid_id text primary key, json text not null, updated_at integer not null)');
const put = db.prepare('insert or replace into masjid_profiles (masjid_id, json, updated_at) values (?, ?, ?)');
const all = db.prepare('select masjid_id as id, json, updated_at as updatedAt from masjid_profiles');

const PRAYERS = ['fajr', 'zuhr', 'asr', 'maghrib', 'isha'];
const time = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** PUT /api/masjid-profiles/:id -> the stored profile, or {error}. */
export function putProfile(id, b) {
  if (!/^[\w-]{1,40}$/.test(id)) return { status: 400, error: 'bad masjid id' };
  const name = str(b?.name, 120);
  if (!name) return { status: 400, error: 'name is needed' };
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
  put.run(id, JSON.stringify(profile), profile.updatedAt);
  return { profile };
}

/** GET /api/masjid-profiles -> { [masjidId]: profile } */
export function listProfiles() {
  const out = {};
  for (const r of all.all()) {
    try {
      out[r.id] = JSON.parse(r.json);
    } catch {
      /* skip a damaged row */
    }
  }
  return out;
}
