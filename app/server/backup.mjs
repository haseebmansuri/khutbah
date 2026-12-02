// Backups.
//   * Hosted Postgres (DATABASE_URL): the provider's daily backups and point-in-time recovery are
//     the backup (Supabase and Neon both have them). `node cli.mjs backup` also runs pg_dump when
//     it is installed, for an extra copy.
//   * PGlite (local / single server): the running server writes a gzipped copy of the whole
//     database to server/data/backups (or BACKUP_DIR) once a day and keeps the last 7
//     (BACKUP_KEEP). `node cli.mjs restore FILE` puts one back (with the server stopped).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { logError } from './http.mjs';

export const BACKUP_DIR = process.env.BACKUP_DIR || fileURLToPath(new URL('./data/backups', import.meta.url));
const KEEP = Number(process.env.BACKUP_KEEP ?? 7);
const DAY = 86400_000;

const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);

export function listBackups(dir = BACKUP_DIR) {
  try {
    return readdirSync(dir)
      .filter((f) => /^khutbah-.*\.(tar\.gz|dump)$/.test(f))
      .map((f) => ({ file: join(dir, f), at: statSync(join(dir, f)).mtimeMs }))
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** One backup now. Returns the file written. */
export async function backupNow(db, dir = BACKUP_DIR) {
  mkdirSync(dir, { recursive: true });
  if (db.kind === 'pglite') {
    const blob = await db.dump();
    const file = join(dir, `khutbah-${stamp()}.tar.gz`);
    writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
    for (const old of listBackups(dir).slice(KEEP)) rmSync(old.file, { force: true });
    return file;
  }
  const file = join(dir, `khutbah-${stamp()}.dump`);
  // The password goes in PGPASSWORD, not on the command line, where any user of the machine
  // could read it in the process list.
  const url = new URL(process.env.DATABASE_URL);
  const password = decodeURIComponent(url.password);
  url.password = '';
  const r = spawnSync('pg_dump', ['--format=custom', `--file=${file}`, `--dbname=${url.href}`], {
    stdio: 'inherit',
    env: { ...process.env, ...(password ? { PGPASSWORD: password } : {}) },
  });
  if (r.error || r.status !== 0) throw new Error('pg_dump is not installed or failed; rely on the provider’s backups');
  return file;
}

/** For PGlite: a backup at start-up when the last one is over a day old, then every day. */
export function scheduleBackups(db) {
  if (db.kind !== 'pglite' || process.env.BACKUPS === 'off') return;
  const run = () => backupNow(db).catch((e) => logError('backup', e));
  const last = listBackups()[0]?.at ?? 0;
  setTimeout(run, Math.max(0, last + DAY - Date.now()) + 5_000).unref?.();
  setInterval(run, DAY).unref?.();
}
