# Builds the app's offline data from fawazahmed0/quran-api and hadith-api
# downloads (raw/*.json) into app/public/data/:
#   quran/index.json, quran/<n>.json, quran/search.json
#   hadith/index.json, hadith/<book>/<section>.json
import json, os, re, sys
RAW, OUT = sys.argv[1], sys.argv[2]
QURAN = ["ara-quransimple", "ara-quran-la4", "eng-muftitaqiusmani", "urd-muhammadtaqiusm",
         "hin-muhammadfarooqk", "ben-muhiuddinkhan", "mal-abdulhameedmada", "tam-janturstfoundat"]
FIELDS = ["ar", "translit", "en", "ur", "hi", "bn", "ml", "ta"]

def load(name):
    return json.load(open(os.path.join(RAW, name + ".json")))

def dump(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # Some source texts carry broken bytes (U+FFFD); drop them rather than show a placeholder glyph.
    open(path, "w").write(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("\ufffd", ""))

def clean_en(t):
    return t.replace(" X)", " (AS))").replace(" X ", " (AS) ")

# Qur'an
eds = [load("q-" + e)["quran"] for e in QURAN]
BISMILLAH = eds[0][0]["text"].strip()  # verse 1:1
info = json.load(open(os.path.join(RAW, "info.json")))
surahs = []
for c in info["chapters"]:
    surahs.append({"n": c["chapter"], "name": c["name"], "meaning": c["englishname"], "ar": c["arabicname"],
                   "type": c["revelation"], "ayahs": len(c["verses"])})
dump(f"{OUT}/quran/index.json", surahs)
by_ch = {}
for i, row in enumerate(eds[0]):
    ch = row["chapter"]
    vals = [ed[i]["text"].strip() for ed in eds]
    assert all(ed[i]["chapter"] == ch and ed[i]["verse"] == row["verse"] for ed in eds)
    vals[2] = clean_en(vals[2])
    # Tanzil Simple prefixes verse 1 of every surah but 1 and 9 with the Bismillah; the reader shows it separately.
    if row["verse"] == 1 and ch not in (1, 9) and vals[0].startswith(BISMILLAH):
        vals[0] = vals[0][len(BISMILLAH):].strip()
    by_ch.setdefault(ch, []).append(vals)
for ch, rows in by_ch.items():
    dump(f"{OUT}/quran/{ch}.json", {"fields": FIELDS, "verses": rows})

# Normalised Arabic for matching speech to verses: no diacritics, unified letters.
DIAC = re.compile(r"[ؐ-ًؚ-ٰٟۖ-ۭـ]")
def norm(t):
    t = DIAC.sub("", t)
    t = re.sub("[إأآٱا]", "ا", t).replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    # Removing a pause mark (ۛ ۚ ۖ) leaves two spaces: collapse them, or split(" ") yields empty words.
    return re.sub(r" +", " ", re.sub(r"[^ء-ي ]", "", t)).strip()
dump(f"{OUT}/quran/search.json", [[r["chapter"], r["verse"], norm(r["text"][len(BISMILLAH):] if r["verse"] == 1 and r["chapter"] not in (1, 9) and r["text"].startswith(BISMILLAH) else r["text"])] for r in eds[0]])

# Hadith
BOOKS = [
    ("nawawi", "Forty Hadith of an-Nawawi", ["ara", "eng", "ben"]),
    ("qudsi", "Forty Hadith Qudsi", ["ara", "eng"]),
    ("dehlawi", "Forty Hadith of Shah Waliullah Dehlawi", ["ara", "eng"]),
    ("bukhari", "Sahih al-Bukhari", ["ara", "eng", "urd"]),
    ("muslim", "Sahih Muslim", ["ara", "eng", "urd"]),
]
LANG = {"ara": "ar", "eng": "en", "urd": "ur", "ben": "bn"}
BR = re.compile(r"\s*<br\s*/?>\s*", re.I)  # the Nawawi and Qudsi Arabic carry <br> line breaks
LINK = re.compile(r"\s*﴿\s*<[^>]*>\s*﴾\s*")  # some Muslim Urdu has ﴿<http : //tanzil.net/>﴾ between ayat
index = []
for key, title, langs in BOOKS:
    data = {l: load(f"h-{l}-{key}") for l in langs}
    meta = data["eng"]["metadata"]
    by_num = {l: {h["hadithnumber"]: h for h in d["hadiths"]} for l, d in data.items()}
    # Sahih Muslim files some hadith under book 0 (the Introduction) although their numbers fall in
    # later books: put each in the book whose number range holds it (numbers run on across books).
    ranges = sorted((d["hadithnumber_first"], d["hadithnumber_last"], int(s)) for s, d in meta["section_details"].items() if s != "0")
    intro_last = meta["section_details"].get("0", {}).get("hadithnumber_last", 0)
    def book_of(h):
        b, n = h["reference"]["book"], h["hadithnumber"]
        if b != 0 or n <= intro_last:
            return b
        inside = [s for lo, hi, s in ranges if lo <= n <= hi]
        before = [s for lo, hi, s in ranges if lo <= n]
        return inside[0] if inside else before[-1] if before else 0
    sections = []
    for sid, name in meta["sections"].items():
        if sid == "0" and not name:
            continue
        rows = []
        for h in data["eng"]["hadiths"]:
            if book_of(h) != int(sid):
                continue
            n = h["hadithnumber"]
            row = {"n": n, "grades": [g["grade"] for g in h.get("grades", [])]}
            for l in langs:
                other = by_num[l].get(n)
                if other and other["text"].strip():
                    row[LANG[l]] = LINK.sub(" ۝ ", BR.sub("\n", other["text"])).strip()
            if row.get("en") or row.get("ar"):
                rows.append(row)
        if not rows:
            continue
        rows.sort(key=lambda r: r["n"])
        dump(f"{OUT}/hadith/{key}/{sid}.json", rows)
        # From the rows: the source's section_details ranges are wrong for some Muslim books.
        sections.append({"id": int(sid), "name": (name or title).strip(), "count": len(rows),
                         "first": int(rows[0]["n"]), "last": int(rows[-1]["n"])})
    index.append({"key": key, "title": title, "langs": [LANG[l] for l in langs], "sections": sections,
                  "count": sum(s["count"] for s in sections)})
dump(f"{OUT}/hadith/index.json", index)
print("ok", len(by_ch), [ (b["key"], b["count"], len(b["sections"])) for b in index])
