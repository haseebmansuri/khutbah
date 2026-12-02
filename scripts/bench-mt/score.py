"""Scores every run in out/*.json against data/testset.json.

chrF++ (sacrebleu, character n-grams plus word bigrams) is the main number: it works for
Urdu, Hindi and Roman Urdu spelling variants better than BLEU. BLEU is shown too.
An empty translation (nothing shown to the listener) scores as a miss.

    python score.py [split=test]     -> prints tables, writes out/scores.json and out/scores.md
"""
import json
import pathlib
import sys

import sacrebleu

HERE = pathlib.Path(__file__).parent
SPLIT = sys.argv[1] if len(sys.argv) > 1 else "test"
items = {it["id"]: it for it in json.loads((HERE / "data" / "testset.json").read_text("utf8"))}
LANGS = ["en", "ur", "hi", "ur-Latn"]


def in_split(it, lang):
    """'small' is a fixed part of 'test' (see build-testset.mjs); its formulas count only for Roman Urdu."""
    if SPLIT == "real":
        return it["domain"] == "real"
    if SPLIT == "small":
        return it.get("small", False) and (it["domain"] != "formula" or lang == "ur-Latn")
    return it["split"] == SPLIT


DOMAINS = ["real", "hadith", "quran", "formula"]


def score(pairs):
    if not pairs:
        return None
    hyps = [h for h, _ in pairs]
    refs = [[r for _, r in pairs]]
    chrf = sacrebleu.corpus_chrf(hyps, refs, word_order=2).score
    bleu = sacrebleu.corpus_bleu(hyps, refs, tokenize="flores200").score
    covered = sum(1 for h in hyps if h.strip()) / len(hyps)
    return {"chrf": round(chrf, 1), "bleu": round(bleu, 1), "covered": round(100 * covered), "n": len(hyps)}


results = {}
for f in sorted((HERE / "out").glob("*.json")):
    if f.name.startswith("scores"):
        continue
    run = json.loads(f.read_text("utf8"))
    rows = [r for r in run["rows"] if r["id"] in items and in_split(items[r["id"]], r["lang"])]
    if not rows:
        continue
    res = {"system": run["system"], "lang": {}, "domain": {}}
    for lang in LANGS:
        pairs = [(r["hyp"], items[r["id"]]["refs"][lang]) for r in rows if r["lang"] == lang]
        res["lang"][lang] = score(pairs)
        # The imam's own words: everything except the formulas the phrasebook already covers.
        own = [(r["hyp"], items[r["id"]]["refs"][lang]) for r in rows if r["lang"] == lang and items[r["id"]]["domain"] != "formula"]
        res["lang"][lang + ":own"] = score(own)
        for d in DOMAINS:
            res["domain"][f"{lang}:{d}"] = score([(r["hyp"], items[r["id"]]["refs"][lang]) for r in rows if r["lang"] == lang and items[r["id"]]["domain"] == d])
    res["qh"] = {
        lang: score([(r["hyp"], items[r["id"]]["refs"][lang]) for r in rows if r["lang"] == lang and items[r["id"]]["domain"] in ("quran", "hadith")])
        for lang in ("en", "ur", "hi")
    }
    ms = [r["ms"] for r in rows if r.get("ms")]
    res["ms_median"] = sorted(ms)[len(ms) // 2] if ms else 0
    res["rows"] = len(rows)
    results[f.stem] = res

cell = lambda s: "—" if not s else f"{s['chrf']:.1f}"
lines = [
    f"Split: {SPLIT}. chrF++, 0-100, higher is better.",
    "Real khutbah = the imam's own sentences from the 3 recordings (silver references). "
    "Q+H = Qur'an and hadith (gold references, but models may have seen these texts).",
    "",
    "| System | real en | real ur | real hi | real Roman Urdu | Q+H en | Q+H ur | Q+H hi | formulas Roman Urdu | median time / sentence |",
    "|---|---|---|---|---|---|---|---|---|---|",
]
for key, r in sorted(results.items(), key=lambda kv: -((kv[1]["domain"].get("en:real") or {"chrf": 0})["chrf"])):
    D, Q = r["domain"], r["qh"]
    t = f"{r['ms_median'] / 1000:.1f} s" if r["ms_median"] else "instant"
    lines.append(
        f"| {r['system']} | {cell(D['en:real'])} | {cell(D['ur:real'])} | {cell(D['hi:real'])} | {cell(D['ur-Latn:real'])} "
        f"| {cell(Q['en'])} | {cell(Q['ur'])} | {cell(Q['hi'])} | {cell(D['ur-Latn:formula'])} | {t} |"
    )
text = "\n".join(lines)
print(text)
(HERE / "out" / f"scores.{SPLIT}.md").write_text(text, "utf8")
(HERE / "out" / f"scores.{SPLIT}.json").write_text(json.dumps(results, indent=1, ensure_ascii=False), "utf8")
