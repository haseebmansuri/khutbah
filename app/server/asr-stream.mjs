// Live recognition on the server: the imam's console streams its microphone here (16 kHz mono 16-bit PCM)
// and a cloud recogniser made for Arabic writes it out as it is spoken. Every listener then gets the same
// words, far better than a phone's own recogniser through a masjid loudspeaker (18 Dec 2026 test).
//
// The provider is the first one with a key, or ASR_PROVIDER:
//   SONIOX_API_KEY         Soniox real-time (stt-rt-v6), about $0.12 an hour
//   SPEECHMATICS_API_KEY   Speechmatics real-time (enhanced), 8 free hours a month
//   DEEPGRAM_API_KEY       Deepgram Nova-3 Arabic, $200 free credit
//   ASR_PROVIDER=mock      tests: "hears" one numbered word per second of audio
// Keys stay on the server; the console never sees them.
import WebSocket from 'ws';

const env = (k) => (process.env[k] ?? '').trim();
const ORDER = ['soniox', 'speechmatics', 'deepgram'];
const KEYS = { soniox: 'SONIOX_API_KEY', speechmatics: 'SPEECHMATICS_API_KEY', deepgram: 'DEEPGRAM_API_KEY' };

export function provider() {
  const want = env('ASR_PROVIDER').toLowerCase();
  if (want === 'mock') return 'mock';
  if (want && KEYS[want]) return env(KEYS[want]) ? want : null;
  return ORDER.find((p) => env(KEYS[p])) ?? null;
}
export const streamAvailable = () => provider() !== null;

/**
 * Opens a live recognition stream. `h.partial(text)` gets the words of the sentence being spoken (replacing
 * the last partial), `h.final(text)` a finished stretch, `h.error(message)` a failure, `h.closed()` the end.
 * Returns { send(pcmBuffer), end(), close() }: end() asks for the last words, close() drops the stream.
 */
export function openStream(h, lang = 'ar') {
  const p = provider();
  if (!p) throw new Error('no live recogniser is configured');
  return { mock, soniox, speechmatics, deepgram }[p](h, lang);
}

/** Shared plumbing: audio sent before the provider is ready waits in a short queue. */
function socket(url, opts, h, { onOpen, onMessage, endMessage, waitReady = false }) {
  const queue = [];
  let open = false;
  let ws;
  // Audio flows once the provider is ready: at once, or (Speechmatics) after it confirms the start.
  const ready = () => {
    if (open) return;
    open = true;
    for (const b of queue.splice(0)) ws.send(b);
    h.ready?.();
  };
  let closed = false;
  ws = new WebSocket(url, opts.protocols, { headers: opts.headers });
  const finish = () => {
    if (closed) return;
    closed = true;
    h.closed();
  };
  ws.on('open', () => {
    onOpen?.(ws);
    if (!waitReady) ready();
  });
  ws.on('message', (raw, isBinary) => {
    if (isBinary) return;
    try {
      onMessage(JSON.parse(raw.toString()), ready);
    } catch (e) {
      h.error(`recogniser message: ${e.message}`);
    }
  });
  ws.on('error', (e) => h.error(`recogniser connection: ${String(e.message).replace(/(key|token|jwt)=[^&\s]+/gi, '$1=…')}`));
  ws.on('close', finish);
  return {
    send(b) {
      if (closed) return;
      if (open) ws.send(b);
      // About 10 s of audio while connecting; older audio is dropped rather than held forever.
      else if (queue.push(b) > 100) queue.shift();
    },
    end() {
      if (closed) return;
      if (open) ws.send(endMessage());
      else return this.close();
      // The provider has a few seconds to send its last words.
      setTimeout(() => ws.close(), 8000).unref?.();
    },
    close() {
      try {
        ws.terminate();
      } catch {
        /* already gone */
      }
      finish();
    },
  };
}

// ---- Soniox: tokens; final ones are kept, <end> marks the end of an utterance ------------------
function soniox(h, lang) {
  let finals = '';
  const flush = () => {
    if (finals.trim()) h.final(finals.trim());
    finals = '';
  };
  const config = {
    api_key: env('SONIOX_API_KEY'),
    model: env('SONIOX_MODEL') || 'stt-rt-v6',
    audio_format: 'pcm_s16le',
    sample_rate: 16000,
    num_channels: 1,
    language_hints: [lang],
    language_hints_strict: true,
    enable_endpoint_detection: true,
  };
  return socket(`wss://${env('SONIOX_HOST') || 'stt-rt.soniox.com'}/transcribe-websocket`, {}, h, {
    onOpen: (ws) => ws.send(JSON.stringify(config)),
    onMessage: (m) => {
      if (m.error_code) return h.error(`soniox ${m.error_code} ${m.error_message ?? ''}`.trim());
      let nonFinal = '';
      for (const t of m.tokens ?? []) {
        if (t.text === '<end>' || t.text === '<fin>') flush();
        else if (t.is_final) finals += t.text;
        else nonFinal += t.text;
      }
      const now = (finals + nonFinal).trim();
      if (now) h.partial(now);
      if (m.finished) flush();
    },
    endMessage: () => '',
  });
}

// ---- Speechmatics: AddTranscript pieces until EndOfUtterance ------------------------------------
/**
 * Speechmatics volume filter (0–100) unless SPEECHMATICS_VOLUME says otherwise. Crowd test, 19 Dec 2026
 * (scripts/bench-asr/noise-bench.mjs, 3 Friday khutbah clips): words right 84→92% next to the loudspeaker
 * with hall noise, 80→96% mid-hall, 73→92% with people talking near the phone, 97→97% clean; on both
 * real masjid recordings it kept every word (323 and 134).
 */
const SPEECHMATICS_VOLUME = 3.4;
function speechmatics(h, lang) {
  let finals = '';
  let seq = 0;
  const flush = () => {
    if (finals.trim()) h.final(finals.trim());
    finals = '';
  };
  const volume = Number(env('SPEECHMATICS_VOLUME') || SPEECHMATICS_VOLUME);
  const start = {
    message: 'StartRecognition',
    audio_format: { type: 'raw', encoding: 'pcm_s16le', sample_rate: 16000 },
    transcription_config: {
      language: lang,
      operating_point: env('SPEECHMATICS_MODEL') || 'enhanced',
      enable_partials: true,
      max_delay: 2,
      conversation_config: { end_of_utterance_silence_trigger: Number(env('SPEECHMATICS_EOU') || 0.8) },
      // Quiet audio (people murmuring further away than the loudspeaker, between the two khutbahs) is
      // dropped rather than written down. 0 turns it off. See scripts/bench-asr/noise-bench.mjs.
      ...(volume > 0 ? { audio_filtering_config: { volume_threshold: volume } } : {}),
    },
  };
  const s = socket(env('SPEECHMATICS_URL') || 'wss://eu2.rt.speechmatics.com/v2', { headers: { authorization: `Bearer ${env('SPEECHMATICS_API_KEY')}` } }, h, {
    onOpen: (ws) => ws.send(JSON.stringify(start)),
    waitReady: true,
    onMessage: (m, ready) => {
      switch (m.message) {
        case 'RecognitionStarted':
          return ready();
        case 'AddPartialTranscript': {
          const now = `${finals} ${m.metadata?.transcript ?? ''}`.trim();
          if (now) h.partial(now);
          return;
        }
        case 'AddTranscript':
          if (m.metadata?.transcript?.trim()) finals += ' ' + m.metadata.transcript.trim();
          if (finals.trim()) h.partial(finals.trim());
          return;
        case 'EndOfUtterance':
          return flush();
        case 'EndOfTranscript':
          return flush();
        case 'Error':
          return h.error(`speechmatics ${m.type ?? ''} ${m.reason ?? ''}`.trim());
      }
    },
    endMessage: () => JSON.stringify({ message: 'EndOfStream', last_seq_no: seq }),
  });
  return { ...s, send: (b) => (seq++, s.send(b)) };
}

// ---- Deepgram: is_final results until speech_final / UtteranceEnd --------------------------------
function deepgram(h, lang) {
  let finals = '';
  const flush = () => {
    if (finals.trim()) h.final(finals.trim());
    finals = '';
  };
  const q = new URLSearchParams({
    model: env('DEEPGRAM_MODEL') || 'nova-3',
    language: lang,
    encoding: 'linear16',
    sample_rate: '16000',
    channels: '1',
    interim_results: 'true',
    punctuate: 'true',
    endpointing: '500',
    utterance_end_ms: '1500',
    vad_events: 'true',
  });
  let keepAlive;
  const s = socket(`wss://api.deepgram.com/v1/listen?${q}`, { protocols: ['token', env('DEEPGRAM_API_KEY')] }, h, {
    onOpen: (ws) => {
      // Deepgram closes a stream that gets no data for 10 s (the imam pausing, the console paused).
      keepAlive = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'KeepAlive' })), 5000);
      ws.once('close', () => clearInterval(keepAlive));
    },
    onMessage: (m) => {
      if (m.type === 'Results') {
        const text = (m.channel?.alternatives?.[0]?.transcript ?? '').trim();
        if (m.is_final) {
          if (text) finals += ' ' + text;
          if (finals.trim()) h.partial(finals.trim());
          if (m.speech_final) flush();
        } else if (text || finals) h.partial(`${finals} ${text}`.trim());
      } else if (m.type === 'UtteranceEnd') flush();
      else if (m.type === 'Error' || m.err_code) h.error(`deepgram ${m.err_code ?? ''} ${m.err_msg ?? m.description ?? ''}`.trim());
    },
    endMessage: () => JSON.stringify({ type: 'CloseStream' }),
  });
  return s;
}

// ---- mock: one numbered word per second of audio, a sentence every five words -------------------
function mock(h) {
  let bytes = 0;
  let words = [];
  let n = 0;
  let closed = false;
  const flush = () => {
    if (words.length) h.final(words.join(' '));
    words = [];
  };
  setTimeout(() => h.ready?.(), 10);
  return {
    send(b) {
      if (closed) return;
      bytes += b.length;
      while (bytes >= 32000) {
        bytes -= 32000;
        words.push(`كلمة${++n}`);
        h.partial(words.join(' '));
        if (words.length === 5) flush();
      }
    },
    end() {
      if (closed) return;
      flush();
      closed = true;
      setTimeout(() => h.closed(), 10);
    },
    close() {
      if (closed) return;
      closed = true;
      h.closed();
    },
  };
}
