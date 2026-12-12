import { normalizeArabic } from './data';

// Follows the imam through a khutbah text prepared in advance (pasted on the console), so listeners
// get the exact written words, at once, instead of the recogniser's guesses. The recogniser's words
// are used only to find where the imam is: each finished sentence it hears is aligned with the
// prepared text, and the prepared sentences the imam has finished go out. Words that match nothing
// (the imam speaking off the text) go out as heard. A prepared sentence goes out only once it is
// said, never ahead of the imam, and always in the text's order.

/** A sentence of the prepared text and its words, as indices into the normalised word list. */
type Sentence = { text: string; from: number; to: number };

export type Followed = {
  /** What to send, in order: prepared sentences, and heard words that matched nothing. */
  send: string[];
  /** How the heard sentence was used: matched the text, probably the text misheard (dropped), or off the text. */
  kind: 'script' | 'misheard' | 'off';
};

export type Follower = {
  /** Number of sentences in the prepared text. */
  total: number;
  /** A finished sentence from the recogniser, heard at `at` (ms; default now). */
  follow(heard: string, at?: number): Followed;
  /**
   * A second, slower recogniser (the server's accurate one) heard this, ending at `at`: prepared sentences
   * the first one missed go out. Its own words never do (the first recogniser already sent what was off the text).
   */
  catchUp(heard: string, at?: number): string[];
  /** Words still being heard: the prepared words they reach (for the live draft), or '' if they match nothing yet. */
  peek(heard: string): string;
  /** Pause or end: the prepared sentence the imam is in the middle of, if he got well into it. */
  flush(): string[];
  /** Prepared sentences sent so far, and where the imam is (sentence index). */
  progress(): { sent: number; at: number };
};

const MAX_WORDS = 25;
const WORDS_PER_SECOND = 2;
const BIDI = /[​-‏‪-‮⁦-⁩﻿]/g;

/** The prepared text as sentences: at full stops (or at line ends if it has almost none), long ones cut at commas. */
export function scriptSentences(text: string): string[] {
  const clean = text.replace(BIDI, '').replace(/\r/g, '').replace(/[(（]\s*[0-9٠-٩]+\s*[)）]/g, '');
  const words = clean.split(/\s+/).filter(Boolean).length;
  const stops = (clean.match(/[.!?؟۔]/g) ?? []).length;
  // Punctuated text: lines inside a paragraph are just wrapping. Unpunctuated notes: each line is a sentence.
  const blocks = stops * 60 >= words ? clean.split(/\n\s*\n/).map((p) => p.replace(/\n/g, ' ')) : clean.split(/\n/);
  const out: string[] = [];
  for (const block of blocks)
    for (const s of block.split(/(?<=[.!?؟۔])\s+/)) {
      let ws = s.split(/\s+/).filter(Boolean);
      while (ws.length > MAX_WORDS) {
        let at = -1;
        for (let i = 6; i < ws.length - 4 && i <= MAX_WORDS; i++)
          if (/[،,؛;:]$/.test(ws[i - 1]) && (at < 0 || Math.abs(i - MAX_WORDS * 0.6) < Math.abs(at - MAX_WORDS * 0.6))) at = i;
        if (at < 0) at = Math.ceil(Math.min(ws.length, MAX_WORDS * 1.5) / 2);
        out.push(ws.slice(0, at).join(' '));
        ws = ws.slice(at);
      }
      if (ws.length && normalizeArabic(ws.join(' '))) out.push(ws.join(' '));
    }
  return out;
}

const wordsOf = (s: string) => normalizeArabic(s).split(' ').filter(Boolean);
/** The word without "و"/"ف" and the article, for a looser comparison. */
const core = (w: string) => (w.length > 3 ? w.replace(/^[وف](?=..)/, '') : w).replace(/^(بال|كال|فال|وال|لل|ال)(?=..)/, '');

function within(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** 2: the same word; 1: the same word misheard a little; 0: different. */
function same(a: string, b: string) {
  if (a === b) return 2;
  const ca = core(a);
  const cb = core(b);
  if (ca === cb && ca.length >= 2) return 2;
  const n = Math.min(ca.length, cb.length);
  if (n >= 4 && within(ca, cb, n >= 7 ? 2 : 1)) return 1;
  return 0;
}

/** `words`: the script words the heard words agree with. */
type Match = { start: number; end: number; hits: number; words: number[]; heardFrom: number; heardTo: number; score: number };

/**
 * The best local alignment of the heard words inside script[a, b): where it starts and ends in the
 * script, how many words agree, and which heard words it covers.
 */
function align(heard: string[], script: string[], a: number, b: number): Match | null {
  const n = heard.length;
  const m = b - a;
  if (!n || m <= 0) return null;
  const H = new Float32Array((n + 1) * (m + 1));
  const T = new Uint8Array((n + 1) * (m + 1)); // 1 diag, 2 up (skip heard word), 3 left (skip script word)
  const memo = new Map<string, number>();
  let best = 0;
  let bi = 0;
  let bj = 0;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const key = heard[i - 1] + '|' + script[a + j - 1];
      let s = memo.get(key);
      if (s === undefined) memo.set(key, (s = same(heard[i - 1], script[a + j - 1])));
      const diag = H[(i - 1) * (m + 1) + j - 1] + (s === 2 ? 2 : s === 1 ? 1.2 : -1);
      const up = H[(i - 1) * (m + 1) + j] - 0.8;
      const left = H[i * (m + 1) + j - 1] - 0.8;
      let v = 0;
      let t = 0;
      if (diag > v) (v = diag), (t = 1);
      if (up > v) (v = up), (t = 2);
      if (left > v) (v = left), (t = 3);
      H[i * (m + 1) + j] = v;
      T[i * (m + 1) + j] = t;
      if (v > best) (best = v), (bi = i), (bj = j);
    }
  if (best <= 0) return null;
  let i = bi;
  let j = bj;
  let hits = 0;
  const words: number[] = [];
  while (i > 0 && j > 0 && H[i * (m + 1) + j] > 0) {
    const t = T[i * (m + 1) + j];
    if (t === 1) {
      if (memo.get(heard[i - 1] + '|' + script[a + j - 1])) (hits++, words.push(a + j - 1));
      i--, j--;
    } else if (t === 2) i--;
    else j--;
  }
  return { start: a + j, end: a + bj - 1, hits, words, heardFrom: i, heardTo: bi, score: best };
}

export function followScript(text: string): Follower {
  const sentences: Sentence[] = [];
  const script: string[] = [];
  const sentenceOf: number[] = [];
  for (const s of scriptSentences(text)) {
    const ws = wordsOf(s);
    if (!ws.length) continue;
    sentences.push({ text: s, from: script.length, to: script.length + ws.length });
    for (const w of ws) (script.push(w), sentenceOf.push(sentences.length - 1));
  }
  let pos = 0; // script word after the last one matched
  let next = 0; // first sentence not yet sent or skipped
  let started = false; // anything matched yet
  let sent = 0;
  // Words of each sentence actually heard: a sentence the imam only touched (a shared formula) is not "said".
  const heardIn = new Array<number>(sentences.length).fill(0);
  const wellInto = (k: number) => heardIn[k] >= Math.min(4, Math.ceil((sentences[k].to - sentences[k].from) * 0.4));

  /** Where the heard words are in the text, preferring just ahead of the imam; null if nowhere convincing. */
  const locate = (heard: string[]): (Match & { strength: 'strong' | 'weak' }) | null => {
    if (!heard.length || !script.length) return null;
    const near = align(heard, script, Math.max(0, pos - 40), Math.min(script.length, pos + 400));
    const ok = (x: Match | null, minHits: number, ratio: number) => !!x && x.hits >= minHits && x.hits >= ratio * heard.length;
    const ahead = (x: Match) => x.start - pos;
    if (near && started) {
      // Short phrases recur ("صلى الله عليه وسلم"): they count only close to where the imam is.
      const close = ahead(near) >= -15 && ahead(near) <= 60;
      if (ok(near, Math.min(3, heard.length), 0.5) && (close || near.hits >= 6)) return { ...near, strength: 'strong' };
    }
    if (!started && near && heard.length <= 3 && near.hits === heard.length && near.start <= 30) return { ...near, strength: 'strong' };
    // Anywhere in the text (the start, after a jump or a reload): only a long, clear match.
    const far = align(heard, script, 0, script.length);
    if (far && ok(far, 6, 0.6)) return { ...far, strength: 'strong' };
    if (!started && far && ok(far, 3, 0.75)) return { ...far, strength: 'strong' };
    if (started && near && near.hits >= 2 && near.hits >= 0.25 * heard.length && ahead(near) >= -15 && ahead(near) <= 60) return { ...near, strength: 'weak' };
    return null;
  };

  /** Sentences finished by a match ending at script word `end`, after filling a small gap the recogniser missed. */
  const advance = (start: number, end: number, words: number[], silence: number): string[] => {
    const out: string[] = [];
    const first = sentenceOf[start];
    if (first > next) {
      // The imam was inside the next sentence: it goes out whole.
      if (started && sentences[next].from < pos && wellInto(next)) out.push(sentences[next++].text);
      // The recogniser dropped a sentence or two: send them. A bigger gap is the imam skipping part
      // of the text: those sentences are never sent.
      const gap = sentences.slice(next, first);
      const size = gap.reduce((n, s) => n + s.to - s.from, 0);
      // Through a loudspeaker the recogniser can miss whole stretches: if there was time to say them
      // (khutbahs run about 2 words a second), they were said; skipping part of the text is quicker than that.
      const time = size / WORDS_PER_SECOND;
      if (started && ((gap.length <= 2 && size <= 50) || (size <= 250 && silence >= 0.75 * time))) out.push(...gap.map((s) => s.text));
      next = first;
    }
    while (next < sentences.length && sentences[next].to - 1 <= end + (sentences[next].to - sentences[next].from > 6 ? 2 : 0)) out.push(sentences[next++].text);
    for (const w of words) heardIn[sentenceOf[w]]++;
    pos = Math.max(pos, end + 1);
    started = true;
    sent += out.length;
    return out;
  };

  /** What a matched sentence sends: its unmatched heard ends as heard, and the prepared sentences it finishes. */
  const use = (text: string, found: Match, at: number): string[] => {
    const heard = wordsOf(text);
    // Seconds between the last matched words and the start of these (the heard words took time to say).
    const silence = lastAt ? (at - lastAt) / 1000 - heard.length / WORDS_PER_SECOND : 0;
    lastAt = Math.max(lastAt, at);
    const raw = text.trim().split(/\s+/);
    const before = found.heardFrom >= 5 ? heardSlice(raw, heard, 0, found.heardFrom) : '';
    const after = heard.length - found.heardTo >= 5 ? heardSlice(raw, heard, found.heardTo, heard.length) : '';
    return [...(before ? [before] : []), ...advance(found.start, found.end, found.words, silence), ...(after ? [after] : [])];
  };
  let held: { text: string; found: Match; at: number } | null = null;
  let lastAt = 0;

  return {
    total: sentences.length,
    follow(text, at = Date.now()) {
      const out: string[] = [];
      const heard = wordsOf(text);
      if (held) {
        // A jump far ahead counts only if this sentence goes on from there; otherwise it was the imam's own words.
        const h = held;
        held = null;
        const then = align(heard, script, Math.max(0, h.found.end - 10), Math.min(script.length, h.found.end + 80));
        if (then && then.hits >= Math.min(3, heard.length) && then.hits >= 0.5 * heard.length) out.push(...use(h.text, h.found, h.at));
        else out.push(h.text.trim());
      }
      const found = locate(heard);
      // A fragment of one to three words that matches nothing, while the imam is reading: the recogniser's
      // leftovers far more often than his own words.
      if (!found && started && heard.length <= 3) return { send: out, kind: 'misheard' };
      if (!found) return { send: [...out, ...(heard.length ? [text.trim()] : [])], kind: 'off' };
      if (found.strength === 'weak') return { send: out, kind: 'misheard' };
      // Said again (a repeated sentence or verse): already sent.
      if (found.end < pos - 1 && found.start < pos) return { send: out, kind: 'script' };
      if (started && found.start - pos > 60) {
        held = { text, found, at };
        return { send: out, kind: 'script' };
      }
      return { send: [...out, ...use(text, found, at)], kind: 'script' };
    },
    catchUp(text, at = Date.now()) {
      const heard = wordsOf(text);
      if (heard.length < 4 || held) return [];
      const found = locate(heard);
      if (!found || found.strength !== 'strong' || found.end < pos) return [];
      // Far ahead only on a long, clear match (the accurate words are trusted, but a formula recurs).
      if (started && found.start - pos > 60 && found.hits < 8) return [];
      return advance(found.start, found.end, found.words, lastAt ? (at - lastAt) / 1000 - heard.length / WORDS_PER_SECOND : 0);
    },
    peek(text) {
      const heard = wordsOf(text);
      if (heard.length < 2) return '';
      const found = locate(heard);
      if (!found || found.strength !== 'strong' || found.end < pos) return '';
      const from = next < sentences.length ? sentences[next].from : found.start;
      if (found.start - from > 60) return '';
      // The prepared words from the sentence the imam is in, up to the word just heard.
      const out: string[] = [];
      for (let k = sentenceOf[from]; k < sentences.length && sentences[k].from <= found.end; k++) {
        const s = sentences[k];
        const raw = s.text.split(/\s+/);
        const take = Math.min(raw.length, found.end - s.from + 1);
        out.push(take >= s.to - s.from ? s.text : raw.slice(0, Math.max(1, Math.round((take * raw.length) / (s.to - s.from)))).join(' '));
      }
      return out.join(' ');
    },
    flush() {
      const out = held ? [held.text.trim()] : [];
      held = null;
      if (next >= sentences.length) return out;
      const s = sentences[next];
      // Well into it (more than half said): send it whole; otherwise it waits for the imam to go on.
      if (pos - s.from > (s.to - s.from) / 2 && wellInto(next)) {
        next++;
        sent++;
        return [s.text, ...out];
      }
      return out;
    },
    progress: () => ({ sent, at: Math.min(next, sentences.length) }),
  };
}

/** The original heard words for normalised words [a, b) (normalising can drop words such as numbers). */
function heardSlice(raw: string[], heard: string[], a: number, b: number) {
  if (raw.length === heard.length) return raw.slice(a, b).join(' ');
  const out: string[] = [];
  let k = 0;
  for (const w of raw) {
    const n = wordsOf(w).length;
    if (n && k >= a && k < b) out.push(w);
    k += n;
  }
  return out.join(' ');
}
