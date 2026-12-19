// Speechmatics real-time (enhanced). Docs: https://docs.speechmatics.com/rt-api-ref
// Mint a short-lived JWT (token fetch), connect with ?jwt=, stream PCM in real
// time with partials on and end-of-utterance detection.
import WebSocket from 'ws';
import { key, paceAudio, pcm16, recorder, redact, timed } from './common.mjs';

const URL_RT = process.env.SPEECHMATICS_URL ?? 'wss://eu.rt.speechmatics.com/v2';
const MODEL = process.env.SPEECHMATICS_MODEL ?? 'enhanced';
const EOU = Number(process.env.SPEECHMATICS_EOU ?? 0.8);
// SPEECHMATICS_VOLUME=3.4 drops quiet audio (people talking further away than the loudspeaker); the run is saved as speechmatics-filter.
const VOLUME = process.env.SPEECHMATICS_VOLUME ? Number(process.env.SPEECHMATICS_VOLUME) : null;

export async function speechmatics(file, lang) {
  const apiKey = key('SPEECHMATICS_API_KEY');
  if (!apiKey) return { skipped: 'SPEECHMATICS_API_KEY missing in app/.env' };
  const tok = await timed(async () => {
    const r = await fetch('https://mp.speechmatics.com/v1/jwts?type=rt', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: 600 }),
    });
    if (!r.ok) throw new Error(`jwt HTTP ${r.status}: ${redact(await r.text())}`);
    return (await r.json()).key_value;
  });
  const start = {
    message: 'StartRecognition',
    audio_format: { type: 'raw', encoding: 'pcm_s16le', sample_rate: 16000 },
    transcription_config: { language: lang, model: MODEL, enable_partials: true, max_delay: 2, conversation_config: { end_of_utterance_silence_trigger: EOU }, ...(VOLUME !== null ? { audio_filtering_config: { volume_threshold: VOLUME } } : {}) },
  };
  const rec = recorder(VOLUME !== null ? 'speechmatics-filter' : 'speechmatics', file, { model: MODEL, url: URL_RT, config: start, tokenFetchMs: tok.ms });
  const opened = await timed(
    () =>
      new Promise((res, rej) => {
        const ws = new WebSocket(`${URL_RT}?jwt=${encodeURIComponent(tok.value)}`);
        ws.once('open', () => res(ws));
        ws.once('error', (e) => rej(new Error(redact(e.message))));
      }),
  );
  const ws = opened.value;
  rec.events.push({ type: 'connect', ms: opened.ms });
  let finals = '';
  let started, done;
  const ready = new Promise((r) => (started = r));
  const finished = new Promise((r) => (done = r));
  let seq = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    switch (m.message) {
      case 'RecognitionStarted':
        return started();
      case 'AddPartialTranscript': {
        const text = (finals + ' ' + m.metadata.transcript).trim();
        if (text) rec.ev('interim', { text });
        return;
      }
      case 'AddTranscript':
        if (m.metadata.transcript.trim()) {
          finals += ' ' + m.metadata.transcript;
          for (const w of m.results) rec.ev('token', { text: w.alternatives?.[0]?.content, start: w.start_time, end: w.end_time });
        }
        return;
      case 'EndOfUtterance':
        if (finals.trim()) rec.ev('line', { text: finals.trim(), why: 'end-of-utterance' });
        finals = '';
        return;
      case 'Error':
        rec.ev('error', { error: redact(`${m.type} ${m.reason}`) });
        started();
        return done();
      case 'EndOfTranscript':
        return done();
    }
  });
  ws.on('close', () => (started(), done()));
  ws.send(JSON.stringify(start));
  await ready;
  await paceAudio(pcm16(file), (b) => (seq++, ws.send(b)), { onStart: rec.setStart });
  rec.ev('audio-end');
  ws.send(JSON.stringify({ message: 'EndOfStream', last_seq_no: seq }));
  await Promise.race([finished, new Promise((r) => setTimeout(r, 15000))]);
  if (finals.trim()) rec.ev('line', { text: finals.trim(), why: 'stream-end' });
  ws.close();
  rec.save();
  return { ok: true };
}
