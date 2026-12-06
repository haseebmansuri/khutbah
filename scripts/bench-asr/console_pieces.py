"""The console's "accurate words" end to end on recorded files: the same cutting rule as
app/src/lib/accurate.ts (22 to 30 s pieces cut at pauses), sent to the running recogniser
(app/asr/cohere_server.py), scored against the full model on the whole file.

  python app/asr/cohere_server.py            (in another terminal)
  .venv/Scripts/python.exe console_pieces.py masjid1 masjid2 juma
  -> out/console-accurate.<id>.json, and word error against out/cohere.<id>.json (Cohere bf16, whole file)
"""
import json
import os
import sys
import time
import urllib.request
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("ASR_URL", "http://127.0.0.1:8089")
SR, CHUNK = 16000, 1600
MIN_PIECE, MAX_PIECE, PAUSE_CHUNKS, MIN_TAIL = 22, 30, 4, 3


def pieces(audio):
    """accurate.ts recordPieces, on a whole file: (start chunk, end chunk) pairs."""
    levels = [float(np.sqrt((audio[i:i + CHUNK] ** 2).mean())) for i in range(0, len(audio) - CHUNK + 1, CHUNK)]
    out, start, recent = [], 0, []
    for k, l in enumerate(levels):
        recent.append(l)
        recent = recent[-300:]
        n = k + 1 - start
        if n / 10 < MIN_PIECE:
            continue
        s = sorted(recent)
        floor, speech = s[int(len(s) * 0.15)], s[int(len(s) * 0.5)]
        quiet = max(floor + (speech - floor) * 0.3, 0.003)
        tail = levels[k + 1 - PAUSE_CHUNKS:k + 1]
        if all(t < quiet for t in tail):
            end = k + 1 - PAUSE_CHUNKS // 2
            out.append((start, end))
            start = end
        elif n / 10 >= MAX_PIECE:
            best = min(range(k + 1 - 60, k + 1), key=lambda j: levels[j])
            out.append((start, best + 1))
            start = best + 1
    if (len(levels) - start) / 10 >= MIN_TAIL:
        out.append((start, len(levels)))
    return out


def edit(a, b):
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i]
        for j in range(1, len(b) + 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1])))
        prev = cur
    return prev[-1]


def norm(t):
    import re
    t = re.sub(r"[ً-ْٰـ]", "", t)  # harakat, tatweel
    t = re.sub(r"[إأآٱ]", "ا", t).replace("ة", "ه").replace("ى", "ي")
    return re.sub(r"[^ء-ي\s]", " ", t).split()


for fid in sys.argv[1:]:
    with wave.open(os.path.join(HERE, "audio", f"{fid}.16k.wav")) as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), np.int16)
    audio = pcm.astype(np.float32) / 32768
    rows, busy = [], 0.0
    for a, b in pieces(audio):
        body = pcm[a * CHUNK:b * CHUNK].tobytes()
        t = time.perf_counter()
        j = json.loads(urllib.request.urlopen(urllib.request.Request(f"{URL}/transcribe", data=body, method="POST"), timeout=300).read())
        dt = time.perf_counter() - t
        busy += dt
        rows.append({"start": a / 10, "seconds": (b - a) / 10, "wait": round(dt, 1), "text": j.get("text", ""), **({"skipped": j["skipped"]} if j.get("skipped") else {})})
        print(f"  {fid} {a / 10:6.1f}s +{(b - a) / 10:4.1f}s  {dt:5.1f}s  {j.get('skipped', '')}{j.get('text', '')[:60]}", flush=True)
    text = " ".join(r["text"] for r in rows)
    dur = len(audio) / SR
    result = {"file": fid, "duration": round(dur, 1), "rtf": round(busy / dur, 3), "pieces": rows, "text": text}
    ref_file = os.path.join(HERE, "out", f"cohere.{fid}.json")
    ref_text = None
    if os.path.exists(ref_file):
        ref_text = json.load(open(ref_file, encoding="utf8")).get("text")
    elif os.path.exists(os.path.join(HERE, "out", "cohere.json")):  # the clean files, run together on Kaggle
        ref_text = json.load(open(os.path.join(HERE, "out", "cohere.json"), encoding="utf8"))["files"].get(f"{fid}.16k.wav", {}).get("text")
    if ref_text:
        r, h = norm(ref_text), norm(text)
        result["vsFullModel"] = round(edit(r, h) / max(1, len(r)), 3)
    json.dump(result, open(os.path.join(HERE, "out", f"console-accurate.{fid}.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{fid}: {len(rows)} pieces, {dur:.0f}s audio in {busy:.0f}s (rtf {busy / dur:.2f}), differs from full model by {result.get('vsFullModel', '?')}", flush=True)
