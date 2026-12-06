// Chrome built-in speech recognition (what the app uses today on the web).
//   node chrome/run.mjs [juma eid emotional]      full files, in real time, in parallel
//   node chrome/run.mjs --startup [runs=5]         startup delay breakdown
// Needs Google Chrome installed (branded Chrome carries the speech service).
// Writes out/chrome.<id>.json and out/chrome.startup.json.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { AUDIO, HERE, OUT, pick } from '../files.mjs';

// CHROME_LANG=ar-EG compares another Arabic locale (written to out/locale/<lang>.<id>.json).
const ONE = process.env.CHROME_LANG;
const LANG = ONE ? { juma: ONE, eid: ONE, emotional: ONE } : { juma: 'ar-SA', eid: 'ar-SA', emotional: process.env.EMOTIONAL_LANG ?? 'ar-SA' };
const args = process.argv.slice(2);

// Serve the harness and the audio on localhost (a secure context for the mic).
const TYPES = { '.html': 'text/html', '.wav': 'audio/wav', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/audio/') ? join(AUDIO, path.slice(7)) : path === '/search.json' ? join(HERE, '..', '..', 'app', 'public', 'data', 'quran', 'search.json') : join(HERE, 'chrome', path.slice(1));
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;

async function browser(extra = []) {
  return chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...extra] });
}

if (args[0] === '--startup') {
  const runs = Number(args[1] ?? 5);
  // A fake microphone that plays the Juma file (speech begins about 1.0 s in).
  const b = await browser([`--use-file-for-fake-audio-capture=${join(AUDIO, 'juma.48k.wav')}`]);
  const results = [];
  for (let i = 0; i < runs; i++) {
    const page = await (await b.newContext()).newPage();
    await page.goto(`${base}/harness.html`);
    results.push(await page.evaluate((o) => startup(o), { lang: 'ar-SA', searchUrl: `${base}/search.json` }));
    await page.context().close();
    console.log(JSON.stringify(results.at(-1)));
  }
  await b.close();
  writeFileSync(join(OUT, 'chrome.startup.json'), JSON.stringify({ firstSpeechInFile: JSON.parse(readFileSync(join(OUT, 'juma.vad.json'))).firstSpeech, runs: results }, null, 1));
} else {
  const files = pick(args);
  const b = await browser();
  await Promise.all(
    files.map(async (f) => {
      const page = await (await b.newContext()).newPage();
      const events = [];
      let lines = 0;
      await page.exposeFunction('__event', (e) => {
        events.push(e);
        if (e.type === 'line' && ++lines % 10 === 0) console.log(`${f.id}: ${lines} lines, t=${e.t}s`);
        if (e.type === 'error') console.log(`${f.id}: error ${e.error} at ${e.t}s`);
      });
      await page.goto(`${base}/harness.html`);
      const started = Date.now();
      await page.evaluate((o) => run(o), { wav: `/audio/${f.id}.48k.wav`, lang: LANG[f.id] ?? ONE ?? 'ar-SA' });
      if (ONE) mkdirSync(join(OUT, 'locale'), { recursive: true });
      writeFileSync(join(OUT, ONE ? `locale/${ONE}${process.env.RUN_TAG ?? ''}.${f.id}.json` : `chrome.${f.id}.json`), JSON.stringify({ provider: 'chrome', lang: LANG[f.id] ?? ONE ?? 'ar-SA', file: f.id, wallSeconds: (Date.now() - started) / 1000, events }, null, 1));
      console.log(`${f.id}: done, ${lines} lines`);
      await page.context().close();
    }),
  );
  await b.close();
}
server.close();
