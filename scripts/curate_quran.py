# Writes app/src/data/quran.json: every verse the app references by key
# (library, duas, calendar, knowledge, demo khutbah), from the local raw
# downloads used by build_data.py.  Usage: curate_quran.py RAW APP_SRC OUT
import json, os, re, sys
RAW, SRC, OUT = sys.argv[1:4]
EDITIONS = {"ar": "ara-quransimple", "translit": "ara-quran-la4", "en": "eng-muftitaqiusmani", "ur": "urd-muhammadtaqiusm",
            "hi": "hin-muhammadfarooqk", "bn": "ben-muhiuddinkhan", "ml": "mal-abdulhameedmada", "ta": "tam-janturstfoundat"}
TRANSLATORS = {"en": "Mufti Taqi Usmani", "ur": "Mufti Taqi Usmani", "hi": "Muhammad Farooq Khan & Muhammad Ahmed",
               "bn": "Muhiuddin Khan", "ml": "Abdul Hameed Madani & Kunhi Mohammed", "ta": "Jan Trust Foundation"}
keys = set()
for root, _, files in os.walk(SRC):
    for f in files:
        if f.endswith((".ts", ".tsx", ".json")) and f != "quran.json":
            keys.update(re.findall(r"['\"](\d{1,3}:\d{1,3})['\"]", open(os.path.join(root, f)).read()))
info = json.load(open(f"{RAW}/info.json"))
names = {c["chapter"]: (c["name"], c["englishname"]) for c in info["chapters"]}
eds = {k: {(r["chapter"], r["verse"]): r["text"].strip() for r in json.load(open(f"{RAW}/q-{e}.json"))["quran"]} for k, e in EDITIONS.items()}
BISMILLAH = eds["ar"][(1, 1)]
verses = {}
for key in sorted(keys, key=lambda k: tuple(map(int, k.split(":")))):
    s, v = map(int, key.split(":"))
    if (s, v) not in eds["ar"]:
        sys.exit(f"unknown verse {key}")
    tr = {k: eds[k][(s, v)] for k in EDITIONS if k not in ("ar", "translit")}
    tr["en"] = tr["en"].replace(" X)", " (AS))").replace(" X ", " (AS) ")
    ar = eds["ar"][(s, v)]
    if v == 1 and s not in (1, 9) and ar.startswith(BISMILLAH):
        ar = ar[len(BISMILLAH):].strip()
    verses[key] = {"surah": s, "ayah": v, "surahName": names[s][0], "surahMeaning": names[s][1],
                   "ar": ar, "translit": eds["translit"][(s, v)], "tr": tr}
json.dump({"translators": TRANSLATORS, "source": "Tanzil text via github.com/fawazahmed0/quran-api", "verses": verses},
          open(OUT, "w"), ensure_ascii=False, indent=1)
print(len(verses), "verses")
