import { Platform } from 'react-native';

import { API_URL } from '@/lib/config';

// "Accurate words" for the imam's console: the microphone recorded at 16 kHz and cut into pieces of
// 22 to 30 seconds at the imam's pauses, for the free recogniser on the khutbah server
// (app/asr/cohere_server.py via POST /api/asr). The recogniser needs pieces this long: on 12 s
// pieces it invents text (scripts/bench-asr, 6 Dec 2026). Cutting at a pause keeps words whole.

const SR = 16000;
const CHUNK = SR / 10; // 100 ms
/** Earliest cut: the recogniser is reliable from here (12 s pieces made it invent text). */
const MIN_PIECE_S = 22;
/** Latest cut, at the quietest moment of the last 6 s if the imam never paused. The model takes 30 s at a time:
 * longer audio is split inside it, and the short leftover lost words (masjid1, 6 Dec). */
const MAX_PIECE_S = 30;
/** A pause: this many quiet 100 ms chunks in a row. */
const PAUSE_CHUNKS = 4;
/** The last piece when stopping is sent only if it is at least this long. */
const MIN_TAIL_S = 3;
const TIMEOUT_MS = 60_000;

export type Piece = { pcm: Int16Array; seconds: number; endedAt: number };
export type Stop = () => void;

export const accurateSupported = () =>
  Platform.OS === 'web' && typeof AudioWorkletNode !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

// Runs on the audio thread: hands over the microphone in 100 ms blocks.
const WORKLET = `
class KhutbahTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${CHUNK}); this.n = 0; this.size = ${CHUNK}; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.size) { this.port.postMessage(this.buf); this.buf = new Float32Array(this.size); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('khutbah-tap', KhutbahTap);
`;

/** Average-then-pick resampling to 16 kHz, for browsers that would not open a 16 kHz audio context. */
function to16k(x: Float32Array, rate: number): Float32Array {
  if (rate === SR) return x;
  const ratio = rate / SR;
  const out = new Float32Array(Math.floor(x.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(x.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += x[j];
    out[i] = b > a ? s / (b - a) : x[a] ?? 0;
  }
  return out;
}

const rms = (x: Float32Array) => {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / Math.max(1, x.length));
};

function toPcm(chunks: Float32Array[]): Int16Array {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Int16Array(n);
  let o = 0;
  for (const c of chunks) for (const v of c) out[o++] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  return out;
}

/**
 * Opens the microphone and hands over 16 kHz audio in blocks of about 100 ms until stopped. `error` is
 * called once if the microphone can't be opened or the browser can't record; nothing is recorded then.
 * `ended` is called if the microphone stops by itself later (iPhone: screen locked, app switched, a call).
 */
export function openMic16k(onBlock: (block: Float32Array) => void, error: (message: string) => void, ended?: () => void): Stop {
  let stopped = false;
  let teardown: (() => void) | null = null;
  (async () => {
    let stream: MediaStream;
    try {
      // Noise suppression is off: it usually removes parts of the words a recogniser needs.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    } catch {
      return error('The microphone could not be opened.');
    }
    if (stopped) return stream.getTracks().forEach((tr) => tr.stop());
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ sampleRate: SR });
    } catch {
      ctx = new AudioContext();
    }
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(ctx, 'khutbah-tap');
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (!stopped) onBlock(to16k(e.data, ctx.sampleRate));
      };
      ctx.createMediaStreamSource(stream).connect(node);
      await ctx.resume().catch(() => {});
      // iPhone pauses the audio for a call, Siri or another app's sound ("interrupted"): carry on after it.
      const wake = () => {
        if (!stopped && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
      };
      ctx.onstatechange = () => setTimeout(wake, 300);
      const onVisible = () => document.visibilityState === 'visible' && wake();
      document.addEventListener('visibilitychange', onVisible);
      // The microphone itself ended (screen locked, app switched): the caller opens a new one.
      const track = stream.getAudioTracks()[0];
      if (track) track.onended = () => !stopped && ended?.();
      teardown = () => {
        node.port.onmessage = null;
        ctx.onstatechange = null;
        if (track) track.onended = null;
        document.removeEventListener('visibilitychange', onVisible);
        stream.getTracks().forEach((tr) => tr.stop());
        ctx.close().catch(() => {});
      };
      if (stopped) teardown();
    } catch {
      stream.getTracks().forEach((tr) => tr.stop());
      ctx.close().catch(() => {});
      error('This browser can’t record the microphone.');
    }
  })();
  return () => {
    if (stopped) return;
    stopped = true;
    teardown?.();
  };
}

/** 16 kHz float samples as 16-bit PCM. */
export function pcm16(x: Float32Array): Int16Array {
  return toPcm([x]);
}

/**
 * Records until stopped and hands over pieces cut at pauses. Stopping hands over what is left (if
 * long enough). `error` is called once if the microphone can't be opened; nothing is recorded then.
 */
export function recordPieces(onPiece: (p: Piece) => void, error: (message: string) => void): Stop {
  let stopped = false;
  let teardown: Stop | null = null;
  // 16 kHz blocks of about 100 ms, their loudness, and the loudness of the last 30 s (for the noise floor).
  let chunks: Float32Array[] = [];
  let levels: number[] = [];
  const recent: number[] = [];
  let pending = new Float32Array(0);

  const cut = (at: number) => {
    const piece = chunks.slice(0, at);
    chunks = chunks.slice(at);
    levels = levels.slice(at);
    const pcm = toPcm(piece);
    onPiece({ pcm, seconds: pcm.length / SR, endedAt: Date.now() - (chunks.length * 100) });
  };

  const add = (block: Float32Array) => {
    // Blocks arrive in the context's rate; regroup the 16 kHz samples into 100 ms chunks.
    const joined = new Float32Array(pending.length + block.length);
    joined.set(pending);
    joined.set(block, pending.length);
    let i = 0;
    for (; i + CHUNK <= joined.length; i += CHUNK) {
      const c = joined.slice(i, i + CHUNK);
      const l = rms(c);
      chunks.push(c);
      levels.push(l);
      recent.push(l);
      if (recent.length > 300) recent.shift();
    }
    pending = joined.slice(i);
    const seconds = chunks.length / 10;
    if (seconds < MIN_PIECE_S) return;
    // Quiet: near the bottom of the last 30 s. Not "twice the noise floor": through a masjid loudspeaker
    // the echo is nearly as loud as the speech (masjid1: floor 0.09, speech 0.13), so pauses are only dips.
    const sorted = [...recent].sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.15)] ?? 0;
    const speech = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
    const quiet = Math.max(floor + (speech - floor) * 0.3, 0.003);
    const tail = levels.slice(-PAUSE_CHUNKS);
    if (tail.length === PAUSE_CHUNKS && tail.every((l) => l < quiet)) return cut(levels.length - Math.floor(PAUSE_CHUNKS / 2));
    if (seconds >= MAX_PIECE_S) {
      // No clear pause: cut at the quietest 100 ms of the last 6 s.
      let best = levels.length - 1;
      for (let k = levels.length - 60; k < levels.length; k++) if (levels[k] < levels[best]) best = k;
      cut(best + 1);
    }
  };

  teardown = openMic16k((block) => !stopped && add(block), (m) => error(`${m} Accurate words are off, so the browser’s words are used.`));

  return () => {
    if (stopped) return;
    stopped = true;
    teardown?.();
    if (chunks.length / 10 >= MIN_TAIL_S) cut(chunks.length);
    chunks = [];
    levels = [];
  };
}

/** The recogniser's words for one piece ('' when it heard too little speech). Throws when it is unavailable or fails. */
export async function transcribePiece(code: string, key: string, pcm: Int16Array): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`${API_URL}/api/asr?code=${encodeURIComponent(code)}&key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: pcm.buffer as ArrayBuffer,
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`recogniser ${r.status}`);
    const j = (await r.json()) as { text?: string };
    return String(j.text ?? '').trim();
  } finally {
    clearTimeout(timer);
  }
}

/** Long recogniser output as sentences of at most 45 words: at full stops and question marks, then at commas. */
export function splitSentences(text: string, max = 45): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?؟۔])\s+/)) {
    let words = s.split(/\s+/).filter(Boolean);
    while (words.length > max) {
      // The comma nearest the middle, else the middle.
      let at = -1;
      for (let i = Math.floor(max / 3); i < max; i++) if (/[،,؛;]$/.test(words[i - 1])) if (at < 0 || Math.abs(i - max / 2) < Math.abs(at - max / 2)) at = i;
      if (at < 0) at = Math.ceil(Math.min(words.length, max) / 2);
      out.push(words.slice(0, at).join(' '));
      words = words.slice(at);
    }
    if (words.length) out.push(words.join(' '));
  }
  return out;
}
