"""Fine-tunes opus-mt-ar-en (Marian, 77M parameters, CC-BY-4.0) on Islamic Arabic, on the CPU.

Training pairs (all from the app's own data):
  * every Qur'an verse (Arabic without harakat -> the English translation)
  * Bukhari and Muslim: the Prophet's quoted words in both languages (their English leaves
    out the chain of narrators, so only the quoted part lines up)
  * the 40-hadith collections (complete translations)
Never used: anything in the test split, the real-khutbah set, or text nearly the same as it.

    python finetune.py [epochs=2]     -> models/khutbah-mt-ar-en (Hugging Face) + models/khutbah-mt-ar-en-ct2
Uses .tools/venv-train (torch CPU + transformers).
"""
import json
import pathlib
import random
import re
import sys
import time

import torch
from transformers import MarianMTModel, MarianTokenizer

HERE = pathlib.Path(__file__).parent
DATA = HERE.parent.parent / "app" / "public" / "data"
EPOCHS = float(sys.argv[1]) if len(sys.argv) > 1 else 2
BATCH = 16
LR = 5e-5
MAX_LEN = 128
torch.set_num_threads(6)
random.seed(20261202)

MARKS = re.compile("[" + "".join(chr(c) for c in [*range(0x064B, 0x0660), 0x0670, *range(0x06D6, 0x06EE), 0x0640]) + "]")
PUNCT = re.compile(r"[«»\"“”'‘’()\[\]{}.,،؛;:!?؟\-–—…*ﷺ]")


def as_heard(ar):
    return re.sub(r"\s+", " ", PUNCT.sub(" ", MARKS.sub("", ar))).strip()


def key(ar):
    s = as_heard(ar)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    return s


def clean(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s or "")).strip()


def read(p):
    return json.loads((DATA / p).read_text("utf8"))


# Held out: the test split and the real-khutbah set (dev may be used for training).
testset = json.loads((HERE / "data" / "testset.json").read_text("utf8"))
held = [it for it in testset if it["split"] == "test"]
held_ids = {it["id"] for it in held}
held_sets = [set(key(it["arFull"]).split()) for it in held]


def near_held(ar):
    s = set(key(ar).split())
    if not s:
        return True
    return any(len(s & h) / max(len(s), len(h)) >= 0.7 for h in held_sets if len(s & h) >= 3)


pairs = []
for s in range(1, 115):
    q = read(f"quran/{s}.json")
    at = {k: i for i, k in enumerate(q["fields"])}
    for i, v in enumerate(q["verses"]):
        if f"q{s}:{i + 1}" not in held_ids:
            pairs.append((v[at["ar"]], v[at["en"]], "quran"))

QUOTE_AR = re.compile(r'"([^"]{20,})"')
QUOTE_EN = re.compile(r'[“"]([^”"]{20,})[”"]')
for book in ("bukhari", "muslim"):
    for f in sorted((DATA / "hadith" / book).iterdir()):
        for h in json.loads(f.read_text("utf8")):
            a, e = QUOTE_AR.findall(h.get("ar") or ""), QUOTE_EN.findall(h.get("en") or "")
            if len(a) == 1 and len(e) == 1:
                pairs.append((a[0], clean(e[0]), "hadith"))
for book in ("nawawi", "qudsi", "dehlawi"):
    for f in sorted((DATA / "hadith" / book).iterdir()):
        for h in json.loads(f.read_text("utf8")):
            if f"{book}-{h['n']}" not in held_ids:
                pairs.append((h["ar"], clean(h["en"]), "hadith40"))

data = []
for ar, en, src in pairs:
    a = as_heard(ar)
    n, m = len(a.split()), len(en.split())
    if n < 3 or n > 90 or not en or not (0.7 <= m / n <= 3.0):
        continue
    if near_held(ar):
        continue
    data.append((a, en, src))
random.shuffle(data)
counts = {s: sum(1 for d in data if d[2] == s) for s in ("quran", "hadith", "hadith40")}
print(f"training pairs: {len(data)} {counts}", flush=True)

name = "Helsinki-NLP/opus-mt-ar-en"
cache = HERE / "models" / "hf-cache"
tok = MarianTokenizer.from_pretrained(name, cache_dir=cache)
model = MarianMTModel.from_pretrained(name, cache_dir=cache)
model.train()
opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=0.01)
steps = int(len(data) / BATCH * EPOCHS)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 100) * max(0.0, 1 - s / steps))

t0 = time.time()
for step in range(steps):
    i = (step * BATCH) % len(data)
    if i < BATCH and step:
        random.shuffle(data)
    batch = data[i : i + BATCH]
    enc = tok([b[0] for b in batch], text_target=[b[1] for b in batch], max_length=MAX_LEN, truncation=True, padding=True, return_tensors="pt")
    enc["labels"][enc["labels"] == tok.pad_token_id] = -100
    loss = model(**enc).loss
    loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
    sched.step()
    opt.zero_grad()
    if step % 50 == 0 or step == steps - 1:
        el = time.time() - t0
        print(f"step {step}/{steps} loss {loss.item():.3f}  {el / (step + 1):.2f} s/step, ~{el / (step + 1) * (steps - step) / 60:.0f} min left", flush=True)

out = HERE / "models" / "khutbah-mt-ar-en"
model.save_pretrained(out)
tok.save_pretrained(out)
print(f"saved {out}", flush=True)

# CTranslate2 copy (int8) for the server, and the run on the benchmark is done by run-ct2.py khutbah-mt.
import ctranslate2.converters

ctranslate2.converters.TransformersConverter(str(out)).convert(str(HERE / "models" / "khutbah-mt-ar-en-ct2"), quantization="int8", force=True)
print("converted to CTranslate2", flush=True)
