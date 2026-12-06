// The free accurate recogniser: Cohere Transcribe Arabic as int8 on this computer (app/asr/cohere_server.py).
// The imam's console sends pieces of 22 to 30 s of audio cut at the imam's pauses; the words come back
// about 10 to 20 s later and replace the browser's quick draft for that stretch ("fast, then best").
//   LOCAL_ASR_URL=http://localhost:8089     (required to turn it on)
//   LOCAL_ASR_TIMEOUT_MS=90000              (optional)

const URL_ = (process.env.LOCAL_ASR_URL ?? '').replace(/\/$/, '');
const TIMEOUT = Number(process.env.LOCAL_ASR_TIMEOUT_MS ?? 90_000);
let offUntil = 0;
let lastError = null;

export const configured = () => !!URL_;
export const available = () => configured() && Date.now() >= offUntil;
export const status = () => ({ configured: configured(), available: available(), lastError });

/** 16 kHz mono 16-bit PCM in, {text, ms, skipped?} out. Throws when the recogniser fails or is not running. */
export async function transcribe(pcm) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const r = await fetch(`${URL_}/transcribe`, { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/octet-stream' }, body: pcm });
    if (!r.ok) throw new Error(`recogniser ${r.status}`);
    const j = await r.json();
    lastError = null;
    return { text: String(j.text ?? ''), ms: Number(j.ms ?? 0), ...(j.skipped ? { skipped: String(j.skipped) } : {}) };
  } catch (e) {
    lastError = e.name === 'AbortError' ? 'timeout' : e.message;
    // Not running (fetch could not connect): stop asking for a minute; the console keeps the browser's words.
    if (e.name === 'TypeError') offUntil = Date.now() + 60_000;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
