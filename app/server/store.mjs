// The open database (pg.mjs), shared by every module, plus the translation memory, khutbah notes
// and the audit log.
//   * Translation memory: khutbahs repeat the same formulas every week and every listener in a
//     mosque hears the same sentence, so each is translated by the model once, then served from here.
//   * Notes: a khutbah's summary and lessons, made once per transcript and language.
import { createHash } from 'node:crypto';

export const store = { db: null };
export const q = (sql, params) => store.db.query(sql, params);
export const one = async (sql, params) => (await store.db.query(sql, params))[0] ?? null;
export const tx = (fn) => store.db.tx(fn);

export async function recall(src, lang) {
  return one('update translation_memory set hits = hits + 1 where src = $1 and lang = $2 returning text, source', [src, lang]);
}

export async function remember(src, lang, text, source) {
  if (!src || !text) return;
  await q(
    `insert into translation_memory (src, lang, text, source) values ($1, $2, $3, $4)
     on conflict (src, lang) do update set text = excluded.text, source = excluded.source`,
    [src, lang, text, source],
  );
}

export const notesKey = (lines, lang) => createHash('sha256').update(JSON.stringify([lang, lines])).digest('hex');
export async function recallNotes(key) {
  return (await one('select notes from notes where key = $1', [key]))?.notes ?? null;
}
export async function rememberNotes(key, lang, notes) {
  await q('insert into notes (key, lang, notes) values ($1, $2, $3) on conflict (key) do update set notes = excluded.notes', [key, lang, JSON.stringify(notes)]);
}

export async function stats() {
  const r = await one('select count(*)::int as n, coalesce(sum(hits), 0)::int as hits from translation_memory');
  return r ?? { n: 0, hits: 0 };
}

/** Records who changed what. `who` is the caller (auth.mjs actor) or null for the system. */
export async function audit(who, action, entity, detail) {
  await q('insert into audit_log (user_id, actor, action, entity, detail) values ($1, $2, $3, $4, $5)', [
    who?.user?.id ?? null,
    who ? who.kind : 'system',
    action,
    entity ?? null,
    detail ? JSON.stringify(detail) : null,
  ]);
}
