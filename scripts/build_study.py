"""Builds word-by-word and tafsir files for the app's data folder.

Inputs (downloaded beforehand into ../raw):
  raw/wbw/package/data.json   @kmaslesa/holy-quran-word-by-word-full-data (quran.com English word glosses)
  raw/tafsir/<edition>/<n>.json  spa5k/tafsir_api per-surah files
Outputs, grouped into about 20 files per kind so the web build stays small in file count:
  app/public/data/study/index.json            surah -> group number (index 0 unused)
  app/public/data/study/wbw-<g>.json           {"<surah>": {"<ayah>": [[arabic, transliteration, meaning], ...]}}
  app/public/data/study/tafsir-<lang>-<g>.json {"<surah>": ["", text for ayah 1, ...]}
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw')
OUT = os.path.join(ROOT, 'app', 'public', 'data')

TAFSIR = {
    'en': 'en-tafsir-al-mukhtasar',
    'hi': 'hindi-mokhtasar',
    'bn': 'bengali-mokhtasar',
    'ml': 'malayalam-mokhtasar',
    'ta': 'tamil-mokhtasar',
    'ur': 'tafseer-ibn-e-kaseer-urdu',
}

def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))

GROUP_AYAT = 320

def groups():
    index = json.load(open(os.path.join(OUT, 'quran', 'index.json'), encoding='utf-8'))
    out, g, size = [0], 0, 0
    for s in index:
        if size and size + s['ayahs'] > GROUP_AYAT:
            g, size = g + 1, 0
        out.append(g)
        size += s['ayahs']
    return out

GROUP = groups()
dump(os.path.join(OUT, 'study', 'index.json'), GROUP)

def grouped(name, per_surah):
    files = {}
    for n, v in per_surah.items():
        files.setdefault(GROUP[n], {})[str(n)] = v
    for g, obj in files.items():
        dump(os.path.join(OUT, 'study', f'{name}-{g}.json'), obj)

def clean(t):
    t = (t or '').replace('�', '').replace('\r', '')
    return re.sub(r'\n{3,}', '\n\n', t).strip()

# --- word by word
pages = json.load(open(os.path.join(RAW, 'wbw', 'package', 'data.json'), encoding='utf-8'))
words = {}
for page in pages:
    for ay in page.get('ayahs') or []:
        for w in ay.get('words') or []:
            if w.get('char_type_name') != 'word':
                continue
            key = w['parentAyahVerseKey']
            words.setdefault(key, {})[w['position']] = (w['transliteration']['text'] or '', w['translation']['text'] or '')

matched = total = 0
all_words = {}
for n in range(1, 115):
    surah = json.load(open(os.path.join(OUT, 'quran', f'{n}.json'), encoding='utf-8'))
    out = {}
    for i, row in enumerate(surah['verses'], start=1):
        ws = words.get(f'{n}:{i}', {})
        glosses = [ws[p] for p in sorted(ws)]
        # Pause marks (ۖ ۗ ۛ …) stand alone between words in the Tanzil text; they are not words.
        ar = [w for w in row[0].split() if not re.fullmatch(r'[\u06D6-\u06ED\u0600-\u0605\u06DE\u06E9]+', w)]
        total += 1
        if n != 1 and i == 1 and len(ar) > len(glosses):
            ar = ar[-len(glosses):] if glosses else ar
        same = len(ar) == len(glosses)
        matched += same
        out[str(i)] = [[ar[j] if same else '', t, m] for j, (t, m) in enumerate(glosses)]
    all_words[n] = out
grouped('wbw', all_words)
print(f'word by word: Arabic aligned for {matched}/{total} ayat')

# --- tafsir
for lang, ed in TAFSIR.items():
    empty = 0
    per = {}
    for n in range(1, 115):
        rows = json.load(open(os.path.join(RAW, 'tafsir', ed, f'{n}.json'), encoding='utf-8'))
        if isinstance(rows, dict):
            rows = rows.get('ayahs') or rows.get('data') or []
        by = {r['ayah']: clean(r.get('text')) for r in rows}
        count = max(by) if by else 0
        arr = [''] + [by.get(a, '') for a in range(1, count + 1)]
        empty += sum(1 for x in arr[1:] if not x)
        per[n] = arr
    grouped(f'tafsir-{lang}', per)
    print(f'tafsir {lang} ({ed}): {empty} ayat explained together with a neighbour')
