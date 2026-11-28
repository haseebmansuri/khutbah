import demo from '@/data/demo-khutbah.json';
import { DEMO_SESSION } from './api';
import type { LiveMessage, Segment } from './types';

// The demo server's live simulator, run in the app for the web preview. The
// khutbah starts when the listener joins and can be paused, like a real
// stream that the app holds back while paused.
const segs = (demo as { segments: Segment[] }).segments;
const END = segs.at(-1)!.end;

function stateAt(t: number) {
  const segIdx = segs.findIndex((s) => t >= s.start && t < s.end);
  if (segIdx === -1) return { segIdx: t >= END ? segs.length : 0, words: 0 };
  const s = segs[segIdx];
  const total = s.ar.split(' ').length;
  const words = Math.min(total, Math.ceil(((t - s.start) / ((s.end - s.start) * 0.8)) * total));
  return { segIdx, words };
}

export type DemoControl = { stop: () => void; pause: () => void; resume: () => void };

/** Streams the same messages as the server's WebSocket. */
export function startDemoLive(onMessage: (msg: LiveMessage) => void): DemoControl {
  let t = 0;
  let paused = false;
  let lastTick = Date.now();
  let last = { segIdx: 0, words: 0 };
  onMessage({ type: 'hello', session: DEMO_SESSION, finals: [], ended: false });
  const timer = setInterval(() => {
    const now = Date.now();
    if (!paused) t += (now - lastTick) / 1000;
    lastTick = now;
    const cur = stateAt(t);
    if (cur.segIdx !== last.segIdx) {
      for (let i = last.segIdx; i < Math.min(cur.segIdx, segs.length); i++) onMessage({ type: 'final', segment: segs[i] });
      if (cur.segIdx >= segs.length) {
        onMessage({ type: 'ended' });
        clearInterval(timer);
        return;
      }
    }
    if (cur.words !== last.words || cur.segIdx !== last.segIdx) {
      const s = segs[cur.segIdx];
      onMessage({ type: 'partial', id: s.id, ar: s.ar.split(' ').slice(0, cur.words).join(' ') });
    }
    last = cur;
  }, 250);
  return {
    stop: () => clearInterval(timer),
    pause: () => (paused = true),
    resume: () => (paused = false),
  };
}
