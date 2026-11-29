// Shared pieces for the streaming providers: keys from app/.env (never printed),
// real-time audio pacing, and the event log every scorer reads.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERE, OUT } from '../files.mjs';
import { readWav16 } from '../vad.mjs';

const ENV_FILE = join(HERE, '..', '..', 'app', '.env');

/** Reads one key from app/.env (or the environment). Returns null when missing; the value is never logged. */
export function key(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync(ENV_FILE)) return null;
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, '') || null;
  }
  return null;
}

/** Strips anything that looks like a credential from text before it is logged or saved. */
export const redact = (s) => String(s).replace(/(key|token|jwt|authorization|bearer)([=:\s"]+)[\w.\-]{8,}/gi, '$1$2<redacted>');

/** 16 kHz mono s16le samples for a file id. */
export const pcm16 = (id) => readWav16(join(HERE, 'audio', `${id}.16k.wav`)).samples;

/**
 * Sends audio in `chunkMs` pieces at real-time speed (drift-corrected), the
 * way a phone microphone would. `send(buf, i)` gets each chunk as a Buffer.
 */
export async function paceAudio(samples, send, { chunkMs = 100, rate = 16000, onTime, onStart } = {}) {
  const per = (rate * chunkMs) / 1000;
  const t0 = performance.now();
  onStart?.(t0);
  for (let i = 0, k = 0; i < samples.length; i += per, k++) {
    const due = t0 + k * chunkMs;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const s = samples.subarray(i, i + per);
    await send(Buffer.from(s.buffer, s.byteOffset, s.byteLength), k);
    onTime?.((k * chunkMs) / 1000);
  }
  return t0;
}

/** Event log with times in seconds from audio second 0. */
export function recorder(provider, file, meta = {}) {
  const events = [];
  let t0 = null;
  return {
    events,
    setStart: (t) => (t0 = t),
    ev(type, extra = {}) {
      const t = t0 === null ? 0 : (performance.now() - t0) / 1000;
      events.push({ type, t: +t.toFixed(3), ...extra });
    },
    save(extra = {}) {
      writeFileSync(join(OUT, `${provider}.${file}.json`), JSON.stringify({ provider, file, ...meta, ...extra, events }, null, 1));
    },
  };
}

export async function timed(fn) {
  const a = performance.now();
  const value = await fn();
  return { value, ms: +(performance.now() - a).toFixed(1) };
}
