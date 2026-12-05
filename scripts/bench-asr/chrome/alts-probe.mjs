// Does Chrome's speech recognition give more than one guess per sentence for Arabic (maxAlternatives)?
// If it does, a khutbah language model could pick the likeliest guess.
//   node chrome/alts-probe.mjs [seconds=90] [file=juma.48k.wav]
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SECONDS = Number(process.argv[2] ?? 90);
const FILE = join(HERE, '..', 'audio', process.argv[3] ?? 'juma.48k.wav');
const PAGE = `<!doctype html><meta charset="utf-8"><script>
window.finals = [];
const R = window.SpeechRecognition || window.webkitSpeechRecognition;
function begin() {
  const r = new R();
  r.lang = 'ar-SA'; r.continuous = true; r.interimResults = false; r.maxAlternatives = 5;
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) window.finals.push([...res].map((a) => ({ t: a.transcript, c: a.confidence })));
    }
  };
  r.onend = () => setTimeout(begin, 50);
  r.start();
}
begin();
</script>`;
const server = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${FILE}`] });
const page = await (await b.newContext({ permissions: ['microphone'] })).newPage();
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(SECONDS * 1000);
const finals = await page.evaluate(() => window.finals);
await b.close();
server.close();
const counts = finals.map((f) => f.length);
console.log(JSON.stringify({ finals: finals.length, alternatives: counts, withMoreThanOne: counts.filter((n) => n > 1).length }));
for (const f of finals.filter((f) => f.length > 1).slice(0, 5)) console.log(f.map((a) => `${a.c?.toFixed(2)} ${a.t}`).join('\n  | '));
