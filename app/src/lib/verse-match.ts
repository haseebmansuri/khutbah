import { data, normalizeArabic } from './data';

// Finds Qur'an verses inside a line of recognised speech. Each verse is
// indexed by its word pairs; a verse matches when most of its pairs (or a
// long run of them) appear in what was heard. Works on plain Arabic without
// diacritics, so it tolerates speech-to-text spelling.

type Index = { verses: [number, number, string][]; pairs: Map<string, number[]>; sizes: number[]; telling: number[] };
let built: Promise<Index> | null = null;

/** A word pair found in more verses than this says little on its own (e.g. "بسم الله", "يا أيها"). */
const COMMON = 60;

const pairsOf = (words: string[]) => {
  const out = new Set<string>();
  for (let i = 0; i + 1 < words.length; i++) out.add(`${words[i]} ${words[i + 1]}`);
  return out;
};

// "ال" and the conjunction "و" vary most in recognition; drop them from pair keys.
const stem = (w: string) => w.replace(/^و(?=ال)/, '').replace(/^ال/, '');

function build(): Promise<Index> {
  built ??= data.quranSearch().then((verses) => {
    const pairs = new Map<string, number[]>();
    const sizes: number[] = [];
    const sets = verses.map(([, , text]) => pairsOf(text.split(' ').map(stem)));
    sets.forEach((ps, i) => {
      sizes.push(ps.size);
      ps.forEach((p) => {
        const list = pairs.get(p);
        if (list) list.push(i);
        else pairs.set(p, [i]);
      });
    });
    // The pairs of each verse that can count as evidence (common ones are ignored when matching,
    // so they must not count against a verse either).
    const telling = sets.map((ps) => [...ps].filter((p) => (pairs.get(p)?.length ?? 0) <= COMMON).length);
    return { verses, pairs, sizes, telling };
  });
  built.catch(() => (built = null));
  return built;
}

/** Loads and indexes the Qur'an ahead of time (e.g. when the Listen screen opens), so the first sentence isn't kept waiting. */
export function warmVerses(): void {
  build().catch(() => {});
}

export type VerseHit = { surah: number; ayah: number; score: number };

export async function matchVerses(heard: string): Promise<VerseHit[]> {
  const norm = normalizeArabic(heard);
  const words = norm.split(' ').filter(Boolean).map(stem);
  if (words.length < 3) return [];
  const idx = await build();
  const heardPairs = [...pairsOf(words)];
  const covered = new Map<number, Set<number>>();
  let telling = 0;
  heardPairs.forEach((p, j) => {
    const list = idx.pairs.get(p);
    // Very common pairs (e.g. "بسم الله") say little on their own.
    if (!list || list.length > COMMON) return;
    telling++;
    list.forEach((i) => {
      const set = covered.get(i) ?? new Set<number>();
      set.add(j);
      covered.set(i, set);
    });
  });
  // A verse counts when most of it was heard, or most of what was heard is in it.
  const hits: (VerseHit & { pairs: Set<number> })[] = [];
  covered.forEach((set, i) => {
    const n = set.size;
    // Measured against the verse's telling pairs (verses made mostly of common pairs keep their full size).
    const size = idx.telling[i] >= 3 ? idx.telling[i] : idx.sizes[i];
    const ofVerse = n / Math.max(1, size);
    const ofHeard = n / heardPairs.length;
    if ((size <= 4 && n >= Math.max(2, size)) || (size > 4 && ofVerse >= 0.6) || (n >= 4 && ofHeard >= 0.7) || (n >= 3 && n / telling >= 0.75)) {
      hits.push({ surah: idx.verses[i][0], ayah: idx.verses[i][1], score: ofVerse, pairs: set });
    }
  });
  if (!hits.length) return [];
  // Keep the surah whose verses explain the most of what was heard, plus any other surah that
  // explains a different part of it (the imam may finish one verse and quote another in one breath).
  const bySurah = new Map<number, typeof hits>();
  hits.forEach((h) => bySurah.set(h.surah, [...(bySurah.get(h.surah) ?? []), h]));
  const groups = [...bySurah.values()]
    .map((list) => ({ list, pairs: new Set(list.flatMap((h) => [...h.pairs])) }))
    .sort((a, b) => b.pairs.size - a.pairs.size);
  const used = new Set<number>();
  const chosen: typeof hits[] = [];
  for (const g of groups) {
    const overlap = [...g.pairs].filter((p) => used.has(p)).length;
    if (chosen.length && (g.pairs.size < 3 || overlap / g.pairs.size >= 0.3)) continue;
    g.pairs.forEach((p) => used.add(p));
    const list = [...g.list].sort((a, b) => a.ayah - b.ayah);
    // Very short neighbouring verses (one or two words, like "والعصر") have no pairs to match; add them when heard.
    const first = list[0];
    const prevIdx = idx.verses.findIndex((v) => v[0] === first.surah && v[1] === first.ayah - 1);
    if (prevIdx >= 0 && idx.sizes[prevIdx] <= 1 && norm.includes(idx.verses[prevIdx][2])) {
      list.unshift({ surah: first.surah, ayah: first.ayah - 1, score: 1, pairs: new Set() });
    }
    chosen.push(list);
  }
  // In the order they were heard.
  const firstHeard = (list: typeof hits) => Math.min(...list.flatMap((h) => [...h.pairs]), Infinity);
  chosen.sort((a, b) => firstHeard(a) - firstHeard(b));
  return chosen.flat().slice(0, 8).map(({ surah, ayah, score }) => ({ surah, ayah, score }));
}

/** One verse's Arabic and translations, from the surah file. */
export async function verseText(surah: number, ayah: number) {
  const s = await data.surah(surah);
  const row = s.verses[ayah - 1];
  const tr: Record<string, string> = {};
  s.fields.forEach((f, i) => f !== 'ar' && f !== 'translit' && (tr[f] = row[i]));
  return { ar: row[0], translit: row[1], tr };
}
