// Step 1: decode each MP3 into
//   audio/<id>.16k.wav  16 kHz mono s16le (Whisper, Soniox, Speechmatics, Gemini)
//   audio/<id>.48k.wav  48 kHz mono s16le (Chrome fake microphone)
// and map speech vs silence (vad.mjs, threshold set per file) so latency can be
// measured from when the imam actually starts or stops talking.
//   node prep.mjs [juma eid emotional]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ffmpeg from 'ffmpeg-static';
import { AUDIO, OUT, pick } from './files.mjs';
import { speechMap } from './vad.mjs';

mkdirSync(AUDIO, { recursive: true });
mkdirSync(OUT, { recursive: true });

for (const f of pick(process.argv.slice(2))) {
  if (!existsSync(f.src)) {
    console.log(`skip ${f.id}: ${f.src} not found`);
    continue;
  }
  for (const rate of [16000, 48000]) {
    const out = join(AUDIO, `${f.id}.${rate / 1000}k.wav`);
    if (!existsSync(out)) execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', f.src, '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', out]);
  }
  const m = speechMap(join(AUDIO, `${f.id}.16k.wav`));
  const talk = m.speech.reduce((n, [a, b]) => n + b - a, 0);
  const meta = { id: f.id, src: f.src, duration: m.duration, firstSpeech: m.speech[0]?.[0] ?? 0, speechSeconds: +talk.toFixed(1), floorDb: m.floorDb, thresholdDb: m.thresholdDb, speech: m.speech };
  writeFileSync(join(OUT, `${f.id}.vad.json`), JSON.stringify(meta, null, 1));
  console.log(`${f.id}: ${(m.duration / 60).toFixed(1)} min, speech ${(talk / 60).toFixed(1)} min, first speech at ${meta.firstSpeech}s, ${m.speech.length} speech runs (threshold ${m.thresholdDb} dB)`);
}
