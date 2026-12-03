// Builds the web app for GitHub Pages and publishes it on the gh-pages branch.
//   node scripts/deploy-pages.mjs            build + publish to https://<owner>.github.io/khutbah/
//   node scripts/deploy-pages.mjs --build    build only (into ../khutbah-pages-build)
// The hosted app has no demo server: it uses its built-in demo khutbah, reads the
// Qur'an and hadith data from the site itself, and translates the imam's own
// sentences only where a translator is reachable (see LOCAL-SETUP.md).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'app');
const BASE = process.env.KHUTBAH_BASE_URL ?? '/khutbah';
const OUT = join(ROOT, '..', 'khutbah-pages-build');
// Only npx needs a shell on Windows (it is a .cmd); git must not get one, or arguments with spaces split.
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' && cmd === 'npx', ...opts });

rmSync(OUT, { recursive: true, force: true });
run('npx', ['expo', 'export', '-p', 'web', '--output-dir', OUT], {
  cwd: APP,
  env: { ...process.env, KHUTBAH_BASE_URL: BASE, EXPO_PUBLIC_DATA_URL: `${BASE}/data/` },
});
// GitHub Pages: no Jekyll (Expo's files start with "_"), and every deep link
// (/khutbah/listen, /khutbah/quran/2, …) falls back to the app.
writeFileSync(join(OUT, '.nojekyll'), '');
copyFileSync(join(OUT, 'index.html'), join(OUT, '404.html'));
// The clickable design prototype, shared as /khutbah/demo/.
cpSync(join(ROOT, 'demo'), join(OUT, 'demo'), { recursive: true });
console.log(`built ${OUT} for ${BASE}/`);
if (process.argv.includes('--build')) process.exit(0);

// Publish: a fresh gh-pages commit (the site, not its history) in a temporary worktree.
const tree = mkdtempSync(join(tmpdir(), 'khutbah-pages-'));
rmSync(tree, { recursive: true, force: true });
const git = (...args) => run('git', args, { cwd: ROOT });
try {
  git('worktree', 'add', '--orphan', '-B', 'gh-pages', tree);
  cpSync(OUT, tree, { recursive: true });
  run('git', ['add', '-A'], { cwd: tree });
  run('git', ['commit', '-q', '-m', `Web app build for GitHub Pages (${new Date().toISOString().slice(0, 10)})`], { cwd: tree });
  run('git', ['push', '-f', 'origin', 'gh-pages'], { cwd: tree });
} finally {
  if (existsSync(tree)) git('worktree', 'remove', '--force', tree);
  // The local gh-pages branch is only a vehicle for the push; left behind, the next
  // `worktree add --orphan` refuses to run ("a branch named 'gh-pages' already exists").
  try {
    git('branch', '-D', 'gh-pages');
  } catch {
    /* not created */
  }
}
console.log(`published gh-pages (${readdirSync(OUT).length} entries)`);
