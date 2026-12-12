// The central database: PostgreSQL (+ pgvector).
//   * DATABASE_URL set (production, any managed Postgres): the `pg` driver with a small pool.
//     SSL and the rest come from the URL (e.g. ?sslmode=require). Needs the pgvector extension:
//     the first migration runs `create extension if not exists vector` (Neon, Supabase and most
//     hosts allow it for the database owner; elsewhere run it once as an admin).
//   * Not set (local development and tests): PGlite, the same PostgreSQL compiled to WebAssembly,
//     stored in server/data/pg (or PGLITE_DIR; 'memory://' keeps it in memory, for tests).
// Both expose the same small interface: query(sql, params) -> rows, exec(sql), tx(fn), close().
// Migrations live in server/migrations as NNN_name.up.sql / NNN_name.down.sql.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIGRATIONS = fileURLToPath(new URL('./migrations/', import.meta.url));
export const PGLITE_DIR = process.env.PGLITE_DIR || fileURLToPath(new URL('./data/pg', import.meta.url));

/** Opens the database. Options: { url, dir } override DATABASE_URL / PGLITE_DIR. */
export async function connect({ url = process.env.DATABASE_URL, dir = PGLITE_DIR, loadDataDir } = {}) {
  if (url) {
    const { default: pg } = await import('pg');
    // Free hosted Postgres (Neon) suspends after 5 idle minutes and drops its connections. Idle
    // connections are closed after 10 s, so the pool never hands out one the database has dropped,
    // and the first query after a pause opens a fresh one; that may wait while the database wakes
    // (a few seconds), hence the generous connect timeout.
    const pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.PG_POOL ?? 10),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 20_000,
      keepAlive: true,
    });
    pool.on('error', (e) => console.error(JSON.stringify({ level: 'error', msg: 'postgres pool', error: e.message })));
    const wrap = (c) => ({ query: (sql, params) => c.query(sql, params).then((r) => r.rows), exec: (sql) => c.query(sql).then(() => undefined) });
    return {
      kind: 'postgres',
      ...wrap(pool),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query('begin');
          const out = await fn(wrap(c));
          await c.query('commit');
          return out;
        } catch (e) {
          await c.query('rollback').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { vector } = await import('@electric-sql/pglite-pgvector');
  if (!dir.startsWith('memory://')) mkdirSync(dir, { recursive: true });
  const db = await PGlite.create({ dataDir: dir, extensions: { vector }, ...(loadDataDir ? { loadDataDir } : {}) });
  const wrap = (c) => ({ query: (sql, params) => c.query(sql, params).then((r) => r.rows), exec: (sql) => c.exec(sql).then(() => undefined) });
  return {
    kind: 'pglite',
    ...wrap(db),
    tx: (fn) => db.transaction((t) => fn(wrap(t))),
    close: () => db.close(),
    /** A gzipped copy of the whole database (PGlite only): see backup.mjs. */
    dump: () => db.dumpDataDir('gzip'),
  };
}

function migrationFiles() {
  const out = new Map();
  for (const f of readdirSync(MIGRATIONS)) {
    const m = f.match(/^(\d{3}_[\w-]+)\.(up|down)\.sql$/);
    if (m) out.set(m[1], { ...out.get(m[1]), [m[2]]: readFileSync(MIGRATIONS + f, 'utf8') });
  }
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([version, sql]) => ({ version, ...sql }));
}

async function applied(db) {
  await db.exec('create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())');
  return (await db.query('select version from schema_migrations order by version')).map((r) => r.version);
}

/** Applies every migration not yet applied, each in its own transaction. Returns the versions applied. */
export async function migrateUp(db) {
  const done = new Set(await applied(db));
  const ran = [];
  for (const m of migrationFiles()) {
    if (done.has(m.version)) continue;
    if (!m.up) throw new Error(`migration ${m.version} has no .up.sql`);
    await db.tx(async (t) => {
      await t.exec(m.up);
      await t.query('insert into schema_migrations (version) values ($1)', [m.version]);
    });
    ran.push(m.version);
  }
  return ran;
}

/** Rolls back the last `steps` migrations (newest first). Returns the versions rolled back. */
export async function migrateDown(db, steps = 1) {
  const files = new Map(migrationFiles().map((m) => [m.version, m]));
  const done = (await applied(db)).reverse().slice(0, steps);
  for (const version of done) {
    const m = files.get(version);
    if (!m?.down) throw new Error(`migration ${version} has no .down.sql`);
    await db.tx(async (t) => {
      await t.exec(m.down);
      await t.query('delete from schema_migrations where version = $1', [version]);
    });
  }
  return done;
}

export async function migrationStatus(db) {
  const done = new Set(await applied(db));
  return migrationFiles().map((m) => ({ version: m.version, applied: done.has(m.version) }));
}
