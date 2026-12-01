// Anonymous diagnostics only (telemetry.mjs) live in SQLite (node:sqlite, built into Node 22+):
// high-volume, short-lived (90 days), and never mosque or account data. Everything else is in
// Postgres (pg.mjs, store.mjs). Stored in server/data/khutbah.db (git-ignored), or KHUTBAH_DB.
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const dir = new URL('./data/', import.meta.url);
mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(process.env.KHUTBAH_DB || new URL('khutbah.db', dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
