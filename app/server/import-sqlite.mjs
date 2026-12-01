// One-time move of the Phase 1 demo server's data from SQLite (data/khutbah.db) into Postgres:
// translation memory, khutbah notes, mosque broadcasts with their transcripts, and published
// timings. Safe to run twice (existing rows are kept). Diagnostics stay in SQLite.
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

import { normalizeArabic } from './arabic.mjs';
import { seedDirectory } from './directory.mjs';

const has = (lite, table) => !!lite.prepare(`select 1 from sqlite_master where type = 'table' and name = ?`).get(table);

export async function importSqlite(db, file = new URL('./data/khutbah.db', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')) {
  const lite = new DatabaseSync(file, { readOnly: true });
  const out = { translations: 0, notes: 0, sessions: 0, sentences: 0, profiles: 0 };
  await seedDirectory();
  const masjids = new Set((await db.query('select id from masjids')).map((r) => r.id));
  await db.tx(async (t) => {
    if (has(lite, 'translations'))
      // Rows whose key lost all its text (the old normaliser bug: 'Arabic:') are not carried over.
      for (const r of lite.prepare("select * from translations where src not like '%:'").all()) {
        const x = await t.query(
          `insert into translation_memory (src, lang, text, source, hits, created_at) values ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0)) on conflict do nothing returning 1`,
          [r.src, r.lang, r.text, r.source, r.hits, r.created_at],
        );
        out.translations += x.length;
      }
    if (has(lite, 'notes'))
      for (const r of lite.prepare('select * from notes').all()) {
        const x = await t.query(`insert into notes (key, lang, notes, created_at) values ($1, $2, $3, to_timestamp($4 / 1000.0)) on conflict do nothing returning 1`, [r.key, r.lang, r.json, r.created_at]);
        out.notes += x.length;
      }
    if (has(lite, 'live_sessions'))
      for (const r of lite.prepare('select * from live_sessions').all()) {
        // Phase 1 keys were never stored; an imported broadcast is ended, so its console can't rejoin.
        const x = await t.query(
          `insert into live_sessions (code, masjid_id, mosque, title, imam, languages, console_key_hash, started_at, ended_at)
           values ($1, $2, $3, $4, $5, $6, $7, to_timestamp($8 / 1000.0), to_timestamp($9 / 1000.0)) on conflict do nothing returning 1`,
          [r.code, masjids.has(r.masjid_id) ? r.masjid_id : null, r.mosque, r.title, r.imam, r.languages, createHash('sha256').update(`imported:${r.code}`).digest('hex'), r.started_at, r.ended_at ?? r.started_at],
        );
        out.sessions += x.length;
        if (!x.length || !r.transcript) continue;
        let segs = [];
        try {
          segs = JSON.parse(r.transcript);
        } catch {
          /* a damaged transcript is skipped */
        }
        for (const [i, s] of segs.entries()) {
          if (!s?.ar) continue;
          await t.query(
            `insert into transcript_segments (session_code, seq, at_seconds, ar, ar_norm, tr, verses, recited) values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing`,
            [r.code, s.id ?? i + 1, s.end ?? 0, s.ar, normalizeArabic(s.ar), JSON.stringify(s.tr ?? {}), s.verses ? JSON.stringify(s.verses) : null, s.recited === true],
          );
          out.sentences++;
        }
      }
    if (has(lite, 'masjid_profiles'))
      for (const r of lite.prepare('select * from masjid_profiles').all()) {
        if (!masjids.has(r.masjid_id)) continue;
        const x = await t.query(`insert into masjid_profiles (masjid_id, profile, updated_at) values ($1, $2, to_timestamp($3 / 1000.0)) on conflict do nothing returning 1`, [r.masjid_id, r.json, r.updated_at]);
        out.profiles += x.length;
      }
  });
  lite.close();
  return out;
}
