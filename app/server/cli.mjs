// Database commands (run from app/server; stop the server first when using PGlite):
//   node cli.mjs migrate            apply new migrations
//   node cli.mjs rollback [steps]   undo the last migration(s)
//   node cli.mjs status             which migrations are applied
//   node cli.mjs seed               load the OpenStreetMap masjid layer
//   node cli.mjs backup             write a backup now
//   node cli.mjs restore FILE       replace the PGlite database with a backup
//   node cli.mjs import-sqlite      copy Phase 1 data (translation memory, notes, broadcasts, timings) from data/khutbah.db
import './env.mjs';
import { existsSync, readFileSync, renameSync } from 'node:fs';

import { backupNow } from './backup.mjs';
import { connect, migrateDown, migrateUp, migrationStatus, PGLITE_DIR } from './pg.mjs';
import { store } from './store.mjs';

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'restore') {
  if (process.env.DATABASE_URL) throw new Error('restore is for PGlite; for hosted Postgres use the provider’s restore or pg_restore');
  if (!arg || !existsSync(arg)) throw new Error('usage: node cli.mjs restore FILE.tar.gz');
  if (existsSync(PGLITE_DIR)) renameSync(PGLITE_DIR, `${PGLITE_DIR}-before-restore-${Date.now()}`);
  const db = await connect({ loadDataDir: new Blob([readFileSync(arg)]) });
  const n = await db.query('select count(*)::int as n from masjids');
  console.log(`restored ${arg}: ${n[0].n} masjids`);
  await db.close();
  process.exit(0);
}

const db = await connect();
store.db = db;
try {
  if (cmd === 'migrate') console.log('applied:', await migrateUp(db));
  else if (cmd === 'rollback') console.log('rolled back:', await migrateDown(db, Number(arg) || 1));
  else if (cmd === 'status') console.table(await migrationStatus(db));
  else if (cmd === 'seed') {
    await migrateUp(db);
    const { seedDirectory } = await import('./directory.mjs');
    console.log('masjids loaded:', await seedDirectory());
  } else if (cmd === 'backup') console.log('written:', await backupNow(db));
  else if (cmd === 'import-sqlite') {
    await migrateUp(db);
    const { importSqlite } = await import('./import-sqlite.mjs');
    console.log(await importSqlite(db));
  } else console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n'));
} finally {
  await db.close();
}
