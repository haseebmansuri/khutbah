"""Translates the test set with a CTranslate2 model on the CPU (free, local).

    python run-ct2.py madlad  [split=test] [langs=en,ur,hi]   -> out/madlad400-3b.json
        MADLAD-400 3B (Apache-2.0), one model for every language: "<2xx> text".
    python run-ct2.py opus-ur [split=test]                     -> adds Urdu to out/opus-mt.json
        Urdu by pivot: the English from run-opus.mjs, then opus-mt-en-ur (Apache-2.0).

Saves after every sentence and resumes where it stopped.
"""
import json
import pathlib
import sys
import time

import ctranslate2
import sentencepiece as spm

HERE = pathlib.Path(__file__).parent
MODE = sys.argv[1]
SPLIT = sys.argv[2] if len(sys.argv) > 2 else "test"
LANGS = (sys.argv[3] if len(sys.argv) > 3 else "en,ur,hi").split(",")
items = [
    it
    for it in json.loads((HERE / "data" / "testset.json").read_text("utf8"))
    if SPLIT == "all" or (it["domain"] == "real" if SPLIT == "real" else it.get("small") and it["domain"] != "formula" if SPLIT == "small" else it["split"] == SPLIT)
]


def load(path, system):
    run = json.loads(path.read_text("utf8")) if path.exists() else {"system": system, "rows": []}
    return run, {(r["id"], r["lang"]) for r in run["rows"]}


def save(path, run):
    path.write_text(json.dumps(run, ensure_ascii=False, indent=1), "utf8")


if MODE == "madlad":
    model_dir = HERE / "models" / "madlad400-3b"
    tr = ctranslate2.Translator(str(model_dir), device="cpu", compute_type="int8", intra_threads=6)
    sp = spm.SentencePieceProcessor(model_file=str(model_dir / "spiece.model"))
    out = HERE / "out" / "madlad400-3b.json"
    run, done = load(out, "MADLAD-400 3B (Apache-2.0, CTranslate2 int8)")
    todo = [(it, l) for it in items for l in LANGS if l in it["refs"] and (it["id"], l) not in done]
    print(f"madlad: {len(todo)} to translate", flush=True)
    for n, (it, lang) in enumerate(todo, 1):
        t = time.time()
        tokens = sp.encode(f"<2{lang}> {it['ar']}", out_type=str)
        res = tr.translate_batch([tokens], beam_size=2, max_decoding_length=512, repetition_penalty=1.1)
        hyp = sp.decode(res[0].hypotheses[0])
        run["rows"].append({"id": it["id"], "lang": lang, "hyp": hyp, "ms": int((time.time() - t) * 1000)})
        save(out, run)
        if n % 10 == 0 or n == len(todo):
            print(f"  {n}/{len(todo)} {time.time() - t:.1f}s [{lang}] {hyp[:90]}", flush=True)

elif MODE in ("marian-base", "marian-tuned"):
    # Arabic -> English with a Marian model (base opus-mt-ar-en, or our fine-tuned khutbah-mt),
    # then Urdu and Hindi from that English with opus-mt-en-ur / opus-mt-en-hi. All CTranslate2 int8.
    tuned = MODE == "marian-tuned"
    ar_dir = HERE / "models" / ("khutbah-mt-ar-en-ct2" if tuned else "opus-mt-ar-en-ct2")
    spm_dir = HERE / "models" / ("khutbah-mt-ar-en" if tuned else "opus-mt-ar-en-hf")
    label = "khutbah-mt" if tuned else "opus-mt-ct2"
    system = "khutbah-mt: opus-mt-ar-en fine-tuned on Qur'an + hadith (ours); ur, hi via English" if tuned else "opus-mt-ar-en base (CTranslate2); ur, hi via English"

    def marian(d, sp_dir=None):
        sp_dir = sp_dir or d
        return (
            ctranslate2.Translator(str(d), device="cpu", compute_type="int8", intra_threads=6),
            spm.SentencePieceProcessor(model_file=str(sp_dir / "source.spm")),
            spm.SentencePieceProcessor(model_file=str(sp_dir / "target.spm")),
        )

    def go(m, text):
        tr, src, tgt = m
        res = tr.translate_batch([src.encode(text, out_type=str) + ["</s>"]], beam_size=4, max_decoding_length=400)
        return tgt.decode([p for p in res[0].hypotheses[0] if p != "</s>"])

    ar_en = marian(ar_dir, spm_dir)
    en_ur = marian(HERE / "models" / "opus-mt-en-ur")
    en_hi = marian(HERE / "models" / "opus-mt-en-hi-ct2")
    out = HERE / "out" / f"{label}.json"
    run, done = load(out, system)
    todo = [it for it in items if (it["id"], "en-pivot") not in done]
    print(f"{label}: {len(todo)} sentences", flush=True)
    for it in todo:
        t = time.time()
        en = go(ar_en, it["ar"])
        ms = int((time.time() - t) * 1000)
        run["rows"].append({"id": it["id"], "lang": "en-pivot", "hyp": en, "ms": ms})
        if "en" in it["refs"]:
            run["rows"].append({"id": it["id"], "lang": "en", "hyp": en, "ms": ms})
        for lang, m in (("ur", en_ur), ("hi", en_hi)):
            if lang in it["refs"]:
                t2 = time.time()
                run["rows"].append({"id": it["id"], "lang": lang, "hyp": go(m, en), "ms": ms + int((time.time() - t2) * 1000)})
        save(out, run)
    print("done", flush=True)

elif MODE == "opus-ur":
    model_dir = HERE / "models" / "opus-mt-en-ur"
    tr = ctranslate2.Translator(str(model_dir), device="cpu", compute_type="int8", intra_threads=6)
    src = spm.SentencePieceProcessor(model_file=str(model_dir / "source.spm"))
    tgt = spm.SentencePieceProcessor(model_file=str(model_dir / "target.spm"))
    out = HERE / "out" / "opus-mt.json"
    run, done = load(out, "opus-mt (CC-BY/Apache, in-browser size; ur and hi via English)")
    english = {r["id"]: r for r in run["rows"] if r["lang"] == "en-pivot"}
    todo = [it for it in items if "ur" in it["refs"] and (it["id"], "ur") not in done and it["id"] in english]
    print(f"opus en->ur: {len(todo)} to translate", flush=True)
    for it in todo:
        t = time.time()
        res = tr.translate_batch([src.encode(english[it["id"]]["hyp"], out_type=str) + ["</s>"]], beam_size=4)
        hyp = tgt.decode([p for p in res[0].hypotheses[0] if p != "</s>"])
        run["rows"].append({"id": it["id"], "lang": "ur", "hyp": hyp, "ms": english[it["id"]]["ms"] + int((time.time() - t) * 1000)})
        save(out, run)
    print("done", flush=True)
