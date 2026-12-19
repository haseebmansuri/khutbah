// Crowd test: the Friday khutbah reference clips with a masjid crowd mixed in, at four distances from the
// loudspeaker, scored against the reference text.
//   node noise-bench.mjs make                 build the noisy recordings (audio/n-*.wav)
//   node noise-bench.mjs speechmatics         stream them to Speechmatics (2 at a time; free tier allows 2)
//   node noise-bench.mjs score                word error rate per condition for every engine that has run
// Chrome (the phone recogniser): node chrome/run.mjs n-juma.start.clean n-juma.start.middle …
// The crowd is 7 other speakers (Eid khutbah and a bayan, at different places) plus fan hum, made to sound
// like a hall. The imam's voice goes through a loudspeaker-and-hall effect for every condition but "clean".
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeArabic } from './appmatch.mjs';
import { AUDIO, HERE, OUT } from './files.mjs';
import { readWav16 } from './vad.mjs';

const CLIPS = { 'juma.start': [0, 99.15], 'juma.middle': [148.05, 247.53], 'juma.end': [305.49, 398.64] };
// SNR in dB of the imam (after the hall) over the crowd. null = original recording.
// "hall": fans, air conditioning and a low unintelligible murmur (people sit silent during the khutbah).
// "talk": 7 people talking out loud near the phone, to see whether their words get written down.
export const CONDITIONS = {
  clean: { snr: null, note: 'original recording' },
  near: { snr: 15, hall: 'light', noise: 'hall', note: 'phone next to the loudspeaker, hall noise quiet' },
  middle: { snr: 5, hall: 'light', noise: 'hall', note: 'phone in the middle of the hall' },
  back: { snr: 0, hall: 'heavy', noise: 'hall', note: 'phone at the back, noise as loud as the imam, strong echo' },
  talk15: { snr: 15, hall: 'light', noise: 'talk', note: 'people talking near the phone, imam much louder' },
  talk5: { snr: 5, hall: 'light', noise: 'talk', note: 'people talking near the phone' },
  talk0: { snr: 0, hall: 'heavy', noise: 'talk', note: 'people talking as loud as the imam' },
};
const HALL = {
  light: 'highpass=f=150,lowpass=f=6000,aecho=0.8:0.7:45|110|190:0.35|0.22|0.12',
  heavy: 'highpass=f=200,lowpass=f=5000,aecho=0.8:0.8:50|120|210|330|480:0.5|0.38|0.28|0.2|0.13',
};
const ids = () => Object.keys(CLIPS).flatMap((c) => Object.keys(CONDITIONS).map((k) => `n-${c}.${k}`));
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const tmp = (n) => join(AUDIO, `_tmp.${n}.wav`);

function writeWav16(path, x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i]))), 44 + i * 2);
  writeFileSync(path, b);
}
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

function make() {
  for (const [clip, [a, b]] of Object.entries(CLIPS)) {
    const len = b - a;
    ff('-ss', `${a}`, '-t', `${len}`, '-i', join(AUDIO, 'juma.16k.wav'), '-ac', '1', '-ar', '16000', tmp('clean'));
    // Crowd: 7 talkers at different points of two other recordings, quieter ones further away, plus fan hum.
    const talkers = [['eid', 40, 1], ['eid', 210, 0.8], ['eid', 380, 0.6], ['emotional', 120, 1], ['emotional', 520, 0.8], ['emotional', 940, 0.7], ['emotional', 1300, 0.5]];
    const inputs = talkers.flatMap(([f, s]) => ['-ss', `${s}`, '-t', `${len}`, '-i', join(AUDIO, `${f}.16k.wav`)]);
    const vols = talkers.map(([, , v], i) => `[${i}:a]volume=${v},adelay=${i * 370}|${i * 370}[t${i}]`).join(';');
    const fan = `anoisesrc=color=pink:amplitude=0.05:duration=${len}:sample_rate=16000,lowpass=f=900[fan]`;
    const mix = `${talkers.map((_, i) => `[t${i}]`).join('')}[fan]amix=inputs=${talkers.length + 1}:normalize=0,${HALL.heavy}[out]`;
    ff(...inputs, '-filter_complex', `${vols};${fan};${mix}`, '-map', '[out]', '-ac', '1', '-ar', '16000', '-t', `${len}`, tmp('talk'));
    // Hall: fan (pink) and air conditioning (brown) noise with the talkers as a far, muffled murmur.
    const murmur = talkers.map(([, , v], i) => `[${i}:a]volume=${v * 0.35},adelay=${i * 370}|${i * 370}[m${i}]`).join(';');
    const ac = `anoisesrc=color=pink:amplitude=0.08:duration=${len}:sample_rate=16000,lowpass=f=1500[fan];anoisesrc=color=brown:amplitude=0.12:duration=${len}:sample_rate=16000[ac]`;
    const hallMix = `${talkers.map((_, i) => `[m${i}]`).join('')}amix=inputs=${talkers.length}:normalize=0,lowpass=f=700,${HALL.heavy}[mur];[mur][fan][ac]amix=inputs=3:normalize=0[out]`;
    ff(...inputs, '-filter_complex', `${murmur};${ac};${hallMix}`, '-map', '[out]', '-ac', '1', '-ar', '16000', '-t', `${len}`, tmp('hall'));
    for (const h of Object.keys(HALL)) ff('-i', tmp('clean'), '-af', HALL[h], '-ac', '1', '-ar', '16000', tmp(h));
    const noises = { talk: readWav16(tmp('talk')).samples, hall: readWav16(tmp('hall')).samples };
    for (const [k, c] of Object.entries(CONDITIONS)) {
      const crowd = noises[c.noise] ?? [];
      if (existsSync(join(AUDIO, `n-${clip}.${k}.16k.wav`))) continue;
      const voice = readWav16(tmp(c.snr === null ? 'clean' : c.hall)).samples;
      const out = Float64Array.from(voice);
      if (c.snr !== null) {
        const g = rms(voice) / (rms(crowd) * 10 ** (c.snr / 20));
        for (let i = 0; i < out.length; i++) out[i] += (crowd[i] ?? 0) * g;
      }
      const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      if (peak > 32000) for (let i = 0; i < out.length; i++) out[i] *= 32000 / peak;
      const id = `n-${clip}.${k}`;
      writeWav16(join(AUDIO, `${id}.16k.wav`), out);
      ff('-i', join(AUDIO, `${id}.16k.wav`), '-ar', '48000', join(AUDIO, `${id}.48k.wav`));
      console.log(`made ${id}`);
    }
  }
}

async function speechmatics() {
  const { speechmatics: run } = await import('./providers/speechmatics.mjs');
  const tag = process.env.SPEECHMATICS_VOLUME ? 'speechmatics-filter' : 'speechmatics';
  const only = process.argv.slice(3);
  const todo = ids().filter((id) => (!only.length || only.some((o) => id.endsWith('.' + o))) && !existsSync(join(OUT, `${tag}.${id}.json`)));
  const worker = async () => {
    for (let id; (id = todo.shift()); ) {
      console.log(`speechmatics ${id}…`);
      const r = await run(id, 'ar').catch((e) => ({ error: e.message }));
      console.log(`speechmatics ${id}: ${r.error ?? r.skipped ?? 'done'}`);
    }
  };
  await Promise.all([worker(), worker()]);
}

// Spelling variants a reader doesn't notice count as the same word: hamza on alif, ta marbuta, alif maqsura.
const spell = (t) => t.replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const words = (t) => normalizeArabic(spell(t)).split(' ').filter(Boolean).map(spell);
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const refWords = (clip) =>
  words(readFileSync(join(HERE, 'refs', `${clip}.txt`), 'utf8').split(/\r?\n/).filter((l) => !l.startsWith('#')).join(' ').replace(/\[[^\]]*\]/g, ' '));
const hypText = (j) => (j.events ?? []).filter((e) => e.type === 'line').map((e) => e.text).join(' ');

function score() {
  const rows = [];
  for (const engine of ['chrome', 'speechmatics', 'speechmatics-filter', 'cohere-int8']) {
    for (const k of Object.keys(CONDITIONS)) {
      let err = 0, n = 0, runs = 0;
      for (const clip of Object.keys(CLIPS)) {
        const f = join(OUT, `${engine}.n-${clip}.${k}.json`);
        if (!existsSync(f)) continue;
        const j = JSON.parse(readFileSync(f, 'utf8'));
        const ref = refWords(clip);
        err += editDistance(ref, words(j.text ?? hypText(j)));
        n += ref.length;
        runs++;
      }
      if (runs) rows.push({ engine, condition: k, clips: runs, wer: +(err / n).toFixed(3), correct: Math.max(0, Math.round((1 - err / n) * 100)) });
    }
  }
  writeFileSync(join(OUT, 'noise-bench.json'), JSON.stringify(rows, null, 1));
  console.table(rows);
}

const cmd = process.argv[2];
if (cmd === 'make') make();
else if (cmd === 'speechmatics') await speechmatics();
else if (cmd === 'score') score();
else console.log('make | speechmatics | score');
