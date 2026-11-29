// Soniox real-time (stt-rt-v6). Docs: https://docs.soniox.com/stt/api-reference/websocket-api
// Flow measured like a phone would do it: mint a temporary key (token fetch),
// open the socket with it, stream PCM in real time, endpoint detection on.
import WebSocket from 'ws';
import { key, paceAudio, pcm16, recorder, redact, timed } from './common.mjs';

const HOST = process.env.SONIOX_HOST ?? 'stt-rt.soniox.com';
const MODEL = process.env.SONIOX_MODEL ?? 'stt-rt-v6';

export async function soniox(file, lang) {
  const apiKey = key('SONIOX_API_KEY');
  if (!apiKey) return { skipped: 'SONIOX_API_KEY missing in app/.env' };
  const tok = await timed(async () => {
    const r = await fetch('https://api.soniox.com/v1/auth/temporary-api-key', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ usage_type: 'transcribe_websocket', expires_in_seconds: 600 }),
    });
    if (!r.ok) throw new Error(`temporary key HTTP ${r.status}: ${redact(await r.text())}`);
    return (await r.json()).api_key;
  });
  const hints = lang === 'ar' ? ['ar'] : [lang, 'ar'];
  const config = { model: MODEL, audio_format: 'pcm_s16le', sample_rate: 16000, num_channels: 1, language_hints: hints, language_hints_strict: lang === 'ar', enable_language_identification: lang !== 'ar', enable_endpoint_detection: true };
  const rec = recorder('soniox', file, { model: MODEL, host: HOST, config, tokenFetchMs: tok.ms });
  const samples = pcm16(file);
  const opened = await timed(
    () =>
      new Promise((res, rej) => {
        const ws = new WebSocket(`wss://${HOST}/transcribe-websocket`, ['soniox-api-key', tok.value]);
        ws.once('open', () => res(ws));
        ws.once('error', (e) => rej(new Error(redact(e.message))));
      }),
  );
  const ws = opened.value;
  rec.events.push({ type: 'connect', ms: opened.ms });
  let finals = '';
  let done;
  const finished = new Promise((r) => (done = r));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.error_code) {
      rec.ev('error', { error: redact(`${m.error_code} ${m.error_message}`) });
      return done();
    }
    let nonFinal = '';
    for (const t of m.tokens ?? []) {
      if (t.text === '<end>' || t.text === '<fin>') {
        if (finals.trim()) rec.ev('line', { text: finals.trim(), why: 'endpoint' });
        finals = '';
      } else if (t.is_final) {
        finals += t.text;
        rec.ev('token', { text: t.text, start: t.start_ms / 1000, end: t.end_ms / 1000, lang: t.language });
      } else nonFinal += t.text;
    }
    const interim = (finals + nonFinal).trim();
    if (interim) rec.ev('interim', { text: interim });
    if (m.finished) done();
  });
  ws.on('close', () => done());
  ws.send(JSON.stringify(config));
  await paceAudio(samples, (b) => ws.send(b), { onStart: rec.setStart });
  rec.ev('audio-end');
  ws.send('');
  await Promise.race([finished, new Promise((r) => setTimeout(r, 15000))]);
  if (finals.trim()) rec.ev('line', { text: finals.trim(), why: 'stream-end' });
  ws.close();
  rec.save();
  return { ok: true };
}
