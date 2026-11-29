// Picks the reference segments: start, middle and end of each file, about
// 100 s each (~5 min per file), with boundaries snapped to real pauses so no
// word is cut in half. Writes out/segments.json and listening clips to
// audio/ref-clips/<id>.<start|middle|end>.mp3.
//   node segments.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ffmpeg from 'ffmpeg-static';
import { AUDIO, FILES, OUT } from './files.mjs';

const LEN = 100;
const CLIPS = join(AUDIO, 'ref-clips');
mkdirSync(CLIPS, { recursive: true });

const all = {};
for (const f of FILES) {
  const vadFile = join(OUT, `${f.id}.vad.json`);
  if (!existsSync(vadFile)) continue;
  const { speech, duration } = JSON.parse(readFileSync(vadFile, 'utf8'));
  // Pause midpoints are the only places a segment may start or end.
  const cuts = [0, ...speech.slice(1).map((s, i) => (speech[i][1] + s[0]) / 2), duration];
  const near = (t) => cuts.reduce((best, c) => (Math.abs(c - t) < Math.abs(best - t) ? c : best), cuts[0]);
  const lastEnd = speech.at(-1)[1];
  const wants = { start: speech[0][0], middle: duration / 2 - LEN / 2, end: lastEnd - LEN };
  all[f.id] = {};
  for (const [name, a0] of Object.entries(wants)) {
    const a = +near(Math.max(0, a0)).toFixed(2);
    let b = +near(a + LEN).toFixed(2);
    if (b - a < LEN * 0.6) b = +Math.min(duration, a + LEN).toFixed(2);
    all[f.id][name] = [a, b];
    const clip = join(CLIPS, `${f.id}.${name}.mp3`);
    execFileSync(ffmpeg, ['-v', 'error', '-y', '-ss', String(a), '-to', String(b), '-i', join(AUDIO, `${f.id}.16k.wav`), '-c:a', 'libmp3lame', '-q:a', '4', clip]);
    console.log(`${f.id}.${name}: ${a}s - ${b}s (${(b - a).toFixed(0)} s)`);
  }
}
writeFileSync(join(OUT, 'segments.json'), JSON.stringify(all, null, 1));
