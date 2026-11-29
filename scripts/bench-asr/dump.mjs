// Prints each provider's text inside each reference segment, for drafting refs.
//   node dump.mjs juma
import { readFileSync, existsSync } from 'node:fs';
const id = process.argv[2];
const seg = JSON.parse(readFileSync('out/segments.json', 'utf8'))[id];
const chrome = existsSync(`out/chrome.${id}.json`) ? JSON.parse(readFileSync(`out/chrome.${id}.json`, 'utf8')).events.filter((e) => e.type === 'line') : [];
const wh = existsSync(`out/whisper.${id}.json`) ? JSON.parse(readFileSync(`out/whisper.${id}.json`, 'utf8')).segments : [];
for (const [name, [a, b]] of Object.entries(seg)) {
  console.log(`\n==== ${id}.${name} ${a}-${b}`);
  console.log('-- chrome (t = line closed)');
  chrome.filter((l) => l.t - 1.3 >= a && l.t - 1.3 < b + 0.5).forEach((l) => console.log(`[${l.t.toFixed(1)}] ${l.text}`));
  console.log('-- whisper (start-end)');
  wh.filter((s) => (s.start + s.end) / 2 >= a && (s.start + s.end) / 2 < b).forEach((s) => console.log(`[${s.start.toFixed(1)}-${s.end.toFixed(1)}] ${s.text}`));
}
