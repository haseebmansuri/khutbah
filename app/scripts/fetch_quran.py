# Fetches the Qur'an verses used by the library from fawazahmed0/quran-api
# (Tanzil-derived texts) and writes src/data/quran.json.
import json, sys, urllib.request
BASE = "https://raw.githubusercontent.com/fawazahmed0/quran-api/1"
EDITIONS = {
    "ar": "ara-quransimple",
    "translit": "ara-quran-la4",
    "en": "eng-muftitaqiusmani",
    "ur": "urd-muhammadtaqiusm",
    "hi": "hin-muhammadfarooqk",
    "bn": "ben-muhiuddinkhan",
    "ml": "mal-abdulhameedmada",
    "ta": "tam-janturstfoundat",
}
TRANSLATORS = {
    "en": "Mufti Taqi Usmani", "ur": "Mufti Taqi Usmani", "hi": "Muhammad Farooq Khan & Muhammad Ahmed",
    "bn": "Muhiuddin Khan", "ml": "Abdul Hameed Madani & Kunhi Mohammed", "ta": "Jan Trust Foundation",
}
def get(path):
    with urllib.request.urlopen(f"{BASE}/{path}", timeout=30) as r:
        return json.load(r)
keys = json.load(open(sys.argv[1]))
out_path = sys.argv[2]
info = get("info.json")
names = {c["chapter"]: {"name": c["name"], "meaning": c["englishname"]} for c in info["chapters"]}
verses = {}
for key in keys:
    s, v = key.split(":")
    entry = {"surah": int(s), "ayah": int(v), "surahName": names[int(s)]["name"], "surahMeaning": names[int(s)]["meaning"], "tr": {}}
    for lang, ed in EDITIONS.items():
        text = get(f"editions/{ed}/{s}/{v}.json")["text"].strip()
        if lang in ("ar", "translit"):
            entry[lang] = text
        else:
            entry["tr"][lang] = text
    verses[key] = entry
    entry["tr"]["en"] = entry["tr"]["en"].replace(" X)", " (AS))").replace(" X ", " (AS) ")  # source uses X for the honorific
    print(key, file=sys.stderr)
json.dump({"translators": TRANSLATORS, "source": "Tanzil text via github.com/fawazahmed0/quran-api", "verses": verses},
          open(out_path, "w"), ensure_ascii=False, indent=1)
