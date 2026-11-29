// Downloads the Uthmani Qur'an text and writes it per surah:
//   app/public/data/quran-uthmani/<n>.json   ["ayah 1 text", "ayah 2 text", ...]
//   app/public/data/quran-uthmani/align.json  {"<s>:<a>": 1} for ayat whose Uthmani words line up one-to-one
//                                             with the Simple text used for matching (so a recited
//                                             fragment can be shown in Uthmani script word for word)
// Source: Quran.com API v4 `text_uthmani` (the Tanzil Uthmani text, verified by the Tanzil Project,
// CC BY 3.0, https://tanzil.net). Shown with the Amiri Quran font, which is made for this text.
// (The fawazahmed0 "ara-quranuthmanihaf" edition was rejected: it has a stray space after the
// open-tanween marks in 3,168 ayat, which splits words such as قولًا.)
//   node --dns-result-order=ipv4first scripts/fetch_uthmani.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'app', 'public', 'data', 'quran-uthmani');
const API = 'https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=';

async function chapter(n, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(API + n, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).verses;
    } catch (e) {
      if (i >= tries) throw new Error(`surah ${n}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

mkdirSync(OUT, { recursive: true });
const search = JSON.parse(readFileSync(join(ROOT, 'app', 'public', 'data', 'quran', 'search.json'), 'utf8'));
const simple = new Map(search.map(([s, a, t]) => [`${s}:${a}`, t]));
const align = {};
let total = 0;
for (let n = 1; n <= 114; n++) {
  const verses = await chapter(n);
  const texts = [];
  for (const v of verses) {
    const [, a] = v.verse_key.split(':').map(Number);
    texts[a - 1] = v.text_uthmani.trim();
    if (texts[a - 1].split(/\s+/).length === simple.get(v.verse_key)?.split(' ').length) align[v.verse_key] = 1;
  }
  if (texts.some((t) => !t) || texts.length !== search.filter(([s]) => s === n).length) throw new Error(`surah ${n}: ayah count mismatch`);
  writeFileSync(join(OUT, `${n}.json`), JSON.stringify(texts));
  total += texts.length;
}
writeFileSync(join(OUT, 'align.json'), JSON.stringify(align));
const same = Object.keys(align).length;
console.log(`wrote 114 surahs, ${total} ayat; ${same} (${((100 * same) / total).toFixed(1)}%) align word for word with the Simple text`);
