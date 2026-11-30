// The server's database (SQLite, built into Node 22+ as node:sqlite).
// Where it helps:
//   * Translation memory. Khutbahs repeat the same formulas every week
//     (khutbat al-hajah, du'as, closing lines) and every listener in a mosque
//     hears the same sentence, so each is translated by the model once and then
//     served from here: instant and free.
//   * Notes. A khutbah's summary and lessons are made once per transcript and language.
// Stored in server/data/khutbah.db (git-ignored). Nothing personal is stored:
// only khutbah text and its translations.
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const dir = new URL('./data/', import.meta.url);
mkdirSync(dir, { recursive: true });
// KHUTBAH_DB lets a host put the database on a persistent disk.
export const db = new DatabaseSync(process.env.KHUTBAH_DB || new URL('khutbah.db', dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
db.exec(`
  create table if not exists translations (
    src text not null, lang text not null, text text not null,
    source text not null, hits integer not null default 0, created_at integer not null,
    primary key (src, lang)
  );
  create table if not exists notes (
    key text primary key, lang text not null, json text not null, created_at integer not null
  );
`);

const getT = db.prepare('select text, source from translations where src = ? and lang = ?');
const hitT = db.prepare('update translations set hits = hits + 1 where src = ? and lang = ?');
const putT = db.prepare('insert or replace into translations (src, lang, text, source, hits, created_at) values (?, ?, ?, ?, 0, ?)');
const getN = db.prepare('select json from notes where key = ?');
const putN = db.prepare('insert or replace into notes (key, lang, json, created_at) values (?, ?, ?, ?)');
const countT = db.prepare('select count(*) as n, coalesce(sum(hits), 0) as hits from translations');

export function recall(src, lang) {
  const row = getT.get(src, lang);
  if (row) hitT.run(src, lang);
  return row ?? null;
}

export function remember(src, lang, text, source) {
  if (src && text) putT.run(src, lang, text, source, Date.now());
}

export const notesKey = (lines, lang) => createHash('sha256').update(JSON.stringify([lang, lines])).digest('hex');
export const recallNotes = (key) => {
  const row = getN.get(key);
  return row ? JSON.parse(row.json) : null;
};
export const rememberNotes = (key, lang, notes) => putN.run(key, lang, JSON.stringify(notes), Date.now());

export const stats = () => countT.get();
