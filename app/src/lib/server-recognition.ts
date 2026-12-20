import { openMic16k, pcm16 } from '@/lib/accurate';
import { WS_URL } from '@/lib/config';

// Live recognition on the khutbah server, shaped like the browser's SpeechRecognition so the listener's
// session logic (sentences at pauses, restarts, the prepared-text follower) works unchanged. The console's
// microphone streams to the server (16 kHz PCM, 100 ms blocks) and a cloud recogniser made for Arabic sends
// the words back. A phone's own recogniser caught only pieces through a masjid loudspeaker (18 Dec 2026)
// and stopped after pauses; this one listens without stopping.

type Alt = { transcript: string };
type Result = { isFinal: boolean; 0: Alt };

export class ServerRecognition {
  lang = 'ar-SA';
  continuous = true;
  interimResults = true;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null = null;
  onerror: ((e: { error: string; message?: string }) => void) | null = null;
  onend: (() => void) | null = null;

  private ws: WebSocket | null = null;
  private stopMic: (() => void) | null = null;
  private finals: string[] = [];
  private partial = '';
  private ended = false;
  private ready = false;
  private failed = false;
  private endTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private code: string,
    private key: string,
  ) {}

  start() {
    const ws = new WebSocket(`${WS_URL}/asr/${encodeURIComponent(this.code)}?key=${encodeURIComponent(this.key)}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      let m: { type?: string; text?: string; message?: string };
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.type === 'ready') this.ready = true;
      else if (m.type === 'partial') this.partial = String(m.text ?? '');
      else if (m.type === 'final' && m.text) {
        this.finals.push(String(m.text));
        this.partial = '';
      } else if (m.type === 'error') {
        // The recognition service failed (its free hours used up, an outage): the device's own takes over.
        this.failed = true;
        return this.onerror?.({ error: 'server-unavailable', message: m.message });
      }
      if (m.type === 'ready') return;
      this.emit();
    };
    ws.onerror = () => this.onerror?.({ error: 'network' });
    ws.onclose = (e) => {
      // The broadcast is over (or ran for hours) or the key is wrong: listening stops, with a message.
      if (e.code === 4403 || e.code === 4410) this.onerror?.({ error: 'server-ended', message: e.reason });
      // No recogniser on the server, or it never got going: the device's own recogniser takes over.
      // (A drop after it was running is a network blip: the listener starts a new stream at once.)
      else if (!this.failed && !this.ready && e.code !== 4409) this.onerror?.({ error: 'server-unavailable', message: e.reason });
      this.finish();
    };
    this.stopMic = openMic16k(
      (block) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(pcm16(block).buffer as ArrayBuffer);
      },
      () => {
        this.onerror?.({ error: 'audio-capture' });
        this.abort();
      },
      // The phone ended the microphone (screen locked, app switched, a call): not the listener's fault.
      // Reported like a dropped connection, so listening starts again at once, or when the page is back.
      () => {
        this.onerror?.({ error: 'network', message: 'the microphone stopped' });
        this.abort();
      },
    );
  }

  /** Stops the microphone and waits (a few seconds at most) for the recogniser's last words. */
  stop() {
    this.stopMic?.();
    this.stopMic = null;
    const ws = this.ws;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'end' }));
      this.endTimer = setTimeout(() => ws.close(), 6000);
    } else this.abort();
  }

  abort() {
    this.stopMic?.();
    this.stopMic = null;
    try {
      this.ws?.close();
    } catch {
      /* already closed */
    }
    this.finish();
  }

  private emit() {
    const results: Result[] = this.finals.map((t) => ({ isFinal: true, 0: { transcript: t } }));
    if (this.partial) results.push({ isFinal: false, 0: { transcript: this.partial } });
    this.onresult?.({ resultIndex: 0, results });
  }

  private finish() {
    if (this.ended) return;
    this.ended = true;
    if (this.endTimer) clearTimeout(this.endTimer);
    this.stopMic?.();
    this.stopMic = null;
    // A partial never confirmed still counts: it is what was heard last.
    if (this.partial) {
      this.finals.push(this.partial);
      this.partial = '';
      this.emit();
    }
    this.onend?.();
  }
}
