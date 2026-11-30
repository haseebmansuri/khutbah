// Serves the GitHub Pages build exactly like GitHub Pages does: under /khutbah/,
// with 404.html (the app) for any path that isn't a file. Use it to test the
// live site's behaviour locally (the sub-path is where some bugs only show).
//   node scripts/deploy-pages.mjs --build      (from the repo root, makes ../khutbah-pages-build)
//   node chrome/serve-pages.mjs [port=8095]    then open http://localhost:8095/khutbah/
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = resolve(process.env.PAGES_DIR ?? join(fileURLToPath(new URL('../../../..', import.meta.url)), 'khutbah-pages-build'));
const BASE = '/khutbah/';
const port = Number(process.argv[2] ?? 8095);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.startsWith(BASE) ? resolve(DIR, normalize(path.slice(BASE.length))) : null;
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file || !file.startsWith(DIR) || !existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/html' });
    return createReadStream(join(DIR, '404.html')).on('error', () => res.end('build missing')).pipe(res);
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).on('error', () => res.end()).pipe(res);
}).listen(port, () => console.log(`GitHub Pages copy: http://localhost:${port}/khutbah/  (from ${DIR})`));
