import { WS_URL } from './config';
import { phrasebookMatch } from './phrasebook';
import type { LiveSession, LiveVerse, Segment } from './types';
import { detectVerses, type Prior } from './verse-detect';

// The imam's console side of a mosque broadcast (server: app/server/broadcast.mjs).
// Each sentence is prepared on the console, as in Listen with my phone: Qur'an verses are matched
// to the verified text (their verified translations travel with them), and khutbah formulas get
// the phrasebook's checked translation. The server translates everything else.

export type Outgoing = {
  ar: string;
  pieces?: Segment['pieces'];
  verses?: LiveVerse[];
  recited?: boolean;
  tr?: Record<string, string>;
};

/** Prepares sentences one after another, remembering the previous one (a verse can span two). */
export function sentencePreparer() {
  let prev: Prior = null;
  return async function prepare(ar: string): Promise<Outgoing> {
    const mine = { ar, lang: 'ar', verseKeys: new Set<string>() };
    const before = prev;
    prev = mine;
    try {
      const d = await detectVerses(ar, before);
      if (d.kind !== 'none') {
        d.verses.forEach((v) => mine.verseKeys.add(v.key));
        const verses = d.verses.map((v) => ({ key: v.key, surahName: v.surahName, tr: v.tr }));
        if (d.kind === 'continues') return { ar, pieces: d.pieces, verses, recited: true };
        if (d.kind === 'recited') return { ar, pieces: d.pieces, verses, recited: true };
        if (d.kind === 'completes') return { ar, pieces: d.pieces, verses, recited: d.curMostly };
        // 'quoted': the verse in its verified text inside the imam's own sentence, which is translated as usual.
        return { ar, pieces: d.pieces, verses };
      }
    } catch {
      /* verse matching needs the Qur'an data; the sentence still goes out */
    }
    const formula = phrasebookMatch(ar);
    if (formula) return { ar, tr: formula.tr, ...(formula.ar ? { pieces: [{ text: formula.ar }] } : {}) };
    return { ar };
  };
}

export type ConsoleState = 'connecting' | 'online' | 'offline' | 'denied' | 'ended';
type Handlers = {
  state: (s: ConsoleState) => void;
  viewers: (n: number) => void;
  welcome?: (s: LiveSession) => void;
  /** The server ended the broadcast: this console's End, a newer broadcast at the masjid, or the 3-hour timer. */
  ended?: () => void;
};

/**
 * The console's connection. Reconnects by itself; sentences sent while offline are kept and
 * resent in order (the server takes each one once), so a network drop loses nothing. After
 * End it keeps trying until the server confirms the end, so an End pressed while offline still
 * gets the last sentences and the end through.
 */
export function connectConsole(code: string, key: string, h: Handlers) {
  let ws: WebSocket | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let n = 0;
  const unacked: { cid: string; msg: string }[] = [];
  let ending = false;
  let serverEnded = false;
  const stamp = Date.now().toString(36);
  const onEnded = () => {
    if (serverEnded) return;
    serverEnded = true;
    closed = true;
    clearTimeout(retry);
    h.state('ended');
    h.ended?.();
  };

  const open = () => {
    h.state('connecting');
    const sock = new WebSocket(`${WS_URL}/broadcast/${encodeURIComponent(code)}?key=${encodeURIComponent(key)}`);
    ws = sock;
    sock.onopen = () => {
      h.state('online');
      for (const u of unacked) sock.send(u.msg);
      // "End" pressed while offline: sent once the last sentences are through.
      if (ending) sock.send(JSON.stringify({ type: 'end' }));
    };
    sock.onmessage = (e) => {
      let m: { type: string; cid?: string; n?: number; session?: LiveSession };
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.type === 'ack' && m.cid) {
        const i = unacked.findIndex((u) => u.cid === m.cid);
        if (i >= 0) unacked.splice(i, 1);
      } else if (m.type === 'viewers' && typeof m.n === 'number') h.viewers(m.n);
      else if (m.type === 'welcome' && m.session) h.welcome?.(m.session);
      else if (m.type === 'ended') onEnded();
    };
    sock.onclose = (e) => {
      if (e.code === 4410) return onEnded();
      if (closed) return;
      if (e.code === 4403) return h.state('denied');
      h.state('offline');
      retry = setTimeout(open, 2000);
    };
  };
  open();

  const raw = (msg: object) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  return {
    partial: (ar: string) => raw({ type: 'partial', ar }),
    final: (out: Outgoing) => {
      const cid = `${stamp}-${++n}`;
      const msg = JSON.stringify({ type: 'final', cid, ...out });
      unacked.push({ cid, msg });
      if (ws?.readyState === WebSocket.OPEN) ws.send(msg);
    },
    hold: (on: boolean) => raw({ type: 'hold', on }),
    end: () => {
      ending = true;
      raw({ type: 'end' });
    },
    /** Sentences not yet confirmed by the server. */
    pending: () => unacked.length,
    /** Whether the server has confirmed the end. */
    isEnded: () => serverEnded,
    close: () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    },
  };
}
export type ConsoleConnection = ReturnType<typeof connectConsole>;
