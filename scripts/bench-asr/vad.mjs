// Energy-based speech/silence map with a per-file threshold: frames of 20 ms,
// threshold halfway between the 10th and 95th percentile of frame loudness.
import { readFileSync } from 'node:fs';

export function readWav16(path) {
  const b = readFileSync(path);
  let o = 12, dataOff = 0, dataLen = 0, rate = 16000;
  while (o < b.length - 8) {
    const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(o + 12);
    if (id === 'data') { dataOff = o + 8; dataLen = Math.min(len, b.length - o - 8); break; }
    o += 8 + len + (len & 1);
  }
  return { rate, samples: new Int16Array(b.buffer, b.byteOffset + dataOff, dataLen >> 1) };
}

export function speechMap(path, { frameMs = 20, minSilence = 0.4, minSpeech = 0.15 } = {}) {
  const { rate, samples } = readWav16(path);
  const n = Math.floor((rate * frameMs) / 1000);
  const db = [];
  for (let i = 0; i + n <= samples.length; i += n) {
    let s = 0;
    for (let j = i; j < i + n; j++) s += samples[j] * samples[j];
    db.push(10 * Math.log10(s / n / 32768 / 32768 + 1e-12));
  }
  const sorted = [...db].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const peak = sorted[Math.floor(sorted.length * 0.95)];
  // Halfway between the quiet and loud levels adapts to gated, noisy and compressed recordings.
  const thr = (floor + peak) / 2;
  const dt = frameMs / 1000;
  const speech = [];
  let start = null, quiet = 0;
  db.forEach((v, i) => {
    const t = i * dt;
    if (v >= thr) {
      if (start === null) start = t;
      quiet = 0;
    } else if (start !== null) {
      quiet += dt;
      if (quiet >= minSilence) {
        const end = t - quiet + dt;
        if (end - start >= minSpeech) speech.push([+start.toFixed(2), +end.toFixed(2)]);
        start = null; quiet = 0;
      }
    }
  });
  if (start !== null) speech.push([+start.toFixed(2), +(db.length * dt).toFixed(2)]);
  return { duration: +(db.length * dt).toFixed(2), floorDb: +floor.toFixed(1), thresholdDb: +thr.toFixed(1), speech };
}
