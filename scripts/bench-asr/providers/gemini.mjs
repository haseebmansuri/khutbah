// Google Gemini Live transcription (gemini-3.5-transcribe-live) over the Gemini API.
// Docs: https://aistudio.google.com/docs/live-api/live-transcribe
// Measured like a phone would: mint an ephemeral token (token fetch), connect
// with it, stream 16 kHz PCM in ~100 ms chunks. A Live session streams for at
// most 10 minutes, so a new session is opened every SESSION_S seconds; the
// handover gap is logged and counts against this provider.
import WebSocket from 'ws';
import { key, paceAudio, pcm16, recorder, redact, timed } from './common.mjs';

const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-transcribe-live';
// Arabic is listed only as ar-EG (experimental) and Urdu is not listed: default to auto-detect.
const LANGS = process.env.GEMINI_LANGS ? process.env.GEMINI_LANGS.split(',') : [];
const SESSION_S = Number(process.env.GEMINI_SESSION_S ?? 570);
const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

async function token(apiKey) {
  const expire = new Date(Date.now() + 30 * 60e3).toISOString();
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ uses: 1, expireTime: expire, newSessionExpireTime: new Date(Date.now() + 60e3).toISOString() }),
  });
  if (!r.ok) throw new Error(`auth_tokens HTTP ${r.status}: ${redact(await r.text())}`);
  return (await r.json()).name;
}

export async function gemini(file) {
  const apiKey = key('GEMINI_API_KEY');
  if (!apiKey) return { skipped: 'GEMINI_API_KEY missing in app/.env' };
  const setup = { setup: { model: `models/${MODEL}`, generationConfig: { responseModalities: ['TEXT'] }, inputAudioTranscription: { languageCodes: LANGS, mode: 'VERBATIM' } } };
  const rec = recorder('gemini', file, { model: MODEL, config: setup, sessionSeconds: SESSION_S });
  const samples = pcm16(file);
  const per = 16000 * SESSION_S;
  let t0 = null;
  for (let off = 0, n = 0; off < samples.length; off += per, n++) {
    const tok = await timed(() => token(apiKey));
    const opened = await timed(
      () =>
        new Promise((res, rej) => {
          const ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(tok.value)}`);
          ws.once('open', () => res(ws));
          ws.once('error', (e) => rej(new Error(redact(e.message))));
        }),
    );
    const ws = opened.value;
    let ready, done;
    const setupDone = new Promise((r) => (ready = r));
    const finished = new Promise((r) => (done = r));
    let interimBase = '';
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.setupComplete) return ready();
      const sc = m.serverContent;
      if (sc?.interimInputTranscription?.text) rec.ev('interim', { text: (interimBase + sc.interimInputTranscription.text).trim() });
      if (sc?.inputTranscription?.text) {
        const it = sc.inputTranscription;
        rec.ev('line', { text: it.text.trim(), why: 'vad', lang: it.languageCode, start: it.startOffset, end: it.endOffset });
        interimBase = '';
      }
      if (sc?.turnComplete && off + per >= samples.length) done();
    });
    ws.on('close', (code, reason) => {
      if (code !== 1000) rec.ev('error', { error: redact(`close ${code} ${reason}`) });
      ready();
      done();
    });
    ws.send(JSON.stringify(setup));
    await setupDone;
    rec.events.push({ type: 'session', n, tokenFetchMs: tok.ms, connectMs: opened.ms, at: t0 === null ? 0 : +((performance.now() - t0) / 1000).toFixed(3) });
    const piece = samples.subarray(off, off + per);
    const startAt = off / 16000;
    await paceAudio(piece, (b) => ws.send(JSON.stringify({ realtimeInput: { audio: { data: b.toString('base64'), mimeType: 'audio/pcm;rate=16000' } } })), {
      // The whole file shares one clock: second 0 is the first chunk of session 0.
      onStart: (t) => {
        if (t0 === null) {
          t0 = t;
          rec.setStart(t);
        } else {
          rec.events.push({ type: 'handover-gap', seconds: +((t - t0) / 1000 - startAt).toFixed(3) });
          // Re-anchor so event times stay in audio seconds; the gap is reported separately.
          t0 = t - startAt * 1000;
          rec.setStart(t0);
        }
      },
    });
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    await Promise.race([finished, new Promise((r) => setTimeout(r, 8000))]);
    ws.close();
  }
  rec.ev('audio-end');
  rec.save();
  return { ok: true };
}
